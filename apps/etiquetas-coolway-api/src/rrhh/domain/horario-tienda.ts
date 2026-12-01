/**
 * AUTO-46 · Horario de apertura de una tienda — **puro**.
 *
 * Una tienda tiene un horario semanal (hasta dos tramos por día, en minutos desde las 00:00 locales), excepciones por
 * fecha (Black Friday, cierre puntual…) y festivos. La apertura EFECTIVA de un día se decide así:
 *   excepción de esa fecha  >  festivo (cerrada)  >  horario semanal del día de la semana.
 * Una tienda SIN ningún horario semanal no limita (`limitada: false`): así nada cambia hasta que RRHH lo rellena.
 */
import { diaSemana, horaTexto } from './zona-horaria';

export interface Tramo {
  abre: number;
  cierra: number;
}

export interface FilaHorarioSemanal extends Tramo {
  /** 1 = lunes … 7 = domingo. */
  diaSemana: number;
}

export interface ExcepcionApertura {
  cerrado: boolean;
  tramos: Tramo[];
}

export type Apertura =
  | { limitada: false }
  | { limitada: true; tramos: Tramo[]; origen: 'SEMANAL' | 'FESTIVO' | 'EXCEPCION'; festivo?: string };

export const MAX_TRAMOS_DIA = 2;

/** Apertura efectiva de la tienda en la fecha local `fecha`. */
export function aperturaDelDia(args: { fecha: string; semanal: FilaHorarioSemanal[]; excepcion?: ExcepcionApertura | null; festivo?: string | null }): Apertura {
  const { fecha, semanal, excepcion, festivo } = args;
  if (excepcion) {
    return { limitada: true, tramos: excepcion.cerrado ? [] : ordenar(excepcion.tramos), origen: 'EXCEPCION' };
  }
  if (semanal.length === 0) return { limitada: false };
  if (festivo) return { limitada: true, tramos: [], origen: 'FESTIVO', festivo };
  const dia = diaSemana(fecha);
  return { limitada: true, tramos: ordenar(semanal.filter((f) => f.diaSemana === dia).map(({ abre, cierra }) => ({ abre, cierra }))), origen: 'SEMANAL' };
}

function ordenar(tramos: Tramo[]): Tramo[] {
  return [...tramos].sort((a, b) => a.abre - b.abre);
}

/** ¿Está abierta la tienda en el minuto local `minuto`, admitiendo entrar `margen` minutos antes de abrir? */
export function abiertaEn(ap: Apertura, minuto: number, margen = 0): boolean {
  if (!ap.limitada) return true;
  return ap.tramos.some((t) => minuto >= t.abre - margen && minuto < t.cierra);
}

/** Siguiente apertura (minuto local de `abre`) después de `minuto`, o `null` si ya no abre más ese día. */
export function siguienteApertura(ap: Apertura, minuto: number, margen = 0): number | null {
  if (!ap.limitada) return null;
  const t = ap.tramos.find((x) => x.abre - margen > minuto);
  return t ? t.abre : null;
}

/** Primer `abre` y último `cierra` del día (lo que un turno no puede rebasar), o `null` si cierra todo el día. */
export function envolvente(ap: Apertura): Tramo | null {
  if (!ap.limitada) return null;
  if (ap.tramos.length === 0) return null;
  return { abre: Math.min(...ap.tramos.map((t) => t.abre)), cierra: Math.max(...ap.tramos.map((t) => t.cierra)) };
}

/** Texto del horario de un día: «10:00–14:00 y 17:00–21:00», «cerrada». */
export function textoApertura(ap: Apertura): string {
  if (!ap.limitada) return 'sin horario';
  if (ap.tramos.length === 0) return ap.origen === 'FESTIVO' && ap.festivo ? `cerrada (${ap.festivo})` : 'cerrada';
  return ap.tramos.map((t) => `${horaTexto(t.abre)}–${horaTexto(t.cierra)}`).join(' y ');
}

/**
 * Errores de un horario semanal (vacío = válido): hasta dos tramos por día, abre < cierra, dentro del día y sin
 * solaparse.
 */
export function erroresHorarioSemanal(filas: FilaHorarioSemanal[]): string[] {
  const errores: string[] = [];
  const nombres = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  for (let d = 1; d <= 7; d++) {
    const delDia = ordenar(filas.filter((f) => f.diaSemana === d));
    if (delDia.length > MAX_TRAMOS_DIA) errores.push(`El ${nombres[d]} tiene más de ${MAX_TRAMOS_DIA} tramos.`);
    delDia.forEach((t, i) => {
      if (!Number.isInteger(t.abre) || !Number.isInteger(t.cierra) || t.abre < 0 || t.cierra > 1440 || t.abre >= t.cierra) {
        errores.push(`El ${nombres[d]}: el tramo ${horaTexto(t.abre)}–${horaTexto(t.cierra)} no es válido.`);
      }
      if (i > 0 && t.abre < delDia[i - 1].cierra) errores.push(`El ${nombres[d]}: los tramos se solapan.`);
    });
  }
  for (const f of filas) if (f.diaSemana < 1 || f.diaSemana > 7) errores.push(`Día de la semana no válido: ${f.diaSemana}.`);
  return errores;
}
