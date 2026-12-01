import { aperturaDelDia, abiertaEn, erroresHorarioSemanal, type Apertura, type FilaHorarioSemanal } from '../src/rrhh/domain/horario-tienda';
import {
  CODIGOS_RECHAZO,
  duracionNetaTurno,
  evaluarMarcaje,
  evaluarTurno,
  horasTexto,
  LIMITES_GENERALES,
  proximoLimite,
  resolverLimites,
  type ContextoJornada,
  type ContextoTurno,
  type Evaluacion,
} from '../src/rrhh/domain/limites-jornada';
import { instanteDe } from '../src/rrhh/domain/zona-horaria';

const MADRID = 'Europe/Madrid';
const h = (hh: number, mm = 0) => hh * 60 + mm;
/** Instante de la hora local hh:mm del día `fecha` en Madrid. */
const a = (fecha: string, hh: number, mm = 0, zona = MADRID) => instanteDe(fecha, h(hh, mm), zona)!;

/** Horario partido de lunes a sábado 10–14 y 17–21, domingo cerrado. */
const partido: FilaHorarioSemanal[] = [1, 2, 3, 4, 5, 6].flatMap((d) => [
  { diaSemana: d, abre: h(10), cierra: h(14) },
  { diaSemana: d, abre: h(17), cierra: h(21) },
]);
const SIN_LIMITE: Apertura = { limitada: false };

describe('AUTO-46 · límites del convenio (2.6)', () => {
  it('Convenio sin rellenar: 9 h al día, 40 h a la semana, 12 h de descanso y 10 min de margen', () => {
    const l = resolverLimites(null, null);
    expect(l).toMatchObject({ maxMinDia: 540, maxMinSemana: 2400, descansoMin: 720, margenMin: 10, minSemana: 2400, fuenteSemana: 'CONVENIO' });
    expect(resolverLimites({ maxMinDia: null }, null).maxMinDia).toBe(LIMITES_GENERALES.maxMinDia);
  });
  it('Convenio con límites propios: un máximo de 8 h al día manda', () => {
    expect(resolverLimites({ maxMinDia: 480 }, 2400).maxMinDia).toBe(480);
  });
  it('Contrato a tiempo parcial: 20 h semanales con un convenio de 40 h → le corresponden 20 h', () => {
    expect(resolverLimites({ maxMinSemana: 2400 }, 1200)).toMatchObject({ minSemana: 1200, fuenteSemana: 'CONTRATO' });
  });
  it('un contrato por encima del máximo del convenio queda topado por el convenio', () => {
    expect(resolverLimites({ maxMinSemana: 2400 }, 2700)).toMatchObject({ minSemana: 2400, fuenteSemana: 'CONVENIO' });
  });
  it('texto de horas', () => {
    expect([horasTexto(1320), horasTexto(495), horasTexto(45)]).toEqual(['22 h', '8 h 15', '45 min']);
  });
});

