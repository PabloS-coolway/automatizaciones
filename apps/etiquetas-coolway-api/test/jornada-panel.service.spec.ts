import { HorarioTiendaRow, JornadaAdminRepository } from '../src/rrhh/application/jornada-admin.port';
import { JornadaPanelService } from '../src/rrhh/application/jornada-panel.service';
import { ConfigJornada, JornadaRepository, TurnoRow } from '../src/rrhh/application/jornada.port';
import { EmployeeRow } from '../src/rrhh/application/ports';
import { RrhhActivityRecord, RrhhActivityRecorder } from '../src/rrhh/application/rrhh-activity.port';
import { RrhhService } from '../src/rrhh/application/rrhh.service';
import { ZONA_FIJA } from '../src/rrhh/application/zona.port';
import type { FilaHorarioSemanal } from '../src/rrhh/domain/horario-tienda';
import { instanteDe } from '../src/rrhh/domain/zona-horaria';
import { PasswordHasher } from '../src/auth/application/ports';

const h = (hh: number, mm = 0) => hh * 60 + mm;
const TIENDA = 10;
const OTRA = 20;

const emp = (id: number, nombre: string, rrhhRole: EmployeeRow['rrhhRole'], centerId: number | null, managerId: number | null = null, weeklyMinutes = 2400) =>
  ({ id, fullName: nombre, email: `${id}@y.com`, rrhhRole, centerId, managerId, active: true, weeklyMinutes, center: centerId ? `Tienda ${centerId}` : null }) as EmployeeRow;

const rrhh = emp(1, 'Ángeles RRHH', 'RRHH', null);
const encargada = emp(2, 'Encargada Tienda 10', 'MANAGER', TIENDA);
const dependiente = emp(3, 'Dependiente Tienda 10', 'EMPLEADO', TIENDA, 2, 1200);
const otroEncargado = emp(4, 'Encargado Tienda 20', 'MANAGER', OTRA);
const deOtra = emp(5, 'Dependienta Tienda 20', 'EMPLEADO', OTRA, 4);
const todos = [rrhh, encargada, dependiente, otroEncargado, deOtra];

/** Horario partido de lunes a sábado 10–14 y 17–21 en las dos tiendas. */
const partido: FilaHorarioSemanal[] = [1, 2, 3, 4, 5, 6].flatMap((d) => [
  { diaSemana: d, abre: h(10), cierra: h(14) },
  { diaSemana: d, abre: h(17), cierra: h(21) },
]);

function montar(festivos: Record<string, string> = {}) {
  const turnos: TurnoRow[] = [];
  const zonas: { centerId: number; timeZone: string; desde: string; actorEmail: string | null }[] = [{ centerId: TIENDA, timeZone: 'Europe/Madrid', desde: '2000-01-01', actorEmail: null }];
  const excepciones: { employeeId: number; fecha: string; motivo: string; actorEmail: string }[] = [];
  const admin: JornadaAdminRepository = {
    horarioTienda: async (centerId) =>
      ({ centerId, centro: `Tienda ${centerId}`, zona: 'Europe/Madrid', controlJornada: false, zonas: zonas.filter((z) => z.centerId === centerId), semanal: partido, excepciones: [] }) as HorarioTiendaRow,
    guardarHorarioSemanal: async () => undefined,
    guardarZona: async (centerId, timeZone, desde, actorEmail) => void zonas.push({ centerId, timeZone, desde, actorEmail }),
    contarTurnosDesde: async (_c, desde) => turnos.filter((t) => t.fecha >= desde).length,
    guardarExcepcionApertura: async () => undefined,
    borrarExcepcionApertura: async () => false,
    controlCentro: async () => undefined,
    controlEmpleado: async () => undefined,
    limitesConvenio: async () => null,
    guardarLimitesConvenio: async () => undefined,
    turnosDe: async (ids, desde, hasta) => turnos.filter((t) => ids.includes(t.employeeId) && t.fecha >= desde && t.fecha <= hasta).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    guardarTurno: async (employeeId, fecha, t) => {
      const i = turnos.findIndex((x) => x.employeeId === employeeId && x.fecha === fecha);
      const fila = { employeeId, fecha, ...t };
      if (i >= 0) turnos[i] = fila;
      else turnos.push(fila);
      return fila;
    },
    borrarTurno: async (employeeId, fecha) => {
      const i = turnos.findIndex((x) => x.employeeId === employeeId && x.fecha === fecha);
      return i >= 0 ? turnos.splice(i, 1)[0] : null;
    },
    excepcionesJornadaDe: async () => excepciones,
    guardarExcepcionJornada: async (employeeId, fecha, motivo, actorEmail) => void excepciones.push({ employeeId, fecha, motivo, actorEmail }),
    centroExiste: async (id) => ({ id, nombre: `Tienda ${id}` }),
  };
  const conHabitual = new Set<number>();
  const jornada = {
    config: async (id: number): Promise<ConfigJornada | null> => {
      const e = todos.find((x) => x.id === id);
      return e ? { employeeId: id, weeklyMinutes: e.weeklyMinutes, centerId: e.centerId, controlEmpleado: null, controlCentro: false, convenio: null } : null;
    },
    apertura: async (_c: number, fecha: string) => ({ semanal: partido, excepcion: null, festivo: festivos[fecha] ?? null }),
    guardarPin: async () => undefined,
    datosPin: async () => null,
    // AUTO-49 · Turnos efectivos (aquí sin horario habitual) y quién tiene horario habitual.
    turnos: async () => [],
    horarioHabitual: async () => [],
    guardarHorarioHabitual: async () => undefined,
    tieneHorarioHabitual: async (id: number) => conHabitual.has(id),
  } as unknown as JornadaRepository;
  /** Rama visible: RRHH ve a todos; un encargado, a sí mismo y a quien depende de él. */
  const servicioRrhh = {
    listVisible: async (actor: EmployeeRow) => (actor.rrhhRole === 'RRHH' ? todos : todos.filter((e) => e.id === actor.id || e.managerId === actor.id)),
  } as unknown as RrhhService;
  const registros: RrhhActivityRecord[] = [];
  const recorder: RrhhActivityRecorder = { record: async (r) => void registros.push(r) };
  const hasher: PasswordHasher = { hash: async (p) => `h:${p}`, compare: async () => false };
  const svc = new JornadaPanelService(admin, jornada, ZONA_FIJA, recorder, hasher, servicioRrhh);
  return { svc, turnos, zonas, excepciones, registros, conHabitual };
}

