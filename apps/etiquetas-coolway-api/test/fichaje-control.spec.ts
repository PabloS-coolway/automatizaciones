import { FichajeBloqueadoError, FichajeService } from '../src/rrhh/application/fichaje.service';
import { ConfigJornada, JornadaRepository, TurnoRow } from '../src/rrhh/application/jornada.port';
import { TimeEntryRepository, TimeEntryRow } from '../src/rrhh/application/ports';
import { RrhhActivityRecorder } from '../src/rrhh/application/rrhh-activity.port';
import { ZONA_FIJA } from '../src/rrhh/application/zona.port';
import { instanteDe } from '../src/rrhh/domain/zona-horaria';
import { PrismaService } from '../src/infrastructure/db/prisma.service';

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
const h = (hh: number, mm = 0) => hh * 60 + mm;
const enMadrid = (fecha: string, hh: number, mm = 0) => instanteDe(fecha, h(hh, mm), 'Europe/Madrid')!;

/** Repo de jornada en memoria: un trabajador, sus turnos y su configuración. */
function jornadaMem(cfg: Partial<ConfigJornada>, turnos: TurnoRow[] = [], excepciones: Record<string, string> = {}): JornadaRepository & { bloqueos: number } {
  const repo = {
    bloqueos: 0,
    config: async (id: number) => ({ employeeId: id, weeklyMinutes: 2400, centerId: null, controlEmpleado: null, controlCentro: false, convenio: null, ...cfg }),
    turnos: async (id: number, desde: string, hasta: string) => turnos.filter((t) => t.employeeId === id && t.fecha >= desde && t.fecha <= hasta),
    excepcion: async (_id: number, fecha: string) => (excepciones[fecha] ? { motivo: excepciones[fecha] } : null),
    apertura: async () => ({ semanal: [], excepcion: null, festivo: null }),
    bloquear: async () => {
      repo.bloqueos++;
    },
    datosPin: async () => null,
    guardarPin: async () => undefined,
    registrarIntentosPin: async () => undefined,
    horarioHabitual: async () => [],
    guardarHorarioHabitual: async () => undefined,
    tieneHorarioHabitual: async () => false,
  };
  return repo;
}

const nuevo = (repo: TimeEntryRepository, jornada?: JornadaRepository) => new FichajeService(repo, recorder, db, ZONA_FIJA, jornada);