describe('AUTO-46 · apertura efectiva de la tienda (2.7)', () => {
  it('Horario partido: el lunes 7-dic-2026 abre 10–14 y 17–21; el domingo está cerrada', () => {
    const lun = aperturaDelDia({ fecha: '2026-12-07', semanal: partido });
    expect(lun).toEqual({ limitada: true, origen: 'SEMANAL', tramos: [{ abre: 600, cierra: 840 }, { abre: 1020, cierra: 1260 }] });
    expect(aperturaDelDia({ fecha: '2026-12-13', semanal: partido })).toMatchObject({ limitada: true, tramos: [] });
  });
  it('Black Friday: la excepción del 27-nov-2026 (9:00–22:00) manda sobre el horario semanal', () => {
    const bf = aperturaDelDia({ fecha: '2026-11-27', semanal: partido, excepcion: { cerrado: false, tramos: [{ abre: h(9), cierra: h(22) }] } });
    expect(bf).toMatchObject({ origen: 'EXCEPCION', tramos: [{ abre: 540, cierra: 1320 }] });
  });
  it('Festivo con apertura: el 8-dic-2026 festivo, con excepción 11:00–20:00, cuenta como abierta', () => {
    const sinExc = aperturaDelDia({ fecha: '2026-12-08', semanal: partido, festivo: 'Inmaculada' });
    expect(sinExc).toMatchObject({ origen: 'FESTIVO', tramos: [] });
    const conExc = aperturaDelDia({ fecha: '2026-12-08', semanal: partido, festivo: 'Inmaculada', excepcion: { cerrado: false, tramos: [{ abre: h(11), cierra: h(20) }] } });
    expect(conExc).toMatchObject({ origen: 'EXCEPCION', tramos: [{ abre: 660, cierra: 1200 }] });
  });
  it('una tienda sin horario no limita', () => {
    expect(aperturaDelDia({ fecha: '2026-12-07', semanal: [] })).toEqual({ limitada: false });
    expect(abiertaEn(SIN_LIMITE, h(3))).toBe(true);
  });
  it('valida el horario semanal: tramos solapados, invertidos o más de dos', () => {
    expect(erroresHorarioSemanal(partido)).toEqual([]);
    expect(erroresHorarioSemanal([{ diaSemana: 1, abre: h(10), cierra: h(15) }, { diaSemana: 1, abre: h(14), cierra: h(20) }])).toHaveLength(1);
    expect(erroresHorarioSemanal([{ diaSemana: 2, abre: h(14), cierra: h(10) }])).toHaveLength(1);
    expect(erroresHorarioSemanal([1, 2, 3].map((i) => ({ diaSemana: 3, abre: h(i * 5), cierra: h(i * 5 + 1) })))).toHaveLength(1);
  });
});

/** Contexto base: lunes 7-dic-2026 en Madrid, sin turno, tienda sin horario, límites generales, nada trabajado. */
function ctx(over: Partial<ContextoJornada> = {}): ContextoJornada {
  return {
    zona: MADRID,
    fecha: '2026-12-07',
    turno: null,
    apertura: SIN_LIMITE,
    limites: resolverLimites(null, 2400),
    excepcion: null,
    minutosHoy: 0,
    minutosSemana: 0,
    hayFichajesHoy: false,
    ultimaSalida: null,
    ...over,
  };
}
const codigo = (e: Evaluacion) => (e.permitido ? 'OK' : e.codigo);

