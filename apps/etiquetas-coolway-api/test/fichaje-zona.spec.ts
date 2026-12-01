import { FichajeService } from '../src/rrhh/application/fichaje.service';
import { TimeEntryRepository, TimeEntryRow } from '../src/rrhh/application/ports';
import { RrhhActivityRecorder } from '../src/rrhh/application/rrhh-activity.port';
import { ZonaResolver, zonaVigente } from '../src/rrhh/application/zona.port';
import { claveDiaEn } from '../src/rrhh/domain/zona-horaria';
import { PrismaService } from '../src/infrastructure/db/prisma.service';

/** Repo en memoria que guarda también la zona y el desfase congelados. */
function repoMem(): TimeEntryRepository & { filas: TimeEntryRow[] } {
  const filas: TimeEntryRow[] = [];
  let seq = 1;
  return {
    filas,
    add: async (e) => {
      const fila: TimeEntryRow = {
        id: seq++,
        employeeId: e.employeeId,
        kind: e.kind,
        at: e.at ?? new Date(),
        source: e.source,
        note: e.note ?? null,
        actorEmail: e.actorEmail ?? null,
        correctsId: e.correctsId ?? null,
        latitude: null,
        longitude: null,
        accuracy: null,
        timeZone: e.timeZone ?? null,
        utcOffsetMin: e.utcOffsetMin ?? null,
      };
      filas.push(fila);
      return fila;
    },
    findById: async (id) => filas.find((r) => r.id === id) ?? null,
    listBetween: async (employeeId, desde, hasta) =>
      filas.filter((r) => r.employeeId === employeeId && r.at >= desde && r.at < hasta).sort((a, b) => a.at.getTime() - b.at.getTime()),
    listBetweenMany: async (ids, desde, hasta) =>
      filas.filter((r) => ids.includes(r.employeeId) && r.at >= desde && r.at < hasta).sort((a, b) => a.at.getTime() - b.at.getTime()),
  };
}

const db = { $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}) } as unknown as PrismaService;
const recorder: RrhhActivityRecorder = { record: async () => undefined };

/** Resolver con una zona fija por empleado. */
const zonas = (porEmpleado: Record<number, string>): ZonaResolver => ({
  zonaDe: async (id) => porEmpleado[id] ?? 'Europe/Madrid',
  zonasDe: async (ids) => new Map(ids.map((id) => [id, porEmpleado[id] ?? 'Europe/Madrid'])),
  zonaDeCentro: async () => 'Europe/Madrid',
});

