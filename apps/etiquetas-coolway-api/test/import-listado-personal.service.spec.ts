import { ImportListadoPersonalService } from '../src/rrhh/application/import-listado-personal.service';
import {
  CentroCodigo,
  ConvenioCatalogo,
  ConvenioImport,
  FichaActual,
  FichaListadoData,
  ListadoPersonalRepository,
  MetaHistorial,
} from '../src/rrhh/application/listado-personal.port';
import { PasswordHasher } from '../src/auth/application/ports';
import { CambioCondicion, pctTexto } from '../src/rrhh/domain/listado-personal';
import { ListadoFila } from '../src/rrhh/infrastructure/listado-personal-excel-reader';

// AUTO-50 · Import del listado de personal. Datos INVENTADOS.

interface Ficha {
  id: number;
  userId: number;
  data: FichaListadoData & { centerId?: number; convenioId?: number; situacion?: string };
  active: boolean;
  categoriaNombre: string | null;
  contratoCodigo: string | null;
}

class FakeRepo implements ListadoPersonalRepository {
  companies = new Map<string, number>();
  categorias = new Map<string, number>();
  contratos = new Map<string, number>();
  centros: CentroCodigo[] = [
    { id: 1, name: 'TIENDA SUC.01 VALENCIA', code: 'SUC.01' },
    { id: 2, name: 'TIENDA SUC.02 ALICANTE', code: '2' },
  ];
  convenios: (ConvenioCatalogo & { regcon?: string | null; vigencia?: Date | null })[] = [
    { id: 1, code: '1', name: 'COMERCIO CALZADO VALENCIA', maxMinSemana: null },
    { id: 2, code: '2', name: 'COMERCIO CALZADO ALICANTE', maxMinSemana: 2340 },
  ];
  users = new Map<string, { id: number; hasEmployee: boolean }>();
  fichas = new Map<string, Ficha>();
  historial: (CambioCondicion & { employeeId: number } & MetaHistorial)[] = [];
  private seq = 100;

  sociedadDeEmpresa = new Map<string, number | undefined>();
  async listSociedades() { return [
    { id: 1, cif: 'B98965429', name: 'MAYUKA, S.L.U', registraHorario: true },
    { id: 2, cif: 'A46048799', name: 'YORGA, S.A.U', registraHorario: true },
    { id: 3, cif: 'B98790447', name: 'MOOMAI, S.L.', registraHorario: false },
  ]; }
  async existeFicha(companyCode: string, employeeCode: string) { return this.fichas.has(`${this.companies.get(companyCode)}-${employeeCode}`); }
  async upsertCompany(code: string, _name: string, sociedadId?: number) { this.sociedadDeEmpresa.set(code, sociedadId); if (!this.companies.has(code)) this.companies.set(code, this.seq++); return { id: this.companies.get(code)! }; }
  async upsertCategoria(name: string) { if (!this.categorias.has(name)) this.categorias.set(name, this.seq++); return { id: this.categorias.get(name)! }; }
  async upsertContractType(code: string) { if (!this.contratos.has(code)) this.contratos.set(code, this.seq++); return { id: this.contratos.get(code)! }; }
  async listCentros() { return this.centros; }
  async listConvenios() { return this.convenios; }
  private nombre(m: Map<string, number>, id: number | null | undefined): string | null {
    for (const [k, v] of m) if (v === id) return k;
    return null;
  }
  async findFicha(companyId: number, code: string): Promise<FichaActual | null> {
    const f = this.fichas.get(`${companyId}-${code}`);
    if (!f) return null;
    return {
      id: f.id,
      active: f.active,
      condiciones: {
        CATEGORIA: this.nombre(this.categorias, f.data.categoriaId),
        JORNADA_PCT: pctTexto(f.data.jornadaPct),
        CONTRATO: this.nombre(this.contratos, f.data.contractTypeId),
        CENTRO: this.centros.find((c) => c.id === f.data.centerId)?.name ?? null,
        CONVENIO: this.convenios.find((c) => c.id === f.data.convenioId)?.name ?? null,
        SITUACION: f.data.situacion ?? null,
      },
    };
  }
  async findUserByEmail(email: string) { return this.users.get(email) ?? null; }
  async createUser(d: { email: string }) { const u = { id: this.seq++, hasEmployee: false }; this.users.set(d.email, u); return { id: u.id }; }
  private aplicar(f: Ficha, d: FichaListadoData) {
    const { baja, ...resto } = d;
    const conservar = { centerId: f.data.centerId, convenioId: f.data.convenioId, situacion: f.data.situacion };
    f.data = { ...conservar, ...Object.fromEntries(Object.entries(resto).filter(([, v]) => v !== undefined)) } as Ficha['data'];
    if (baja) f.active = false;
  }
  async crearFicha(userId: number, d: FichaListadoData, cambios: CambioCondicion[], meta: MetaHistorial) {
    const f: Ficha = { id: this.seq++, userId, data: {} as Ficha['data'], active: true, categoriaNombre: null, contratoCodigo: null };
    this.aplicar(f, d);
    this.fichas.set(`${d.companyId}-${d.employeeCode}`, f);
    for (const u of this.users.values()) if (u.id === userId) u.hasEmployee = true;
    this.historial.push(...cambios.map((c) => ({ ...c, employeeId: f.id, ...meta })));
    return { id: f.id };
  }
  async actualizarFicha(id: number, d: FichaListadoData, cambios: CambioCondicion[], meta: MetaHistorial) {
    const f = [...this.fichas.values()].find((x) => x.id === id)!;
    this.aplicar(f, d);
    this.historial.push(...cambios.map((c) => ({ ...c, employeeId: id, ...meta })));
  }
  async upsertConvenio(c: ConvenioImport): Promise<'CREADO' | 'ACTUALIZADO'> {
    const ya = this.convenios.find((x) => x.code === c.codigo);
    if (ya) { Object.assign(ya, { name: c.nombre, regcon: c.regcon, vigencia: c.vigencia }); return 'ACTUALIZADO'; }
    this.convenios.push({ id: this.seq++, code: c.codigo, name: c.nombre, maxMinSemana: null, regcon: c.regcon, vigencia: c.vigencia });
    return 'CREADO';
  }
}

