import { FichajeService } from '../src/rrhh/application/fichaje.service';
import { DatosPin, JornadaRepository } from '../src/rrhh/application/jornada.port';
import { EmployeeRow, TimeEntryRepository, TimeEntryRow } from '../src/rrhh/application/ports';
import { RrhhActivityRecord, RrhhActivityRecorder } from '../src/rrhh/application/rrhh-activity.port';
import { EmpleadoTablet, TabletRepository, TabletRow } from '../src/rrhh/application/tablet.port';
import { hashSecretoTablet, TabletError, TabletService } from '../src/rrhh/application/tablet.service';
import { ZONA_FIJA } from '../src/rrhh/application/zona.port';
import { esPinValido, pinBloqueado, trasIntento } from '../src/rrhh/domain/pin';
import { PrismaService } from '../src/infrastructure/db/prisma.service';
import { PasswordHasher } from '../src/auth/application/ports';

const db = { $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}) } as unknown as PrismaService;

function repoFichajes(): TimeEntryRepository & { filas: TimeEntryRow[] } {
  const filas: TimeEntryRow[] = [];
  return {
    filas,
    add: async (e) => {
      const f: TimeEntryRow = { id: filas.length + 1, employeeId: e.employeeId, kind: e.kind, at: e.at ?? new Date(), source: e.source, note: null, actorEmail: null, correctsId: null, latitude: null, longitude: null, accuracy: null, timeZone: e.timeZone ?? null, utcOffsetMin: e.utcOffsetMin ?? null };
      filas.push(f);
      return f;
    },
    findById: async (id) => filas.find((f) => f.id === id) ?? null,
    listBetween: async (id, d, h) => filas.filter((f) => f.employeeId === id && f.at >= d && f.at < h),
    listBetweenMany: async () => [],
  };
}

/** Hasher de mentira: el «hash» es `h:` + el PIN. */
const hasher: PasswordHasher = { hash: async (p) => `h:${p}`, compare: async (p, h) => h === `h:${p}` };

const TIENDA = 10;
const OTRA = 20;
const empleados: EmpleadoTablet[] = [
  { id: 1, userId: 1, fullName: 'Ana Dependienta', companyId: 120, centerId: TIENDA, active: true },
  { id: 2, userId: 2, fullName: 'Luis De Otra Tienda', companyId: 120, centerId: OTRA, active: true },
];

function montar() {
  const pins = new Map<number, DatosPin>([
    [1, { pinHash: 'h:4646', intentos: 0, bloqueadoHasta: null }],
    [2, { pinHash: 'h:1111', intentos: 0, bloqueadoHasta: null }],
  ]);
  const tablets: (TabletRow & { tokenHash: string })[] = [];
  const tabletRepo: TabletRepository = {
    crear: async (i) => {
      const t = { id: tablets.length + 1, centerId: i.centerId, centro: `Tienda ${i.centerId}`, nombre: i.nombre, activa: true, ultimoUso: null, createdAt: new Date(), tokenHash: i.tokenHash };
      tablets.push(t);
      return t;
    },
    listar: async (ids) => tablets.filter((t) => !ids || ids.includes(t.centerId)),
    porId: async (id) => tablets.find((t) => t.id === id) ?? null,
    porHash: async (h) => tablets.find((t) => t.tokenHash === h) ?? null,
    desactivar: async (id) => {
      const t = tablets.find((x) => x.id === id)!;
      t.activa = false;
      return t;
    },
    marcarUso: async (id, c) => {
      tablets.find((x) => x.id === id)!.ultimoUso = c;
    },
    empleadosPorCodigo: async (codigo) => empleados.filter((e) => String(e.id).padStart(4, '0') === codigo),
  };
  const jornada = {
    datosPin: async (id: number) => pins.get(id) ?? null,
    guardarPin: async (id: number, h: string | null) => void pins.set(id, { pinHash: h, intentos: 0, bloqueadoHasta: null }),
    registrarIntentosPin: async (id: number, intentos: number, bloqueadoHasta: Date | null) => void pins.set(id, { ...pins.get(id)!, intentos, bloqueadoHasta }),
  } as unknown as JornadaRepository;
  const registros: RrhhActivityRecord[] = [];
  const recorder: RrhhActivityRecorder = { record: async (r) => void registros.push(r) };
  const fichajes = repoFichajes();
  const svc = new TabletService(tabletRepo, jornada, hasher, recorder, new FichajeService(fichajes, recorder, db, ZONA_FIJA), ZONA_FIJA);
  return { svc, pins, fichajes, registros };
}

const encargado = (centerId: number, rol: EmployeeRow['rrhhRole'] = 'MANAGER') => ({ id: 99, email: 'enc@y.com', rrhhRole: rol, centerId }) as EmployeeRow;