describe('AUTO-46 · evaluarMarcaje (3.1)', () => {
  it('Entrada sin turno: no deja y lo dice', () => {
    const e = evaluarMarcaje(ctx(), 'IN', a('2026-12-07', 9));
    expect(e).toMatchObject({ permitido: false, codigo: 'SIN_TURNO', motivo: 'Hoy no tienes turno en el cuadrante; habla con tu encargado.' });
  });

  it('Demasiado pronto: turno 10:00–14:00 con 10 min de margen, a las 9:40 → a partir de las 9:50', () => {
    const e = evaluarMarcaje(ctx({ turno: { inicio: h(10), fin: h(14), descansoMin: 0 } }), 'IN', a('2026-12-07', 9, 40));
    expect(codigo(e)).toBe('ANTES_DE_TURNO');
    if (!e.permitido) {
      expect(e.motivo).toContain('09:50');
      expect(e.desde!.toISOString()).toBe(a('2026-12-07', 9, 50).toISOString());
    }
    expect(evaluarMarcaje(ctx({ turno: { inicio: h(10), fin: h(14), descansoMin: 0 } }), 'IN', a('2026-12-07', 9, 50)).permitido).toBe(true);
  });

  it('Tienda cerrada: volver de la pausa a las 15:00 con horario 10–14 y 17–21 → abre a las 17:00', () => {
    const c = ctx({ turno: { inicio: h(10), fin: h(21), descansoMin: 180 }, apertura: aperturaDelDia({ fecha: '2026-12-07', semanal: partido }), minutosHoy: 240, hayFichajesHoy: true });
    const e = evaluarMarcaje(c, 'BREAK_END', a('2026-12-07', 15));
    expect(codigo(e)).toBe('TIENDA_CERRADA');
    if (!e.permitido) expect(e.motivo).toBe('La tienda está cerrada ahora; abre a las 17:00.');
    expect(evaluarMarcaje(c, 'BREAK_END', a('2026-12-07', 16, 55)).permitido).toBe(true); // dentro del margen
  });

  it('Semana cumplida: contrato de 20 h ya cumplidas el jueves → el viernes no deja entrar', () => {
    const c = ctx({ fecha: '2026-12-11', turno: { inicio: h(10), fin: h(14), descansoMin: 0 }, limites: resolverLimites(null, 1200), minutosSemana: 1200 });
    const e = evaluarMarcaje(c, 'IN', a('2026-12-11', 10));
    expect(e).toMatchObject({ permitido: false, codigo: 'SEMANA_CUMPLIDA', motivo: 'Ya has cumplido tus 20 h de esta semana.' });
  });

  it('Turno de la hoja cumplido: lunes 8:15–18:00 con 90 min, a las 18:30 → ya ha terminado su turno', () => {
    const c = ctx({ turno: { inicio: h(8, 15), fin: h(18), descansoMin: 90 }, minutosHoy: 495, hayFichajesHoy: true });
    const e = evaluarMarcaje(c, 'IN', a('2026-12-07', 18, 30));
    expect(codigo(e)).toBe('TURNO_TERMINADO');
    // Y dentro del horario pero con las 8 h 15 ya hechas, tampoco:
    expect(codigo(evaluarMarcaje(c, 'IN', a('2026-12-07', 17, 30)))).toBe('TURNO_CUMPLIDO');
  });

  it('Entrada sin descanso suficiente: salió ayer a las 22:00, 12 h de descanso, hoy a las 9:00 → a partir de las 10:00', () => {
    const c = ctx({ turno: { inicio: h(9), fin: h(17), descansoMin: 60 }, ultimaSalida: a('2026-12-06', 22) });
    const e = evaluarMarcaje(c, 'IN', a('2026-12-07', 9));
    expect(codigo(e)).toBe('DESCANSO_MINIMO');
    if (!e.permitido) expect(e.motivo).toContain('10:00');
    expect(evaluarMarcaje(c, 'IN', a('2026-12-07', 10)).permitido).toBe(true);
  });

  it('el descanso mínimo solo mira la primera entrada del día (horario partido)', () => {
    const c = ctx({ turno: { inicio: h(9), fin: h(21), descansoMin: 180 }, ultimaSalida: a('2026-12-07', 14), hayFichajesHoy: true, minutosHoy: 300 });
    expect(evaluarMarcaje(c, 'IN', a('2026-12-07', 17)).permitido).toBe(true);
  });

  it('Salida tarde: la salida y el inicio de pausa se permiten siempre', () => {
    const c = ctx({ turno: { inicio: h(10), fin: h(21), descansoMin: 0 }, minutosHoy: 700, minutosSemana: 9999 });
    expect(evaluarMarcaje(c, 'OUT', a('2026-12-07', 21, 25)).permitido).toBe(true);
    expect(evaluarMarcaje(ctx(), 'BREAK_START', a('2026-12-07', 3)).permitido).toBe(true);
  });

  it('Inventario: con excepción del encargado ficha el domingo 3-ene-2027 sin turno y con la tienda cerrada', () => {
    const c = ctx({ fecha: '2027-01-03', apertura: aperturaDelDia({ fecha: '2027-01-03', semanal: partido }), excepcion: { motivo: 'inventario' }, minutosSemana: 2400 });
    expect(evaluarMarcaje(c, 'IN', a('2027-01-03', 8)).permitido).toBe(true);
  });

  it('La excepción no salta el máximo diario', () => {
    const c = ctx({ excepcion: { motivo: 'inventario' }, minutosHoy: 540, hayFichajesHoy: true });
    expect(codigo(evaluarMarcaje(c, 'IN', a('2026-12-07', 19)))).toBe('MAX_DIA');
  });

  it('La excepción tampoco salta el descanso mínimo', () => {
    const c = ctx({ excepcion: { motivo: 'inventario' }, ultimaSalida: a('2026-12-06', 23) });
    expect(codigo(evaluarMarcaje(c, 'IN', a('2026-12-07', 8)))).toBe('DESCANSO_MINIMO');
  });

  it('orden de los motivos: sin turno antes que tienda cerrada, descanso y semana', () => {
    const todo = ctx({ apertura: aperturaDelDia({ fecha: '2026-12-13', semanal: partido }), fecha: '2026-12-13', ultimaSalida: a('2026-12-13', 1), minutosHoy: 999, minutosSemana: 9999 });
    expect(codigo(evaluarMarcaje(todo, 'IN', a('2026-12-13', 9)))).toBe('SIN_TURNO');
    const conTurno = { ...todo, turno: { inicio: h(8), fin: h(20), descansoMin: 0 } };
    expect(codigo(evaluarMarcaje(conTurno, 'IN', a('2026-12-13', 9)))).toBe('TIENDA_CERRADA');
    const abierta = { ...conTurno, apertura: SIN_LIMITE };
    expect(codigo(evaluarMarcaje(abierta, 'IN', a('2026-12-13', 9)))).toBe('DESCANSO_MINIMO');
    const descansado = { ...abierta, ultimaSalida: null };
    expect(codigo(evaluarMarcaje(descansado, 'IN', a('2026-12-13', 9)))).toBe('MAX_DIA');
    const pocoHoy = { ...descansado, minutosHoy: 0 };
    expect(codigo(evaluarMarcaje(pocoHoy, 'IN', a('2026-12-13', 9)))).toBe('SEMANA_CUMPLIDA');
    expect(CODIGOS_RECHAZO).toHaveLength(8);
  });

  it('próximo límite: el que antes se cumpla (aquí, el fin del turno a las 14:00)', () => {
    const c = ctx({ turno: { inicio: h(10), fin: h(14), descansoMin: 0 }, minutosHoy: 120, hayFichajesHoy: true });
    const p = proximoLimite(c, a('2026-12-07', 12));
    expect(p!.at.toISOString()).toBe(a('2026-12-07', 14).toISOString());
  });
});

