import { Inject, Injectable } from '@nestjs/common';
import { gestionaPlantilla } from '../domain/rrhh-org';
import { filasRegistro, registroACsv, registroPorDias, type IdentidadRegistro } from '../domain/registro-legal';
import { esYmd, rangoDiaEn, sumarDias, ZONA_POR_DEFECTO } from '../domain/zona-horaria';
import { CompanyRow, EmployeeRow, MaestrosRepository, RRHH_MAESTROS_REPOSITORY, TIME_ENTRY_REPOSITORY, TimeEntryRepository } from './ports';
import { RRHH_ACTIVITY_RECORDER, RrhhActivityRecorder } from './rrhh-activity.port';
import { RrhhError, RrhhService } from './rrhh.service';

export const AMBITOS_REGISTRO = ['empleado', 'centro', 'empresa', 'sociedad'] as const;
export type AmbitoRegistro = (typeof AMBITOS_REGISTRO)[number];

/** Días que puede abarcar una exportación (para un periodo mayor, varias descargas). */
export const MAX_DIAS_REGISTRO = 366;

/** Pedir un registro que no te toca ver (403, no 400: no es un dato mal puesto). */
export class RegistroPermisoError extends Error {}

export interface PeticionRegistro {
  desde: string;
  hasta: string;
  ambito?: string;
  id?: number;
  /** AUTO-58 · Solo con `ambito=sociedad`: el CIF, que agrupa varios códigos de empresa. */
  cif?: string;
}

export interface RegistroExportado {
  csv: string;
  nombreFichero: string;
  trabajadores: number;
  filas: number;
}

/**
 * AUTO-51 · Exporta el registro horario legal (CSV) de un trabajador, un centro, un código de empresa
 * o una sociedad entera por su CIF (AUTO-58). La visibilidad es la
 * de la plantilla (`listVisible`: RRHH/Admin todo, encargado su rama, trabajador él mismo) e incluye las bajas, porque
 * el registro de quien ya no está se sigue teniendo que poder enseñar. El DNI solo sale si exporta RRHH/Admin. Cada
 * exportación queda en la actividad de RRHH.
 */
@Injectable()
export class RegistroLegalService {
  constructor(
    private readonly rrhh: RrhhService,
    @Inject(TIME_ENTRY_REPOSITORY) private readonly fichajes: TimeEntryRepository,
    @Inject(RRHH_MAESTROS_REPOSITORY) private readonly maestros: MaestrosRepository,
    @Inject(RRHH_ACTIVITY_RECORDER) private readonly actividad: RrhhActivityRecorder,
  ) {}

