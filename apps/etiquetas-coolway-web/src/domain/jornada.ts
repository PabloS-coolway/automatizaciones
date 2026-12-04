/**
 * AUTO-46 · Ayudas puras del panel de jornada: horas ↔ minutos, semanas, turnos y zonas horarias.
 * Las horas de los turnos y los horarios son minutos desde las 00:00 locales (como en la API).
 */

export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
export const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;

/** Zonas que se ofrecen al elegir la de una tienda (siempre con nombre, nunca «UTC+1»). */
export const ZONAS_HABITUALES: { zona: string; nombre: string }[] = [
  { zona: 'Europe/Madrid', nombre: 'Península y Baleares (Europe/Madrid)' },
  { zona: 'Atlantic/Canary', nombre: 'Canarias (Atlantic/Canary)' },
  { zona: 'Europe/Lisbon', nombre: 'Portugal (Europe/Lisbon)' },
  { zona: 'Europe/London', nombre: 'Reino Unido (Europe/London)' },
  { zona: 'Europe/Paris', nombre: 'Francia (Europe/Paris)' },
  { zona: 'Europe/Rome', nombre: 'Italia (Europe/Rome)' },
  { zona: 'America/Mexico_City', nombre: 'México (America/Mexico_City)' },
  { zona: 'America/Santiago', nombre: 'Chile (America/Santiago)' },
  { zona: 'America/Costa_Rica', nombre: 'Costa Rica (America/Costa_Rica)' },
  { zona: 'America/New_York', nombre: 'EE. UU. este (America/New_York)' },
];

/** «HH:MM» → minutos (o `null` si no es una hora válida). */
export function minDeHora(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

/** Minutos → «HH:MM» (los de 1440+ se muestran como hora del día siguiente). */
export function horaDeMin(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** «8 h», «8 h 15», «45 min». */
export function horasTexto(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')}`;
}

/** Entrada y salida de un turno desde dos «HH:MM»: si la salida es anterior, cruza la medianoche (+1440). */
export function turnoDeHoras(entrada: string, salida: string, descansoMin: number): { inicio: number; fin: number; descansoMin: number } | null {
  const ini = minDeHora(entrada);
  const fin = minDeHora(salida);
  if (ini == null || fin == null || !Number.isFinite(descansoMin) || descansoMin < 0) return null;
  return { inicio: ini, fin: fin <= ini ? fin + 1440 : fin, descansoMin: Math.round(descansoMin) };
}

/** Minutos netos de un turno (sin descanso), en reloj de pared. */
export function netoTurno(t: { inicio: number; fin: number; descansoMin: number; entradaHasta?: number }): number {
  // AUTO-49 · Con franja flexible, las horas se miden desde el final de la franja (son las netas del día).
  return t.fin - (t.entradaHasta ?? t.inicio) - t.descansoMin;
}

/** Texto corto de un turno: «8:15–18:00 (1 h 30 desc.)». */
export function textoTurno(t: { inicio: number; fin: number; descansoMin: number; entradaHasta?: number }): string {
  // AUTO-49 · Franja flexible: «entra 8:00–9:30 · 8 h (1 h desc.)».
  if (t.entradaHasta != null) {
    const base = `entra ${horaDeMin(t.inicio)}–${horaDeMin(t.entradaHasta)} · ${horasTexto(netoTurno(t))}`;
    return t.descansoMin > 0 ? `${base} (${horasTexto(t.descansoMin)} desc.)` : base;
  }
  const base = `${horaDeMin(t.inicio)}–${horaDeMin(t.fin)}`;
  return t.descansoMin > 0 ? `${base} (${horasTexto(t.descansoMin)} desc.)` : base;
}

const utc = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function sumarDias(fecha: string, n: number): string {
  return ymd(utc(fecha) + n * 86400000);
}

/** Lunes de la semana (lunes a domingo) de una fecha. */
export function lunesDe(fecha: string): string {
  const d = new Date(utc(fecha)).getUTCDay();
  return sumarDias(fecha, d === 0 ? -6 : 1 - d);
}

/** Los 7 días de la semana que empieza en `lunes`. */
export function diasDeSemana(lunes: string): string[] {
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
}

/** Fecha de hoy (YYYY-MM-DD) en una zona IANA. */
export function hoyEn(zona = 'Europe/Madrid', ahora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

/** «7 dic» a partir de YYYY-MM-DD. */
export function fechaCorta(fecha: string): string {
  return new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '');
}

/** Nombre corto de la zona para enseñar junto a una hora. */
export function etiquetaZona(zona: string): string {
  if (zona === 'Europe/Madrid') return 'hora peninsular';
  if (zona === 'Atlantic/Canary') return 'hora canaria';
  return zona;
}

/**
 * Hora «HH:MM» de un fichaje en la zona CON LA QUE SE REGISTRÓ (no en la del navegador): un fichaje de una tienda de
 * Canarias se ve a las 10:00 aunque lo mire RRHH desde Valencia.
 */
export function horaFichaje(f: { at: string; timeZone?: string | null }): string {
  return new Date(f.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: f.timeZone || 'Europe/Madrid' });
}

/**
 * ISO del instante en que, en `zona`, el reloj marca `hhmm` del día `fecha`. Sirve para corregir un fichaje tecleando
 * la hora LOCAL del trabajador (de su tienda), aunque quien corrige esté en otra zona. Si la hora no existe (salto
 * de marzo) devuelve `null`.
 */
export function isoDeHoraLocal(fecha: string, hhmm: string, zona: string): string | null {
  const min = minDeHora(hhmm);
  if (min == null) return null;
  const pared = utc(fecha) + min * 60000;
  const paredDe = (t: number) => {
    const p: Record<string, number> = {};
    for (const x of new Intl.DateTimeFormat('en-US', { timeZone: zona, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t))) {
      if (x.type !== 'literal') p[x.type] = Number(x.value);
    }
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  };
  const desfase = (t: number) => paredDe(t) - t;
  for (const off of new Set([desfase(pared - 14 * 3600000), desfase(pared + 14 * 3600000)])) {
    const t = pared - off;
    if (paredDe(t) === pared) return new Date(t).toISOString();
  }
  return null;
}