describe('AUTO-46 · PIN (puro)', () => {
  it('4 a 6 cifras', () => {
    expect(['1234', '123456'].every(esPinValido)).toBe(true);
    expect(['123', '1234567', 'abcd', '12 34', 1234].some(esPinValido)).toBe(false);
  });
  it('5 fallos seguidos bloquean 15 minutos; un acierto pone el contador a 0', () => {
    const ahora = new Date('2026-12-07T10:00:00Z');
    let s = { intentos: 0, bloqueadoHasta: null as Date | null };
    for (let i = 0; i < 4; i++) s = trasIntento(s.intentos, false, ahora);
    expect(s).toEqual({ intentos: 4, bloqueadoHasta: null });
    s = trasIntento(s.intentos, false, ahora);
    expect(s.bloqueadoHasta!.toISOString()).toBe('2026-12-07T10:15:00.000Z');
    expect(pinBloqueado(s.bloqueadoHasta, new Date('2026-12-07T10:14:59Z'))).toBe(true);
    expect(pinBloqueado(s.bloqueadoHasta, new Date('2026-12-07T10:15:00Z'))).toBe(false);
    expect(trasIntento(3, true, ahora)).toEqual({ intentos: 0, bloqueadoHasta: null });
  });
});

describe('AUTO-46 · tablet de tienda', () => {
  it('el secreto solo se devuelve al crear; en BD queda su hash', async () => {
    const { svc } = montar();
    const { tablet, secreto } = await svc.crear(encargado(TIENDA), TIENDA, 'Caja');
    expect(secreto.length).toBeGreaterThan(30);
    expect(JSON.stringify(tablet)).not.toContain(secreto);
    expect((tablet as unknown as { tokenHash: string }).tokenHash).toBe(hashSecretoTablet(secreto));
  });

  it('un encargado no puede activar tablets de otra tienda; RRHH sí', async () => {
    const { svc } = montar();
    await expect(svc.crear(encargado(OTRA), TIENDA, 'Caja')).rejects.toThrow('Solo RRHH o el encargado');
    await expect(svc.crear(encargado(OTRA, 'RRHH'), TIENDA, 'Caja')).resolves.toBeTruthy();
  });

  it('Fichar en la tablet: número + PIN de una trabajadora de la tienda → entrada fichada con la hora', async () => {
    const { svc, fichajes } = montar();
    const { secreto } = await svc.crear(encargado(TIENDA), TIENDA, 'Caja');
    const r = await svc.fichar(secreto, '0001', '4646', 'IN');
    expect(r).toMatchObject({ nombre: 'Ana Dependienta', marcaje: 'IN', estado: 'TRABAJANDO' });
    expect(r.hora).toMatch(/^\d{2}:\d{2}$/);
    expect(fichajes.filas[0]).toMatchObject({ employeeId: 1, kind: 'IN', source: 'TABLET' });
  });

  it('Trabajador de otra tienda: no le deja fichar y le dice que no es su tienda', async () => {
    const { svc, fichajes } = montar();
    const { secreto } = await svc.crear(encargado(TIENDA), TIENDA, 'Caja');
    await expect(svc.fichar(secreto, '0002', '1111', 'IN')).rejects.toMatchObject({ tipo: 'OTRA_TIENDA', message: 'Ese número no es de esta tienda.' });
    expect(fichajes.filas).toHaveLength(0);
  });

  it('Intentos fallidos: 5 PIN erróneos bloquean ese número 15 minutos (también con el PIN bueno)', async () => {
    const { svc, pins } = montar();
    const { secreto } = await svc.crear(encargado(TIENDA), TIENDA, 'Caja');
    for (let i = 0; i < 4; i++) await expect(svc.identificar(secreto, '0001', '0000')).rejects.toMatchObject({ tipo: 'PIN' });
    await expect(svc.identificar(secreto, '0001', '0000')).rejects.toMatchObject({ tipo: 'PIN_BLOQUEADO' });
    expect(pins.get(1)!.bloqueadoHasta).not.toBeNull();
    await expect(svc.identificar(secreto, '0001', '4646')).rejects.toMatchObject({ tipo: 'PIN_BLOQUEADO' });
  });

  it('un acierto tras fallos pone el contador a 0', async () => {
    const { svc, pins } = montar();
    const { secreto } = await svc.crear(encargado(TIENDA), TIENDA, 'Caja');
    await expect(svc.identificar(secreto, '0001', '0000')).rejects.toBeInstanceOf(TabletError);
    expect(pins.get(1)!.intentos).toBe(1);
    await svc.identificar(secreto, '0001', '4646');
    expect(pins.get(1)!.intentos).toBe(0);
  });

  it('Tablet desactivada: deja de poder fichar inmediatamente', async () => {
    const { svc, registros } = montar();
    const { tablet, secreto } = await svc.crear(encargado(TIENDA), TIENDA, 'Caja');
    await svc.desactivar(encargado(TIENDA, 'RRHH'), tablet.id);
    await expect(svc.fichar(secreto, '0001', '4646', 'IN')).rejects.toMatchObject({ tipo: 'TABLET_NO_VALIDA' });
    expect(registros.map((r) => r.entity)).toEqual(['TABLET', 'TABLET']);
  });

  it('un secreto inventado no vale', async () => {
    const { svc } = montar();
    await expect(svc.estado('inventado')).rejects.toMatchObject({ tipo: 'TABLET_NO_VALIDA' });
    await expect(svc.estado(undefined)).rejects.toMatchObject({ tipo: 'TABLET_NO_VALIDA' });
  });

  it('sin PIN puesto, se le dice cómo ponerlo', async () => {
    const { svc, pins } = montar();
    pins.set(1, { pinHash: null, intentos: 0, bloqueadoHasta: null });
    const { secreto } = await svc.crear(encargado(TIENDA), TIENDA, 'Caja');
    await expect(svc.identificar(secreto, '0001', '4646')).rejects.toMatchObject({ tipo: 'SIN_PIN' });
  });
});