describe('AUTO-46 · fichaje en la zona del trabajador', () => {
  afterEach(() => jest.useRealTimers());

  it('cada fichaje congela su zona y su desfase: Valencia en invierno (+01:00) y en verano (+02:00)', async () => {
    const repo = repoMem();
    const svc = new FichajeService(repo, recorder, db, zonas({ 1: 'Europe/Madrid' }));
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2027-01-15T08:00:00Z')); // 9:00 Madrid
    await svc.fichar(1, 'IN');
    jest.setSystemTime(new Date('2027-07-15T07:00:00Z')); // 9:00 Madrid, otro día: entrada nueva
    await svc.fichar(1, 'IN');
    const [ene, jul] = repo.filas;
    expect([ene.timeZone, ene.utcOffsetMin]).toEqual(['Europe/Madrid', 60]);
    expect([jul.timeZone, jul.utcOffsetMin]).toEqual(['Europe/Madrid', 120]);
  });

  it('Canarias: el fichaje de las 10:00 canarias queda con Atlantic/Canary y +00:00 en invierno', async () => {
    const repo = repoMem();
    const svc = new FichajeService(repo, recorder, db, zonas({ 7: 'Atlantic/Canary' }));
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2027-01-15T10:00:00Z'));
    const j = await svc.fichar(7, 'IN');
    expect(repo.filas[0].timeZone).toBe('Atlantic/Canary');
    expect(repo.filas[0].utcOffsetMin).toBe(0);
    expect(j.fecha).toBe('2027-01-15');
    expect(j.zona).toBe('Atlantic/Canary');
  });

  it('a las 00:30 de Madrid (23:30 UTC del día anterior) «hoy» es ya el día nuevo', async () => {
    const repo = repoMem();
    const svc = new FichajeService(repo, recorder, db, zonas({ 1: 'Europe/Madrid' }));
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2027-01-14T23:30:00Z'));
    const j = await svc.fichar(1, 'IN');
    expect(j.fecha).toBe('2027-01-15');
    jest.useRealTimers();
    const dias = await svc.historico(1, '2027-01-15', '2027-01-16');
    expect(dias.map((d) => d.fecha)).toEqual(['2027-01-15']);
  });

  it('la tienda cambia de zona: los fichajes viejos se agrupan y se ven con la zona con la que se ficharon', async () => {
    const repo = repoMem();
    // Fichado a las 00:30 del 1-feb-2027 en Madrid (23:30 UTC del 31-ene) con la zona antigua (mal puesta) de la tienda.
    repo.filas.push({ id: 1, employeeId: 7, kind: 'IN', at: new Date('2027-01-31T23:30:00Z'), source: 'WEB', note: null, actorEmail: null, correctsId: null, latitude: null, longitude: null, accuracy: null, timeZone: 'Europe/Madrid', utcOffsetMin: 60 });
    // Hoy la tienda ya está en Atlantic/Canary, donde ese instante serían las 23:30 del 31-ene.
    const svc = new FichajeService(repo, recorder, db, zonas({ 7: 'Atlantic/Canary' }));
    const dias = await svc.historico(7, '2027-01-30', '2027-02-03');
    expect(dias.map((d) => d.fecha)).toEqual(['2027-02-01']); // se ve con la zona con la que se fichó
  });

  it('un fichaje viejo sin zona (anterior a AUTO-46) se lee como Europe/Madrid', async () => {
    const repo = repoMem();
    repo.filas.push({ id: 1, employeeId: 1, kind: 'IN', at: new Date('2026-11-30T23:15:00Z'), source: 'WEB', note: null, actorEmail: null, correctsId: null, latitude: null, longitude: null, accuracy: null });
    const svc = new FichajeService(repo, recorder, db, zonas({ 1: 'Europe/Madrid' }));
    const dias = await svc.historico(1, '2026-11-30', '2026-12-02');
    expect(dias.map((d) => d.fecha)).toEqual(['2026-12-01']); // 00:15 del 1-dic en Madrid
  });

  it('trabajador que cambia de tienda: sus fichajes de Madrid siguen en hora peninsular', async () => {
    const repo = repoMem();
    repo.filas.push({ id: 1, employeeId: 3, kind: 'IN', at: new Date('2027-01-10T23:30:00Z'), source: 'WEB', note: null, actorEmail: null, correctsId: null, latitude: null, longitude: null, accuracy: null, timeZone: 'Europe/Madrid', utcOffsetMin: 60 });
    const svc = new FichajeService(repo, recorder, db, zonas({ 3: 'Atlantic/Canary' })); // ahora en Las Palmas
    const det = await svc.diaDetalle(3, '2027-01-11'); // 00:30 del 11 en Madrid (23:30 del 10 en Canarias)
    expect(det.entradas).toHaveLength(1);
  });

  it('la corrección de RRHH congela la zona en la hora corregida y la anulación hereda la del fichaje anulado', async () => {
    const repo = repoMem();
    const svc = new FichajeService(repo, recorder, db, zonas({ 1: 'Europe/Madrid' }));
    await svc.corregir(1, { action: 'ADD', kind: 'IN', at: new Date('2027-07-15T07:00:00Z') }, { email: 'rrhh@y.com' });
    expect(repo.filas[0].timeZone).toBe('Europe/Madrid');
    expect(repo.filas[0].utcOffsetMin).toBe(120);
    await svc.corregir(1, { action: 'VOID', targetId: 1 }, { email: 'rrhh@y.com' });
    expect(repo.filas[1].timeZone).toBe('Europe/Madrid');
    expect(repo.filas[1].utcOffsetMin).toBe(120);
  });
});

describe('AUTO-46 · noche del cambio de hora de octubre (31-oct-2027)', () => {
  it('de las 02:00 (verano) a las 02:00 (invierno) en Madrid se cuentan 60 minutos reales, no 0', async () => {
    const repo = repoMem();
    const svc = new FichajeService(repo, recorder, db, zonas({ 1: 'Europe/Madrid' }));
    await svc.corregir(1, { action: 'ADD', kind: 'IN', at: new Date('2027-10-31T00:00:00Z') }, { email: 'rrhh@y.com' }); // 02:00 CEST
    await svc.corregir(1, { action: 'ADD', kind: 'OUT', at: new Date('2027-10-31T01:00:00Z') }, { email: 'rrhh@y.com' }); // 02:00 CET
    expect([repo.filas[0].utcOffsetMin, repo.filas[1].utcOffsetMin]).toEqual([120, 60]);
    const det = await svc.diaDetalle(1, '2027-10-31');
    expect(det.minutosTrabajados).toBe(60);
  });
});

describe('AUTO-46 · zona vigente de una tienda (historial con fecha de efecto)', () => {
  const historial = [
    { timeZone: 'Europe/Madrid', desde: '2000-01-01' },
    { timeZone: 'Atlantic/Canary', desde: '2027-02-01' },
  ];
  it('antes de la fecha de efecto, la zona antigua; desde ella, la nueva', () => {
    expect(zonaVigente(historial, new Date('2027-01-31T12:00:00Z'), claveDiaEn)).toBe('Europe/Madrid');
    expect(zonaVigente(historial, new Date('2027-02-01T12:00:00Z'), claveDiaEn)).toBe('Atlantic/Canary');
  });
  it('la fecha de efecto se mide en la zona nueva (00:30 canarias del 1-feb ya es la nueva)', () => {
    expect(zonaVigente(historial, new Date('2027-02-01T00:30:00Z'), claveDiaEn)).toBe('Atlantic/Canary');
  });
  it('sin historial, Europe/Madrid', () => {
    expect(zonaVigente([], new Date(), claveDiaEn)).toBe('Europe/Madrid');
  });
});