describe('AUTO-46 · fichar con control de jornada', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(enMadrid('2026-12-07', 10))); // lunes 10:00
  afterEach(() => jest.useRealTimers());

  it('sin control activado se ficha como antes (aunque no haya turno)', async () => {
    const repo = repoMem();
    const j = await nuevo(repo, jornadaMem({ controlCentro: false })).fichar(1, 'IN');
    expect(j.estado).toBe('TRABAJANDO');
  });

  it('Piloto en Informática: con el control del trabajador activado y sin turno, NO queda fichado y dice por qué', async () => {
    const repo = repoMem();
    const svc = nuevo(repo, jornadaMem({ controlEmpleado: true }));
    await expect(svc.fichar(1, 'IN')).rejects.toMatchObject({ codigo: 'SIN_TURNO', message: 'Hoy no tienes turno en el cuadrante; habla con tu encargado.' });
    expect(repo.filas).toHaveLength(0);
  });

  it('AUTO-49 · BUG: con horario habitual en franja (11:00–12:30), a las 10:00 el motivo habla de la franja (el contexto no pierde «entradaHasta»)', async () => {
    // Visto en la prueba real del 4-dic-2026: el contexto copiaba el turno sin `entradaHasta` y decía «Tu turno empieza…».
    const repo = repoMem();
    const jornada = jornadaMem({ controlEmpleado: true }, [{ employeeId: 1, fecha: '2026-12-07', inicio: h(11), fin: h(21, 30), descansoMin: 60, entradaHasta: h(12, 30), origen: 'HABITUAL' }]);
    await expect(nuevo(repo, jornada).fichar(1, 'IN')).rejects.toMatchObject({ codigo: 'ANTES_DE_TURNO', message: 'Tu franja de entrada es de 11:00 a 12:30; puedes fichar a partir de las 10:50.' });
    expect(repo.filas).toHaveLength(0);
  });

  it('el control del trabajador manda sobre el del centro (false explícito desactiva aunque el centro lo tenga)', async () => {
    const repo = repoMem();
    const j = await nuevo(repo, jornadaMem({ controlEmpleado: false, controlCentro: true })).fichar(1, 'IN');
    expect(j.estado).toBe('TRABAJANDO');
  });

  it('con turno 8:15–18:00 a las 10:00 deja entrar, y bloquea la fila del empleado al fichar', async () => {
    const repo = repoMem();
    const jornada = jornadaMem({ controlCentro: true }, [{ employeeId: 1, fecha: '2026-12-07', inicio: h(8, 15), fin: h(18), descansoMin: 90 }]);
    const j = await nuevo(repo, jornada).fichar(1, 'IN');
    expect(j.estado).toBe('TRABAJANDO');
    expect(jornada.bloqueos).toBe(1);
  });

  it('la salida se ficha siempre, aunque el turno haya acabado', async () => {
    const repo = repoMem();
    const jornada = jornadaMem({ controlCentro: true }, [{ employeeId: 1, fecha: '2026-12-07', inicio: h(8), fin: h(9, 30), descansoMin: 0 }]);
    repo.filas.push({ id: 99, employeeId: 1, kind: 'IN', at: enMadrid('2026-12-07', 8), source: 'WEB', note: null, actorEmail: null, correctsId: null, latitude: null, longitude: null, accuracy: null, timeZone: 'Europe/Madrid', utcOffsetMin: 60 });
    const j = await nuevo(repo, jornada).fichar(1, 'OUT');
    expect(j.estado).toBe('FUERA');
  });

  it('el rechazo lleva desde cuándo se podrá (turno a las 10:30, margen 10 → 10:20)', async () => {
    const repo = repoMem();
    const jornada = jornadaMem({ controlCentro: true }, [{ employeeId: 1, fecha: '2026-12-07', inicio: h(10, 30), fin: h(14), descansoMin: 0 }]);
    const err = await nuevo(repo, jornada).fichar(1, 'IN').catch((e) => e);
    expect(err).toBeInstanceOf(FichajeBloqueadoError);
    expect((err as FichajeBloqueadoError).desde!.toISOString()).toBe(enMadrid('2026-12-07', 10, 20).toISOString());
  });

  it('Inventario: la excepción del encargado deja fichar sin turno', async () => {
    const repo = repoMem();
    const j = await nuevo(repo, jornadaMem({ controlCentro: true }, [], { '2026-12-07': 'inventario' })).fichar(1, 'IN');
    expect(j.estado).toBe('TRABAJANDO');
  });

  it('Autocorrección que se pasa: añadirse una entrada a las 7:00 con turno a las 10:00 → no se guarda y se dice que lo pida a RRHH', async () => {
    const repo = repoMem();
    const jornada = jornadaMem({ controlCentro: true }, [{ employeeId: 1, fecha: '2026-12-07', inicio: h(10), fin: h(18), descansoMin: 60 }]);
    const err = await nuevo(repo, jornada)
      .corregirPropio(1, { action: 'ADD', kind: 'IN', at: enMadrid('2026-12-07', 7) }, { email: 'yo@y.com' })
      .catch((e) => e);
    expect(err).toBeInstanceOf(FichajeBloqueadoError);
    expect((err as Error).message).toContain('pídeselo a RRHH');
    expect(repo.filas).toHaveLength(0);
  });

  it('Corrección de RRHH: añade una salida a las 22:30 aunque el turno acabara a las 21:00, con su correo', async () => {
    const repo = repoMem();
    const jornada = jornadaMem({ controlCentro: true }, [{ employeeId: 1, fecha: '2026-12-06', inicio: h(10), fin: h(21), descansoMin: 60 }]);
    await nuevo(repo, jornada).corregir(1, { action: 'ADD', kind: 'OUT', at: enMadrid('2026-12-06', 22, 30) }, { email: 'rrhh@y.com' });
    expect(repo.filas[0]).toMatchObject({ kind: 'OUT', actorEmail: 'rrhh@y.com', source: 'CORRECTION' });
  });

  it('Jornada que se alarga: turno hasta las 14:00 y sigue fichado a las 14:15 → incidencia en el panel (no se cierra sola)', async () => {
    const repo = repoMem();
    const jornada = jornadaMem({ controlCentro: true }, [{ employeeId: 1, fecha: '2026-12-07', inicio: h(10), fin: h(14), descansoMin: 0 }]);
    const svc = nuevo(repo, jornada);
    await svc.fichar(1, 'IN'); // 10:00
    jest.setSystemTime(enMadrid('2026-12-07', 14, 5));
    expect((await svc.panel([{ id: 1, fullName: 'Ana' }])).incidencias).toEqual([]); // dentro del margen de 10 min
    jest.setSystemTime(enMadrid('2026-12-07', 14, 15));
    const panel = await svc.panel([{ id: 1, fullName: 'Ana' }]);
    expect(panel.incidencias).toEqual([
      { employeeId: 1, fullName: 'Ana', fecha: '2026-12-07', tipo: 'PASADO_TURNO', detalle: 'sigue trabajando pasado su turno (acababa a las 14:00)' },
    ]);
    expect(panel.ahora[0].estado).toBe('TRABAJANDO');
    expect(repo.filas).toHaveLength(1); // nadie ha cerrado la jornada por él
  });

  it('sin control activado no hay incidencia de turno pasado', async () => {
    const repo = repoMem();
    const jornada = jornadaMem({ controlCentro: false }, [{ employeeId: 1, fecha: '2026-12-07', inicio: h(8), fin: h(9), descansoMin: 0 }]);
    const svc = nuevo(repo, jornada);
    await svc.fichar(1, 'IN');
    expect((await svc.panel([{ id: 1, fullName: 'Ana' }])).incidencias).toEqual([]);
  });
});
