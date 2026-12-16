import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { FichaImportadaDto, FichaSaltadaDto, ImportConveniosResultDto, ImportFichasResultDto } from '@yorga/contracts';
import { PASSWORD_HASHER, PasswordHasher } from '../../auth/application/ports';
import { cambiosCondiciones, Condiciones, minutosSemanaDesdePct, numeroSucursal, pctTexto } from '../domain/listado-personal';
import { sociedadDe } from '../domain/sociedad';
import type { ConvenioFila, ListadoFila } from '../infrastructure/listado-personal-excel-reader';
import { correoInternoFichaje } from './import-fichas.service';
import { FichaListadoData, LISTADO_PERSONAL_REPOSITORY, ListadoPersonalRepository } from './listado-personal.port';

const ROL_DEFECTO = 'operador';

const aFecha = (iso: string | null): Date | null => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);
const hoyUtc = (ahora: Date): Date => new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate()));

/**
 * AUTO-50 · Import del «Listado de personal» de nóminas. Por persona (clave empresa + código): crea o actualiza la ficha
 * con su convenio, % de jornada (→ jornada semanal), situación, categoría, contrato y fechas; casa la matrícula de su
 * grupo con el código de sucursal de un centro; da de baja si trae fecha de baja; y deja en el historial cada condición
 * que cambia. Idempotente: el mismo listado dos veces no crea a nadie ni escribe historial.
 *
 * Lo que no casa NO se inventa: matrícula sin centro → no se toca el centro; convenio desconocido → no se toca el
 * convenio; ficha de baja en el panel y activa en nóminas → no se reactiva. Todo eso sale en el informe.
 *
 * Las sociedades que no registran horario (MOOMAI, Consejo Directivo) no se importan: solo se cuentan.
 */
@Injectable()
export class ImportListadoPersonalService {
  constructor(
    @Inject(LISTADO_PERSONAL_REPOSITORY) private readonly repo: ListadoPersonalRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
  ) {}