/** Contexto base de turno: lunes 7-dic-2026, tienda sin horario, límites generales con contrato de 40 h. */
function turnoCtx(over: Partial<ContextoTurno> = {}): ContextoTurno {
  return {
    fecha: '2026-12-07',
    zona: MADRID,
    turno: { inicio: h(10), fin: h(14), descansoMin: 0 },
    apertura: SIN_LIMITE,
    limites: resolverLimites(null, 2400),
    minutosOtrosTurnosSemana: 0,
    finTurnoAnterior: null,
    inicioTurnoSiguiente: null,
    ...over,
  };
}

describe('AUTO-46 · evaluarTurno (3.2)', () => {
  it('Turno fuera de apertura: 9:00–15:00 en una tienda que abre a las 10:00', () => {
    const r = evaluarTurno(turnoCtx({ turno: { inicio: h(9), fin: h(15), descansoMin: 0 }, apertura: aperturaDelDia({ fecha: '2026-12-07', semanal: partido }) }));
    expect(r).toEqual({ ok: false, motivos: ['La tienda abre a las 10:00.'] });
  });

  it('Semana por encima del contrato: 20 h contratadas, 16 h puestas y un turno de 6 h → 22 h de 20 h', () => {
    const r = evaluarTurno(turnoCtx({ turno: { inicio: h(10), fin: h(16), descansoMin: 0 }, limites: resolverLimites(null, 1200), minutosOtrosTurnosSemana: 960 }));
    expect(r).toEqual({ ok: false, motivos: ['La semana pasaría a 22 h de 20 h contratadas.'] });
  });

  it('Poco descanso entre jornadas: sale el martes a las 22:00 y entra el miércoles a las 8:00 → solo 10 h', () => {
    const r = evaluarTurno(
      turnoCtx({ fecha: '2026-12-09', turno: { inicio: h(8), fin: h(14), descansoMin: 0 }, finTurnoAnterior: a('2026-12-08', 22) }),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivos[0]).toContain('Solo descansaría 10 h');
  });

  it('el cuadrante de la hoja de Informática (L–J 8:15–18:00 con 90 min, V 7:30–14:30) suma 40 h y pasa', () => {
    const limites = resolverLimites(null, 2400);
    let acumulado = 0;
    let finAnterior: Date | null = null;
    const semana: [string, number, number, number][] = [
      ['2026-12-07', h(8, 15), h(18), 90],
      ['2026-12-08', h(8, 15), h(18), 90],
      ['2026-12-09', h(8, 15), h(18), 90],
      ['2026-12-10', h(8, 15), h(18), 90],
      ['2026-12-11', h(7, 30), h(14, 30), 0],
    ];
    for (const [fecha, inicio, fin, descansoMin] of semana) {
      const r = evaluarTurno(turnoCtx({ fecha, turno: { inicio, fin, descansoMin }, limites, minutosOtrosTurnosSemana: acumulado, finTurnoAnterior: finAnterior }));
      expect(r.ok).toBe(true);
      if (r.ok) acumulado += r.netoMin;
      finAnterior = a(fecha, fin / 60, fin % 60);
    }
    expect(acumulado).toBe(2400);
    // Una hora más el viernes ya no cabe:
    const extra = evaluarTurno(turnoCtx({ fecha: '2026-12-11', turno: { inicio: h(7, 30), fin: h(15, 30), descansoMin: 0 }, limites, minutosOtrosTurnosSemana: 4 * 495 }));
    expect(extra.ok).toBe(false);
  });

  it('máximo diario del convenio', () => {
    const r = evaluarTurno(turnoCtx({ turno: { inicio: h(8), fin: h(19), descansoMin: 60 }, limites: resolverLimites({ maxMinDia: 480 }, 2400) }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivos[0]).toContain('máximo del convenio es 8 h al día');
  });

  it('cambio de hora de marzo: un turno a las 02:30 del 28-mar-2027 se rechaza', () => {
    const r = evaluarTurno(turnoCtx({ fecha: '2027-03-28', turno: { inicio: h(2, 30), fin: h(8), descansoMin: 0 } }));
    expect(r).toEqual({ ok: false, motivos: ['Las 02:30 no existen ese día (cambio de hora).'] });
  });

  it('cambio de hora de octubre: un turno nocturno de 00:00 a 06:00 el 31-oct-2027 dura 7 h reales', () => {
    expect(duracionNetaTurno({ inicio: 0, fin: h(6), descansoMin: 0 }, '2027-10-31', MADRID)).toBe(7 * 60);
  });

  it('turno inválido: salida antes de la entrada o descanso mayor que el turno', () => {
    expect(evaluarTurno(turnoCtx({ turno: { inicio: h(14), fin: h(10), descansoMin: 0 } })).ok).toBe(false);
    expect(evaluarTurno(turnoCtx({ turno: { inicio: h(10), fin: h(11), descansoMin: 90 } })).ok).toBe(false);
  });

  it('tienda cerrada ese día', () => {
    const r = evaluarTurno(turnoCtx({ fecha: '2026-12-13', apertura: aperturaDelDia({ fecha: '2026-12-13', semanal: partido }) }));
    expect(r).toEqual({ ok: false, motivos: ['La tienda está cerrada ese día.'] });
  });
});