  async exportar(actor: EmployeeRow, p: PeticionRegistro): Promise<RegistroExportado> {
    const { desde, hasta } = validarPeriodo(p.desde, p.hasta);
    const ambito = (p.ambito ?? 'empleado') as AmbitoRegistro;
    if (!AMBITOS_REGISTRO.includes(ambito)) throw new RrhhError('Ámbito inválido (empleado, centro, empresa o sociedad).');
    const porCif = ambito === 'sociedad';
    const id = porCif ? (p.cif ?? '').trim().toUpperCase() : (p.id ?? (ambito === 'empleado' ? actor.id : undefined));
    if (porCif ? !id : !Number.isInteger(id)) throw new RrhhError(`Falta el ${porCif ? 'CIF' : ambito === 'empresa' ? 'código de empresa' : ambito} a exportar.`);

    const gestiona = gestionaPlantilla(actor.rrhhRole);
    if (!gestiona && actor.rrhhRole !== 'MANAGER' && !(ambito === 'empleado' && id === actor.id)) {
      throw new RegistroPermisoError('Solo puedes descargar tu propio registro.');
    }
    const visibles = await this.rrhh.listVisible(actor);
    const empresas = new Map((await this.maestros.listCompanies()).map((c) => [c.id, c]));
    if (porCif && ![...empresas.values()].some((c) => c.cif === id)) throw new RrhhError(`No hay ninguna empresa con el CIF ${id}.`);
    const entra: Record<AmbitoRegistro, (e: EmployeeRow) => boolean> = {
      empleado: (e) => e.id === id,
      centro: (e) => e.centerId === id,
      empresa: (e) => e.companyId === id,
      sociedad: (e) => e.companyId != null && empresas.get(e.companyId)?.cif === id,
    };
    const objetivo = visibles.filter(entra[ambito]);
    if (!objetivo.length) {
      if (ambito === 'empleado') throw new RegistroPermisoError('Ese trabajador no existe o no está en tu equipo.');
      throw new RrhhError(`No hay trabajadores ${gestiona ? '' : 'de tu equipo '}en ${{ centro: 'ese centro', empresa: 'esa empresa', sociedad: 'esa sociedad' }[ambito]}.`);
    }

    // Un día de margen a cada lado: los fichajes se agrupan por la zona con la que se ficharon y un turno nocturno
    // del último día acaba al día siguiente.
    const filasBd = await this.fichajes.listBetweenMany(
      objetivo.map((e) => e.id),
      rangoDiaEn(sumarDias(desde, -1), ZONA_POR_DEFECTO).desde,
      rangoDiaEn(sumarDias(hasta, 1), ZONA_POR_DEFECTO).hasta,
    );

    const filas: string[][] = [];
    const ordenados = [...objetivo].sort((a, b) => (a.company ?? '').localeCompare(b.company ?? '') || a.fullName.localeCompare(b.fullName));
    for (const e of ordenados) {
      const dias = registroPorDias(
        filasBd.filter((r) => r.employeeId === e.id),
        desde,
        hasta,
      );
      filas.push(...filasRegistro(identidad(e, gestiona, empresas), dias));
    }

    const nombreFichero = `registro-horario_${ambito}-${id}_${desde}_${hasta}.csv`;
    await this.actividad.record({
      actorEmail: actor.email,
      action: 'EXPORT',
      entity: 'REGISTRO_HORARIO',
      entityId: `${ambito}:${id}`,
      after: { ambito, id, desde, hasta, trabajadores: objetivo.length, filas: filas.length, conDni: gestiona },
      summary: `Exportó el registro horario (${ambito} ${id === actor.id && ambito === 'empleado' ? 'propio' : id}) del ${desde} al ${hasta}: ${objetivo.length} trabajador(es), ${filas.length} fila(s)`,
    });
    return { csv: registroACsv(filas), nombreFichero, trabajadores: objetivo.length, filas: filas.length };
  }
}

/** Periodo `[desde, hasta]` en fechas YYYY-MM-DD, ordenado y de como mucho `MAX_DIAS_REGISTRO` días. */
export function validarPeriodo(desde: string | undefined, hasta: string | undefined): { desde: string; hasta: string } {
  if (!esYmd(desde) || !esYmd(hasta)) throw new RrhhError('Fechas inválidas (usa YYYY-MM-DD en «desde» y «hasta»).');
  if (desde > hasta) throw new RrhhError('«Desde» no puede ser posterior a «hasta».');
  const dias = Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000) + 1;
  if (dias > MAX_DIAS_REGISTRO) throw new RrhhError(`Como mucho ${MAX_DIAS_REGISTRO} días por exportación (pediste ${dias}).`);
  return { desde, hasta };
}

function identidad(e: EmployeeRow, conDni: boolean, empresas: Map<number, CompanyRow>): IdentidadRegistro {
  const empresa = e.companyId != null ? empresas.get(e.companyId) : undefined;
  // `jornadaPct` llega con AUTO-50; hasta entonces la ficha no lo trae y la columna sale vacía.
  const pct = (e as EmployeeRow & { jornadaPct?: number | null }).jornadaPct;
  return {
    sociedadCodigo: empresa?.code ?? '',
    sociedad: e.company ?? '',
    cif: empresa?.cif ?? '',
    codigoEmpleado: e.employeeCode ?? '',
    nombre: e.fullName,
    dni: conDni ? (e.dni ?? '') : null,
    categoria: e.categoria ?? '',
    jornadaPct: pct ?? null,
    weeklyMinutes: e.weeklyMinutes,
    fechaAntiguedad: e.fechaAntiguedad ?? '',
    centro: e.center ?? e.department ?? '',
  };
}