  async importar(filas: ListadoFila[], actorEmail: string, ahora = new Date()): Promise<ImportFichasResultDto> {
    const creados: FichaImportadaDto[] = [];
    const actualizados: FichaImportadaDto[] = [];
    const saltados: FichaSaltadaDto[] = [];
    let sinCambios = 0;
    let cambiosRegistrados = 0;
    let bajas = 0;
    const matriculasSinCentro = new Map<string, number>();
    const conveniosDesconocidos = new Map<string, { nombre: string; personas: number }>();
    const bajaEnPanelActivaEnNominas: { fila: number; empresa: string; codigo: string; nombre: string }[] = [];

    const sociedades = await this.repo.listSociedades();
    const excluidas = new Map<string, { personas: number; conFicha: number }>();
    const sociedadesSinCif = new Map<string, string>();

    const centrosPorSucursal = new Map<string, { id: number; name: string }>();
    for (const c of await this.repo.listCentros()) {
      const n = numeroSucursal(c.code);
      if (n != null && !centrosPorSucursal.has(n)) centrosPorSucursal.set(n, { id: c.id, name: c.name });
    }
    const conveniosPorCodigo = new Map((await this.repo.listConvenios()).filter((c) => c.code).map((c) => [String(c.code).trim(), c]));
    const meta = { fechaEfecto: hoyUtc(ahora), origen: 'IMPORT' as const, actorEmail };

    for (const f of filas) {
      const base = { fila: f.fila, empresa: f.empresaCodigo, codigo: f.empleadoCodigo, nombre: f.nombre };
      const saltar = (motivo: string) => saltados.push({ ...base, motivo });
      if (!f.empresaCodigo) { saltar('sin código de empresa'); continue; }
      if (!f.empleadoCodigo) { saltar('sin código de empleado'); continue; }
      if (!f.nombre) { saltar('sin nombre de empleado'); continue; }

      try {
        const sociedad = sociedadDe(f.empresaNombre, sociedades);
        if (sociedad && !sociedad.registraHorario) {
          const x = excluidas.get(sociedad.name) ?? { personas: 0, conFicha: 0 };
          x.personas++;
          if (await this.repo.existeFicha(f.empresaCodigo, f.empleadoCodigo)) x.conFicha++;
          excluidas.set(sociedad.name, x);
          continue;
        }
        if (!sociedad) sociedadesSinCif.set(f.empresaCodigo, f.empresaNombre);
        const company = await this.repo.upsertCompany(f.empresaCodigo, f.empresaNombre || f.empresaCodigo, sociedad?.id);
        const categoria = f.categoria ? await this.repo.upsertCategoria(f.categoria) : null;
        const contrato = f.contrato ? await this.repo.upsertContractType(f.contrato) : null;

        const centro = f.matricula != null ? centrosPorSucursal.get(f.matricula) : undefined;
        if (f.matricula != null && !centro) matriculasSinCentro.set(f.matricula, (matriculasSinCentro.get(f.matricula) ?? 0) + 1);

        const convenio = f.convenioCodigo ? conveniosPorCodigo.get(f.convenioCodigo.trim()) : undefined;
        if (f.convenioCodigo && !convenio) {
          const k = f.convenioCodigo.trim();
          const prev = conveniosDesconocidos.get(k);
          conveniosDesconocidos.set(k, { nombre: prev?.nombre || f.convenioNombre, personas: (prev?.personas ?? 0) + 1 });
        }

        const data: FichaListadoData = {
          fullName: f.nombre,
          dni: f.dni || null,
          companyId: company.id,
          employeeCode: f.empleadoCodigo,
          categoriaId: categoria?.id ?? null,
          contractTypeId: contrato?.id ?? null,
          hiredAt: aFecha(f.fechaAlta),
          fechaAntiguedad: aFecha(f.fechaAntiguedad),
          birthDate: aFecha(f.fechaNacimiento),
          fechaFinContrato: aFecha(f.fechaFinContrato),
          jornadaPct: f.jornadaPct,
          weeklyMinutes: minutosSemanaDesdePct(f.jornadaPct, convenio?.maxMinSemana),
          ...(centro ? { centerId: centro.id } : {}),
          ...(convenio ? { convenioId: convenio.id } : {}),
          ...(f.situacion ? { situacion: f.situacion } : {}),
          ...(f.fechaBaja ? { baja: aFecha(f.fechaBaja) as Date } : {}),
        };

        // Condiciones nuevas en texto legible; las que no se tocan (centro/convenio/situación ausentes) no se comparan.
        // Lo que nóminas trae vacío no se compara (no se borra ni cuenta como cambio).
        const nuevas: Condiciones = {
          ...(f.categoria ? { CATEGORIA: f.categoria } : {}),
          ...(f.jornadaPct != null ? { JORNADA_PCT: pctTexto(f.jornadaPct) } : {}),
          ...(f.contrato ? { CONTRATO: f.contrato } : {}),
          ...(centro ? { CENTRO: centro.name } : {}),
          ...(convenio ? { CONVENIO: convenio.name } : {}),
          ...(f.situacion ? { SITUACION: f.situacion } : {}),
        };

        const actual = await this.repo.findFicha(company.id, f.empleadoCodigo);
        if (actual) {
          const cambios = cambiosCondiciones(actual.condiciones, nuevas);
          if (!actual.active && !f.fechaBaja) bajaEnPanelActivaEnNominas.push(base);
          if (actual.active && f.fechaBaja) bajas++;
          // Una ficha que ya estaba de baja no se vuelve a dar de baja (conserva su fecha).
          const datos = !actual.active && data.baja ? { ...data, baja: undefined } : data;
          await this.repo.actualizarFicha(actual.id, datos, cambios, meta);
          cambiosRegistrados += cambios.length;
          if (!cambios.length) sinCambios++;
          actualizados.push({ ...base, email: null });
          continue;
        }

        // Ficha nueva. El listado no trae correo → usuario INTERNO (ficha en la tablet con PIN, como en AUTO-46).
        const interno = correoInternoFichaje(f.empresaCodigo, f.empleadoCodigo);
        const ya = await this.repo.findUserByEmail(interno);
        if (ya?.hasEmployee) { saltar(`el usuario interno ${interno} ya tiene otra ficha`); continue; }
        const userId = ya
          ? ya.id
          : (await this.repo.createUser({ email: interno, name: f.nombre, passwordHash: await this.hasher.hash(randomBytes(24).toString('base64url')), role: ROL_DEFECTO })).id;
        const cambios = cambiosCondiciones({}, nuevas);
        await this.repo.crearFicha(userId, data, cambios, meta);
        cambiosRegistrados += cambios.length;
        if (f.fechaBaja) bajas++;
        creados.push({ ...base, email: null, soloTablet: true });
      } catch (e) {
        saltar(`no se pudo importar: ${(e as Error).message}`);
      }
    }

    return {
      creados,
      actualizados,
      saltados,
      totales: { creados: creados.length, actualizados: actualizados.length, saltados: saltados.length },
      listado: {
        sinCambios,
        cambiosRegistrados,
        bajas,
        matriculasSinCentro: [...matriculasSinCentro].map(([matricula, personas]) => ({ matricula, personas })).sort((a, b) => Number(a.matricula) - Number(b.matricula)),
        conveniosDesconocidos: [...conveniosDesconocidos].map(([codigo, v]) => ({ codigo, ...v })),
        bajaEnPanelActivaEnNominas,
        sociedadesExcluidas: [...excluidas].map(([nombre, v]) => ({ nombre, ...v })),
        sociedadesSinCif: [...sociedadesSinCif].map(([codigo, nombre]) => ({ codigo, nombre })),
      },
    };
  }

  /** Catálogo de convenios (CONVENIOS.xlsx): upsert por código interno con REGCON y vigencia. */
  async importarConvenios(filas: ConvenioFila[]): Promise<ImportConveniosResultDto> {
    const out: ImportConveniosResultDto = { creados: 0, actualizados: 0, saltados: [], convenios: [] };
    for (const c of filas) {
      try {
        const estado = await this.repo.upsertConvenio({ codigo: c.codigo.trim(), nombre: c.nombre.trim(), regcon: c.regcon, vigencia: aFecha(c.vigencia) });
        if (estado === 'CREADO') out.creados++;
        else out.actualizados++;
        out.convenios.push({ codigo: c.codigo.trim(), nombre: c.nombre.trim(), regcon: c.regcon, vigencia: c.vigencia, estado });
      } catch (e) {
        out.saltados.push({ fila: c.fila, motivo: (e as Error).message });
      }
    }
    return out;
  }
}