const hasher: PasswordHasher = { hash: async (p) => `hash(${p})`, compare: async () => true };
const AHORA = new Date('2026-12-04T10:00:00Z');

function fila(o: Partial<ListadoFila> & { empleadoCodigo: string }): ListadoFila {
  return {
    fila: 6, empresaCodigo: '105', empresaNombre: 'MAYUKA, S.L.U', nombre: `PRUEBA ${o.empleadoCodigo}`, categoria: 'AY.DEPENDI', fechaAlta: '2024-01-15',
    dni: '00000000X', contrato: '100', fechaAntiguedad: '2020-03-01', fechaFinContrato: null, fechaNacimiento: '1990-05-20', jornadaPct: 50,
    fechaBaja: null, situacion: 'INDEFINIDA', convenioCodigo: '1', convenioNombre: 'COMERCIO CALZADO VALENCIA', matricula: '1', ...o,
  };
}

describe('import del listado de personal (AUTO-50)', () => {
  it('crea la ficha con convenio, % y jornada semanal, centro de su matrícula y el punto de partida del historial', async () => {
    const repo = new FakeRepo();
    const r = await new ImportListadoPersonalService(repo, hasher).importar([fila({ empleadoCodigo: '10', jornadaPct: 75 })], 'rrhh@yorga.test', AHORA);
    expect(r.totales).toEqual({ creados: 1, actualizados: 0, saltados: 0 });
    const f = [...repo.fichas.values()][0];
    expect(f.data).toMatchObject({ jornadaPct: 75, weeklyMinutes: 1800, centerId: 1, convenioId: 1, situacion: 'INDEFINIDA' });
    expect(repo.historial.map((h) => [h.campo, h.valorNuevo])).toEqual([
      ['CATEGORIA', 'AY.DEPENDI'], ['JORNADA_PCT', '75'], ['CONVENIO', 'COMERCIO CALZADO VALENCIA'], ['CENTRO', 'TIENDA SUC.01 VALENCIA'], ['SITUACION', 'INDEFINIDA'], ['CONTRATO', '100'],
    ]);
    expect(repo.historial[0]).toMatchObject({ origen: 'IMPORT', actorEmail: 'rrhh@yorga.test', fechaEfecto: new Date('2026-12-04T00:00:00Z') });
    expect([...repo.users.keys()]).toEqual(['105-10@fichaje.invalid']); // sin correo → usuario interno (tablet)
  });

  it('la jornada completa sale del convenio de la persona', async () => {
    const repo = new FakeRepo();
    await new ImportListadoPersonalService(repo, hasher).importar([fila({ empleadoCodigo: '10', jornadaPct: 50, convenioCodigo: '2' })], 'rrhh@yorga.test', AHORA);
    expect([...repo.fichas.values()][0].data.weeklyMinutes).toBe(1170); // 50 % de 39 h
  });

  it('importar dos veces no crea ni registra nada nuevo', async () => {
    const repo = new FakeRepo();
    const svc = new ImportListadoPersonalService(repo, hasher);
    const filas = [fila({ empleadoCodigo: '10' }), fila({ empleadoCodigo: '11', matricula: '2' })];
    await svc.importar(filas, 'rrhh@yorga.test', AHORA);
    const antes = repo.historial.length;
    const r = await svc.importar(filas, 'rrhh@yorga.test', AHORA);
    expect(r.totales).toEqual({ creados: 0, actualizados: 2, saltados: 0 });
    expect(r.listado).toMatchObject({ sinCambios: 2, cambiosRegistrados: 0 });
    expect(repo.historial.length).toBe(antes);
  });

  it('un cambio de % de jornada entre dos imports queda en el historial', async () => {
    const repo = new FakeRepo();
    const svc = new ImportListadoPersonalService(repo, hasher);
    await svc.importar([fila({ empleadoCodigo: '10', jornadaPct: 50 })], 'rrhh@yorga.test', AHORA);
    const n = repo.historial.length;
    const r = await svc.importar([fila({ empleadoCodigo: '10', jornadaPct: 75 })], 'otra@yorga.test', new Date('2027-01-10T09:00:00Z'));
    expect(r.listado?.cambiosRegistrados).toBe(1);
    expect(repo.historial.slice(n)).toEqual([
      expect.objectContaining({ campo: 'JORNADA_PCT', valorAnterior: '50', valorNuevo: '75', origen: 'IMPORT', actorEmail: 'otra@yorga.test', fechaEfecto: new Date('2027-01-10T00:00:00Z') }),
    ]);
    expect([...repo.fichas.values()][0].data.weeklyMinutes).toBe(1800);
  });

  it('matrícula sin centro: no inventa centro, no toca el que tenga y lo reporta', async () => {
    const repo = new FakeRepo();
    const svc = new ImportListadoPersonalService(repo, hasher);
    await svc.importar([fila({ empleadoCodigo: '10', matricula: '1' })], 'rrhh@yorga.test', AHORA);
    const r = await svc.importar([fila({ empleadoCodigo: '10', matricula: '57' }), fila({ empleadoCodigo: '11', matricula: '57' })], 'rrhh@yorga.test', AHORA);
    expect(r.listado?.matriculasSinCentro).toEqual([{ matricula: '57', personas: 2 }]);
    expect(repo.centros).toHaveLength(2);
    expect(repo.fichas.get(`${repo.companies.get('105')}-10`)!.data.centerId).toBe(1);
  });

  it('convenio desconocido: no cambia el convenio y lo reporta', async () => {
    const repo = new FakeRepo();
    const svc = new ImportListadoPersonalService(repo, hasher);
    await svc.importar([fila({ empleadoCodigo: '10', convenioCodigo: '1' })], 'rrhh@yorga.test', AHORA);
    const r = await svc.importar([fila({ empleadoCodigo: '10', convenioCodigo: '99', convenioNombre: 'NO EXISTE' })], 'rrhh@yorga.test', AHORA);
    expect(r.listado?.conveniosDesconocidos).toEqual([{ codigo: '99', nombre: 'NO EXISTE', personas: 1 }]);
    expect([...repo.fichas.values()][0].data.convenioId).toBe(1);
    expect(repo.convenios).toHaveLength(2);
  });

  it('situación vacía en nóminas no borra la que haya', async () => {
    const repo = new FakeRepo();
    const svc = new ImportListadoPersonalService(repo, hasher);
    await svc.importar([fila({ empleadoCodigo: '10', situacion: 'G LEGAL' })], 'rrhh@yorga.test', AHORA);
    const r = await svc.importar([fila({ empleadoCodigo: '10', situacion: '' })], 'rrhh@yorga.test', AHORA);
    expect([...repo.fichas.values()][0].data.situacion).toBe('G LEGAL');
    expect(r.listado?.cambiosRegistrados).toBe(0);
  });

  it('fecha de baja → baja; de baja en el panel y activa en nóminas → no se reactiva y se reporta', async () => {
    const repo = new FakeRepo();
    const svc = new ImportListadoPersonalService(repo, hasher);
    await svc.importar([fila({ empleadoCodigo: '10' })], 'rrhh@yorga.test', AHORA);
    const r1 = await svc.importar([fila({ empleadoCodigo: '10', fechaBaja: '2026-11-30' })], 'rrhh@yorga.test', AHORA);
    expect(r1.listado?.bajas).toBe(1);
    expect([...repo.fichas.values()][0].active).toBe(false);
    const r2 = await svc.importar([fila({ empleadoCodigo: '10', fechaBaja: '2026-11-30' })], 'rrhh@yorga.test', AHORA);
    expect(r2.listado?.bajas).toBe(0); // ya estaba de baja
    const r3 = await svc.importar([fila({ empleadoCodigo: '10' })], 'rrhh@yorga.test', AHORA);
    expect([...repo.fichas.values()][0].active).toBe(false);
    expect(r3.listado?.bajaEnPanelActivaEnNominas).toEqual([expect.objectContaining({ empresa: '105', codigo: '10' })]);
  });

  it('salta filas sin clave de negocio, con motivo', async () => {
    const repo = new FakeRepo();
    const r = await new ImportListadoPersonalService(repo, hasher).importar([fila({ empleadoCodigo: '' })], 'rrhh@yorga.test', AHORA);
    expect(r.saltados).toEqual([expect.objectContaining({ motivo: 'sin código de empleado' })]);
  });

  it('no importa a nadie de una sociedad fuera del registro (MOOMAI) y lo cuenta en el informe', async () => {
    const repo = new FakeRepo();
    const r = await new ImportListadoPersonalService(repo, hasher).importar(
      [fila({ empleadoCodigo: '1', empresaCodigo: '97', empresaNombre: 'MOOMAI, S.L.', matricula: '0' }), fila({ empleadoCodigo: '2' })],
      'rrhh@yorga.test',
      AHORA,
    );
    expect(r.totales).toEqual({ creados: 1, actualizados: 0, saltados: 0 });
    expect(r.listado?.sociedadesExcluidas).toEqual([{ nombre: 'MOOMAI, S.L.', personas: 1, conFicha: 0 }]);
    expect(repo.companies.has('97')).toBe(false);
    expect(repo.users.size).toBe(1);
    expect(r.listado?.matriculasSinCentro).toEqual([]);
  });

  it('avisa si alguien de una sociedad excluida ya tenía ficha, sin tocarla', async () => {
    const repo = new FakeRepo();
    repo.companies.set('97', 7);
    repo.fichas.set('7-1', { id: 1, userId: 1, data: {} as never, active: true, categoriaNombre: null, contratoCodigo: null });
    const r = await new ImportListadoPersonalService(repo, hasher).importar([fila({ empleadoCodigo: '1', empresaCodigo: '97', empresaNombre: 'MOOMAI, S.L.' })], 'rrhh@yorga.test', AHORA);
    expect(r.listado?.sociedadesExcluidas).toEqual([{ nombre: 'MOOMAI, S.L.', personas: 1, conFicha: 1 }]);
    expect(repo.historial).toEqual([]);
  });

  it('varios códigos de empresa comparten la sociedad (CIF); la que no casa se importa y se reporta', async () => {
    const repo = new FakeRepo();
    const r = await new ImportListadoPersonalService(repo, hasher).importar(
      [
        fila({ empleadoCodigo: '1', empresaCodigo: '12', empresaNombre: 'YORGA, S.A.U' }),
        fila({ empleadoCodigo: '1', empresaCodigo: '120', empresaNombre: 'Yorga SAU' }),
        fila({ empleadoCodigo: '1', empresaCodigo: '300', empresaNombre: 'NUEVA, S.L.' }),
      ],
      'rrhh@yorga.test',
      AHORA,
    );
    expect(r.totales.creados).toBe(3);
    expect([...repo.sociedadDeEmpresa]).toEqual([['12', 2], ['120', 2], ['300', undefined]]);
    expect(r.listado?.sociedadesSinCif).toEqual([{ codigo: '300', nombre: 'NUEVA, S.L.' }]);
  });

  it('catálogo de convenios: crea y actualiza por código, sin duplicar', async () => {
    const repo = new FakeRepo();
    const svc = new ImportListadoPersonalService(repo, hasher);
    const filas = [
      { fila: 2, codigo: '1', nombre: 'COMERCIO CALZADO VALENCIA smi 26', regcon: '46000865011981', vigencia: '2026-01-01' },
      { fila: 3, codigo: '100', nombre: 'CONVENIO INDUSTRIA CALZADO smi26', regcon: '99000805011981', vigencia: '2025-01-01' },
    ];
    expect(await svc.importarConvenios(filas)).toMatchObject({ creados: 1, actualizados: 1 });
    expect(await svc.importarConvenios(filas)).toMatchObject({ creados: 0, actualizados: 2 });
    expect(repo.convenios).toHaveLength(3);
    expect(repo.convenios.find((c) => c.code === '1')).toMatchObject({ name: 'COMERCIO CALZADO VALENCIA smi 26', regcon: '46000865011981' });
  });
});