describe('AUTO-46 · cuadrante y panel de jornada', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(instanteDe('2026-12-04', h(12), 'Europe/Madrid')!)); // viernes 4-dic
  afterEach(() => jest.useRealTimers());

  it('la encargada pone el turno de su dependiente y queda en la actividad', async () => {
    const { svc, turnos, registros } = montar();
    const r = await svc.guardarTurno(encargada, dependiente.id, '2026-12-07', { inicio: h(10), fin: h(14), descansoMin: 0 });
    expect(r.ok).toBe(true);
    expect(turnos).toHaveLength(1);
    expect(registros[0]).toMatchObject({ entity: 'TURNO', actorEmail: encargada.email });
  });

  it('Encargado de otra tienda: no puede ver ni cambiar el cuadrante de quien no depende de él', async () => {
    const { svc } = montar();
    await expect(svc.guardarTurno(otroEncargado, dependiente.id, '2026-12-07', { inicio: h(10), fin: h(14), descansoMin: 0 })).rejects.toThrow('No puedes cambiar el cuadrante');
    const c = await svc.cuadrante(otroEncargado, '2026-12-07');
    expect(c.personas.map((p) => p.empleado.id)).not.toContain(dependiente.id);
  });

  it('un trabajador no edita cuadrantes y solo se ve a sí mismo', async () => {
    const { svc } = montar();
    await expect(svc.guardarTurno(dependiente, dependiente.id, '2026-12-07', { inicio: h(10), fin: h(14), descansoMin: 0 })).rejects.toThrow();
    expect((await svc.cuadrante(dependiente, '2026-12-07')).personas.map((p) => p.empleado.id)).toEqual([dependiente.id]);
  });

  it('Turno de ayer: no deja cambiarlo', async () => {
    const { svc } = montar();
    await expect(svc.guardarTurno(encargada, dependiente.id, '2026-12-03', { inicio: h(10), fin: h(14), descansoMin: 0 })).rejects.toThrow('día pasado');
  });

  it('un turno fuera de apertura no se guarda y devuelve el motivo', async () => {
    const { svc, turnos } = montar();
    const r = await svc.guardarTurno(encargada, dependiente.id, '2026-12-07', { inicio: h(9), fin: h(15), descansoMin: 0 });
    expect(r).toEqual({ ok: false, motivos: ['La tienda abre a las 10:00.'] });
    expect(turnos).toHaveLength(0);
  });

  it('Semana por encima del contrato: 20 h, 16 h puestas y otro turno de 6 h → no se guarda', async () => {
    const { svc } = montar();
    for (const f of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']) {
      expect((await svc.guardarTurno(encargada, dependiente.id, f, { inicio: h(10), fin: h(14), descansoMin: 0 })).ok).toBe(true);
    }
    const r = await svc.guardarTurno(encargada, dependiente.id, '2026-12-11', { inicio: h(10), fin: h(21), descansoMin: 300 });
    expect(r).toEqual({ ok: false, motivos: ['La semana pasaría a 22 h de 20 h contratadas.'] });
  });

  it('Copia con choque de festivo: copia del 30-nov al 7-dic menos el 8-dic (festivo, tienda cerrada) y lo explica', async () => {
    const { svc, turnos } = montar({ '2026-12-08': 'Inmaculada' });
    // Semana origen ya pasada en parte: se siembran directamente.
    for (const f of ['2026-11-30', '2026-12-01', '2026-12-02']) turnos.push({ employeeId: dependiente.id, fecha: f, inicio: h(10), fin: h(14), descansoMin: 0 });
    const r = await svc.copiarSemana(encargada, '2026-11-30');
    expect(r.copiados).toBe(2);
    expect(r.noCopiados).toEqual([{ employeeId: dependiente.id, nombre: dependiente.fullName, fecha: '2026-12-08', motivos: ['La tienda está cerrada ese día.'] }]);
    expect(turnos.filter((t) => t.fecha >= '2026-12-07').map((t) => t.fecha)).toEqual(['2026-12-07', '2026-12-09']);
  });

  it('la excepción del encargado exige motivo y queda registrada', async () => {
    const { svc, excepciones, registros } = montar();
    await expect(svc.abrirExcepcion(encargada, dependiente.id, '2027-01-03', '  ')).rejects.toThrow('motivo');
    await svc.abrirExcepcion(encargada, dependiente.id, '2027-01-03', 'inventario');
    expect(excepciones[0]).toMatchObject({ employeeId: dependiente.id, fecha: '2027-01-03', motivo: 'inventario', actorEmail: encargada.email });
    expect(registros.at(-1)).toMatchObject({ entity: 'EXCEPCION_JORNADA' });
  });

  it('Cambio de zona: rechaza desfases fijos; con fecha de efecto avisa de los turnos afectados y queda en el historial', async () => {
    const { svc, zonas, turnos } = montar();
    await expect(svc.cambiarZona(rrhh, TIENDA, 'UTC+1', '2027-02-01')).rejects.toThrow('No valen desfases fijos');
    await expect(svc.cambiarZona(encargada, TIENDA, 'Atlantic/Canary', '2027-02-01')).rejects.toThrow('Solo RRHH');
    turnos.push({ employeeId: dependiente.id, fecha: '2027-02-02', inicio: h(10), fin: h(14), descansoMin: 0 });
    const r = await svc.cambiarZona(rrhh, TIENDA, 'Atlantic/Canary', '2027-02-01');
    expect(r).toEqual({ zona: 'Europe/Madrid', desde: '2027-02-01', turnosAfectados: 1 }); // hoy (dic-2026) sigue vigente Madrid
    expect(zonas.map((z) => z.timeZone)).toEqual(['Europe/Madrid', 'Atlantic/Canary']);
  });

  it('RRHH asigna el PIN (4–6 cifras) sin dejarlo en la actividad', async () => {
    const { svc, registros } = montar();
    await expect(svc.asignarPin(rrhh, dependiente.id, '12')).rejects.toThrow('entre 4 y 6 cifras');
    await expect(svc.asignarPin(encargada, dependiente.id, '1234')).rejects.toThrow('Solo RRHH');
    await svc.asignarPin(rrhh, dependiente.id, '4646');
    expect(JSON.stringify(registros)).not.toContain('4646');
  });
});

describe('AUTO-49 · aviso de «sin turnos» con horario habitual', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(instanteDe('2026-12-04', h(12), 'Europe/Madrid')!));
  afterEach(() => jest.useRealTimers());

  it('al activar el control, quien no tiene turnos ni horario habitual sale en el aviso; con horario habitual, no', async () => {
    const { svc, conHabitual } = montar();
    expect((await svc.controlEmpleado(rrhh, dependiente.id, true)).sinTurnosEstaSemana).toEqual([dependiente.fullName]);
    conHabitual.add(dependiente.id);
    expect((await svc.controlEmpleado(rrhh, dependiente.id, true)).sinTurnosEstaSemana).toEqual([]);
  });
});
