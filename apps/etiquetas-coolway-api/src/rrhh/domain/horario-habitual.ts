/**
 * AUTO-49 · Horario habitual — **puro**. Cubre los días sin turno del cuadrante con un horario semanal fijo de la
 * persona (o, si no tiene, de su departamento): pensado para las oficinas, que tienen siempre el mismo horario y entran
 * dentro de una franja flexible.
 *
 * Precedencia de un día: turno del cuadrante > horario habitual de la persona > el de su departamento. Si la persona
 * tiene horario propio, se usa SOLO el suyo (los días que no tenga son libres). Festivos y ausencias aprobadas anulan
 * el horario habitual, nunca un turno del cuadrante (el encargado sabe lo que pone).
 */
import { horasTexto, type Turno } from './limites-jornada';
import { diaSemana, horaTexto } from './zona-horaria';

/** Un día del horario habitual. Minutos desde las 00:00 locales. `entradaHasta === entradaDesde` = hora fija. */
export interface DiaHabitual {
  /** 1 = lunes … 7 = domingo. */
  diaSemana: number;
  entradaDesde: number;
  entradaHasta: number;
  /** Horas netas del día (sin el descanso), en minutos. */
  netoMin: number;
  descansoMin: number;
}

export type OrigenTurno = 'CUADRANTE' | 'HABITUAL';

const DIAS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Errores del horario habitual de una semana, con el día y el motivo. `maxMinDia`: máximo diario del convenio. */
export function erroresHorarioHabitual(dias: DiaHabitual[], maxMinDia: number): string[] {
  const errores: string[] = [];
  const vistos = new Set<number>();
  for (const d of dias) {
    if (!Number.isInteger(d.diaSemana) || d.diaSemana < 1 || d.diaSemana > 7) {
      errores.push(`Día de la semana no válido (${d.diaSemana}).`);
      continue;
    }
    const dia = DIAS[d.diaSemana];
    if (vistos.has(d.diaSemana)) errores.push(`${dia} está repetido.`);
    vistos.add(d.diaSemana);
    const enteros = [d.entradaDesde, d.entradaHasta, d.netoMin, d.descansoMin].every((x) => Number.isInteger(x));
    if (!enteros || d.entradaDesde < 0 || d.entradaDesde >= 1440 || d.entradaHasta >= 1440) {
      errores.push(`${dia}: la hora de entrada no es válida.`);
      continue;
    }
    if (d.entradaHasta < d.entradaDesde) errores.push(`${dia}: la entrada «hasta» no puede ser anterior a la entrada «desde».`);
    if (d.netoMin <= 0) errores.push(`${dia}: las horas del día tienen que ser más de 0.`);
    else if (d.netoMin > maxMinDia) errores.push(`${dia}: ${horasTexto(d.netoMin)} superan el máximo de ${horasTexto(maxMinDia)} al día.`);
    if (d.descansoMin < 0) errores.push(`${dia}: el descanso no es válido.`);
    if (d.entradaHasta + d.netoMin + d.descansoMin - d.entradaDesde > 1440) errores.push(`${dia}: la jornada no puede pasar de 24 horas.`);
  }
  return errores;
}

/** El día del horario habitual como `Turno` del control de jornada (franja solo si «hasta» es posterior a «desde»). */
export function turnoDeHabitual(d: DiaHabitual): Turno {
  const t: Turno = { inicio: d.entradaDesde, fin: d.entradaHasta + d.netoMin + d.descansoMin, descansoMin: d.descansoMin };
  if (d.entradaHasta > d.entradaDesde) t.entradaHasta = d.entradaHasta;
  return t;
}

/** Texto del turno para la app: «08:30–18:00» o, con franja, «Entrada de 08:00 a 09:30 · 8 h». */
export function textoTurno(t: Turno): string {
  if (t.entradaHasta == null) return `${horaTexto(t.inicio)}–${horaTexto(t.fin)}`;
  return `Entrada de ${horaTexto(t.inicio)} a ${horaTexto(t.entradaHasta)} · ${horasTexto(t.fin - t.entradaHasta - t.descansoMin)}`;
}

export interface TurnoDelDia extends Turno {
  fecha: string;
  origen: OrigenTurno;
}

/**
 * Turnos efectivos de unas fechas: los del cuadrante y, en los días sin turno, el horario habitual (de la persona o,
 * si no tiene ninguno, del departamento), salvo festivos y ausencias aprobadas. Ordenados por fecha.
 */
export function completarConHabitual(args: {
  fechas: string[];
  cuadrante: (Turno & { fecha: string })[];
  persona: DiaHabitual[] | null;
  departamento: DiaHabitual[] | null;
  festivos: Set<string>;
  ausencias: Set<string>;
}): TurnoDelDia[] {
  const habitual = args.persona && args.persona.length ? args.persona : args.departamento ?? [];
  const porDia = new Map(habitual.map((d) => [d.diaSemana, d]));
  const delCuadrante = new Map(args.cuadrante.map((t) => [t.fecha, t]));
  const out: TurnoDelDia[] = [];
  for (const fecha of [...args.fechas].sort()) {
    const c = delCuadrante.get(fecha);
    if (c) {
      out.push({ ...c, origen: 'CUADRANTE' });
      continue;
    }
    if (args.festivos.has(fecha) || args.ausencias.has(fecha)) continue;
    const d = porDia.get(diaSemana(fecha));
    if (d) out.push({ fecha, ...turnoDeHabitual(d), origen: 'HABITUAL' });
  }
  return out;
}
