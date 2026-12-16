import {
  completarConHabitual,
  erroresHorarioHabitual,
  textoTurno,
  turnoDeHabitual,
  type DiaHabitual,
} from '../src/rrhh/domain/horario-habitual';
import { duracionNetaTurno, evaluarMarcaje, proximoLimite, resolverLimites, type ContextoJornada } from '../src/rrhh/domain/limites-jornada';
import { instanteDe } from '../src/rrhh/domain/zona-horaria';

// AUTO-49 · Horario habitual por persona o departamento, con franja de entrada flexible (oficinas).

const MADRID = 'Europe/Madrid';
const h = (hh: number, mm = 0) => hh * 60 + mm;
const a = (fecha: string, hh: number, mm = 0) => instanteDe(fecha, h(hh, mm), MADRID)!;

/** Oficina: L–J entrada de 8:00 a 9:30, 8 h y 1 h de descanso; viernes de 8:00 a 9:00, 6 h sin descanso. */
const OFICINA: DiaHabitual[] = [
  ...[1, 2, 3, 4].map((d) => ({ diaSemana: d, entradaDesde: h(8), entradaHasta: h(9, 30), netoMin: 480, descansoMin: 60 })),
  { diaSemana: 5, entradaDesde: h(8), entradaHasta: h(9), netoMin: 360, descansoMin: 0 },
];
// Semana del lunes 7 al domingo 13 de diciembre de 2026.
const SEMANA = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];

describe('AUTO-49 · validar el horario habitual', () => {
  it('un horario correcto no da errores', () => {
    expect(erroresHorarioHabitual(OFICINA, 540)).toEqual([]);
  });
  it('dice qué día está mal y por qué', () => {
    const malos: DiaHabitual[] = [
      { diaSemana: 1, entradaDesde: h(9), entradaHasta: h(8), netoMin: 480, descansoMin: 60 },
      { diaSemana: 2, entradaDesde: h(8), entradaHasta: h(8), netoMin: 0, descansoMin: 0 },
      { diaSemana: 3, entradaDesde: h(8), entradaHasta: h(8), netoMin: 600, descansoMin: 0 },
      { diaSemana: 3, entradaDesde: h(8), entradaHasta: h(8), netoMin: 60, descansoMin: 0 },
      { diaSemana: 8, entradaDesde: h(8), entradaHasta: h(8), netoMin: 60, descansoMin: 0 },
    ];
    const e = erroresHorarioHabitual(malos, 540);
    expect(e).toContain('Lunes: la entrada «hasta» no puede ser anterior a la entrada «desde».');
    expect(e).toContain('Martes: las horas del día tienen que ser más de 0.');
    expect(e).toContain('Miércoles: 10 h superan el máximo de 9 h al día.');
    expect(e).toContain('Miércoles está repetido.');
    expect(e).toContain('Día de la semana no válido (8).');
  });
});

describe('AUTO-49 · del horario habitual a un turno', () => {
  it('con franja: empieza en «desde», acaba como tarde en «hasta» + horas + descanso, y sus horas son las netas', () => {
    const t = turnoDeHabitual(OFICINA[0]);
    expect(t).toEqual({ inicio: h(8), fin: h(18, 30), descansoMin: 60, entradaHasta: h(9, 30) });
    expect(duracionNetaTurno(t, '2026-12-07', MADRID)).toBe(480);
  });
  it('a hora fija (desde = hasta) es un turno normal, sin franja', () => {
    const t = turnoDeHabitual({ diaSemana: 1, entradaDesde: h(8, 30), entradaHasta: h(8, 30), netoMin: 480, descansoMin: 90 });
    expect(t).toEqual({ inicio: h(8, 30), fin: h(18), descansoMin: 90 });
    expect(duracionNetaTurno(t, '2026-12-07', MADRID)).toBe(480);
  });
  it('texto para la app', () => {
    expect(textoTurno(turnoDeHabitual(OFICINA[0]))).toBe('Entrada de 08:00 a 09:30 · 8 h');
    expect(textoTurno({ inicio: h(8, 30), fin: h(18), descansoMin: 90 })).toBe('08:30–18:00');
  });
});

