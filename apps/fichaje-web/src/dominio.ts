/**
 * AUTO-46 · Ayudas puras de la app de fichaje (sin React ni red), para poder probarlas.
 */
import type { Marcaje } from '@yorga/contracts';

export const ETIQUETA_MARCAJE: Record<Marcaje, string> = {
  IN: 'Entrada',
  BREAK_START: 'Pausa',
  BREAK_END: 'Volver de la pausa',
  OUT: 'Salida',
};

/** Texto de confirmación tras fichar: «Entrada fichada a las 10:02». */
export const HECHO_MARCAJE: Record<Marcaje, string> = {
  IN: 'Entrada fichada',
  BREAK_START: 'Pausa empezada',
  BREAK_END: 'Pausa terminada',
  OUT: 'Salida fichada',
};

export const ETIQUETA_ESTADO: Record<string, string> = { FUERA: 'Fuera de jornada', TRABAJANDO: 'Trabajando', EN_PAUSA: 'En pausa' };

/** Orden fijo de los botones (entrada y salida, las principales). */
export const ORDEN_MARCAJES: Marcaje[] = ['IN', 'BREAK_START', 'BREAK_END', 'OUT'];

/** «8 h», «8 h 15», «45 min». */
export function horasTexto(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')}`;
}

/** Minutos desde las 00:00 → «HH:MM» (1440+ = día siguiente). */
export function horaDeMin(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function textoTurno(t: { inicio: number; fin: number; descansoMin: number }): string {
  const base = `${horaDeMin(t.inicio)}–${horaDeMin(t.fin)}`;
  return t.descansoMin > 0 ? `${base} · ${horasTexto(t.descansoMin)} de descanso` : base;
}

/** «HH:MM» de un instante en una zona IANA (la de la tienda o la del fichaje, nunca la del móvil). */
export function horaEnZona(iso: string, zona: string): string {
  return new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: zona || 'Europe/Madrid' });
}

/** «lunes, 7 de diciembre» de una fecha YYYY-MM-DD. */
export function fechaLarga(fecha: string): string {
  return new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** «lun 7» de una fecha YYYY-MM-DD. */
export function fechaCorta(fecha: string): string {
  return new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).replace('.', '');
}

/** ¿Toca avisar? (10 minutos antes del próximo límite, o si ya se ha pasado). */
export function avisoActivo(aviso: { at: string } | null, ahora: Date, minutosAntes = 10): boolean {
  if (!aviso) return false;
  return new Date(aviso.at).getTime() - ahora.getTime() <= minutosAntes * 60000;
}

/** Texto del aviso: «En 8 min tu turno acaba a las 14:00» / «Ya: tu turno acaba a las 14:00». */
export function textoAviso(aviso: { at: string; motivo: string }, ahora: Date): string {
  const min = Math.ceil((new Date(aviso.at).getTime() - ahora.getTime()) / 60000);
  return min > 0 ? `En ${min} min ${aviso.motivo}.` : `Ojo: ${aviso.motivo}.`;
}

/** Secreto de la tablet desde el `#` del enlace de activación. */
export function secretoDeHash(hash: string): string | null {
  const s = hash.replace(/^#/, '').trim();
  return /^[A-Za-z0-9_-]{20,}$/.test(s) ? s : null;
}

/** ¿Es un PIN válido (4–6 cifras)? */
export const esPin = (p: string): boolean => /^\d{4,6}$/.test(p);