describe('AUTO-49 · completar la semana con el horario habitual', () => {
  const base = { fechas: SEMANA, cuadrante: [], persona: null, departamento: null, festivos: new Set<string>(), ausencias: new Set<string>() };

  it('la persona con horario propio: sus días quedan cubiertos; sábado y domingo libres', () => {
    const r = completarConHabitual({ ...base, persona: OFICINA });
    expect(r.map((t) => t.fecha)).toEqual(SEMANA.slice(0, 5));
    expect(r.every((t) => t.origen === 'HABITUAL')).toBe(true);
    expect(r[4]).toMatchObject({ inicio: h(8), fin: h(15), entradaHasta: h(9) });
  });

  it('manda el cuadrante: el martes tiene turno de 10 a 14 y se respeta', () => {
    const r = completarConHabitual({ ...base, persona: OFICINA, cuadrante: [{ fecha: '2026-12-08', inicio: h(10), fin: h(14), descansoMin: 0 }] });
    expect(r.find((t) => t.fecha === '2026-12-08')).toMatchObject({ inicio: h(10), fin: h(14), origen: 'CUADRANTE' });
    expect(r).toHaveLength(5);
  });

  it('sin horario propio hereda el del departamento', () => {
    const r = completarConHabitual({ ...base, departamento: OFICINA });
    expect(r).toHaveLength(5);
  });

  it('con horario propio NO hereda días sueltos del departamento', () => {
    const r = completarConHabitual({ ...base, persona: OFICINA.slice(0, 4), departamento: OFICINA });
    expect(r.map((t) => t.fecha)).toEqual(SEMANA.slice(0, 4)); // el viernes es libre
  });

  it('festivo y ausencia aprobada anulan el horario habitual, pero no un turno del cuadrante', () => {
    const r = completarConHabitual({
      ...base,
      persona: OFICINA,
      festivos: new Set(['2026-12-08']),
      ausencias: new Set(['2026-12-09', '2026-12-10']),
      cuadrante: [{ fecha: '2026-12-10', inicio: h(10), fin: h(14), descansoMin: 0 }],
    });
    expect(r.map((t) => `${t.fecha}:${t.origen}`)).toEqual(['2026-12-07:HABITUAL', '2026-12-10:CUADRANTE', '2026-12-11:HABITUAL']);
  });

  it('sin horario habitual ni cuadrante no hay turnos', () => {
    expect(completarConHabitual(base)).toEqual([]);
  });
});

describe('AUTO-49 · fichar con franja de entrada flexible', () => {
  const FECHA = '2026-12-07';
  const ctx = (over: Partial<ContextoJornada> = {}): ContextoJornada => ({
    zona: MADRID,
    fecha: FECHA,
    turno: turnoDeHabitual(OFICINA[0]),
    apertura: { limitada: false },
    limites: resolverLimites(null, 2400),
    excepcion: null,
    minutosHoy: 0,
    minutosSemana: 0,
    hayFichajesHoy: false,
    ultimaSalida: null,
    ...over,
  });

  it('dentro de la franja (con el margen de 10 min) deja entrar', () => {
    expect(evaluarMarcaje(ctx(), 'IN', a(FECHA, 7, 55)).permitido).toBe(true);
    expect(evaluarMarcaje(ctx(), 'IN', a(FECHA, 9, 25)).permitido).toBe(true);
  });

  it('demasiado pronto: lo dice con la franja y desde cuándo puede', () => {
    const e = evaluarMarcaje(ctx(), 'IN', a(FECHA, 7, 40));
    expect(e).toMatchObject({ permitido: false, codigo: 'ANTES_DE_TURNO', motivo: 'Tu franja de entrada es de 08:00 a 09:30; puedes fichar a partir de las 07:50.' });
  });

  it('cumplidas las 8 h, no deja volver de una pausa', () => {
    const e = evaluarMarcaje(ctx({ minutosHoy: 480, hayFichajesHoy: true }), 'BREAK_END', a(FECHA, 17));
    expect(e).toMatchObject({ permitido: false, codigo: 'TURNO_CUMPLIDO' });
  });

  it('el aviso es al cumplir las horas, no a la hora de fin más tardía', () => {
    // Entró a las 8:00 y a las 16:50 lleva 7 h 50 trabajadas: el aviso es a las 17:00, no a las 18:30.
    const l = proximoLimite(ctx({ minutosHoy: 470, hayFichajesHoy: true }), a(FECHA, 16, 50));
    expect(l?.at.toISOString()).toBe(a(FECHA, 17).toISOString());
    expect(l?.motivo).toBe('cumples las 8 h de tu turno');
  });
});
