/**
 * AUTO-46 · Zona horaria — **puro** (solo `Intl`, sin dependencias ni BD).
 *
 * Por qué existe: el servidor de producción corre en UTC y las tiendas no están todas en la misma zona (Canarias va
 * una hora por detrás de la Península) y además pueden cambiar de zona. Cada cálculo de «hoy», «esta semana», turno o
 * apertura se hace en la zona del trabajador, nunca en la del servidor.
 *
 * Reglas:
 * - Siempre zonas IANA con nombre (Europe/Madrid, Atlantic/Canary…), NUNCA un desfase fijo («UTC+1»): el desfase
 *   cambia dos veces al año y lo calcula `Intl`.
 * - Una fecha local es un texto `YYYY-MM-DD`; una hora local, minutos desde las 00:00 de esa fecha.
 * - Los instantes (Date) son siempre absolutos (UTC); las duraciones se calculan sobre instantes.
 */

export const ZONA_POR_DEFECTO = 'Europe/Madrid';

/** Zonas que se ofrecen en el panel (se acepta cualquier otra IANA válida con nombre de región). */
export const ZONAS_HABITUALES = [
  'Europe/Madrid',
  'Atlantic/Canary',
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Paris',
  'Europe/Rome',
  'America/Mexico_City',
  'America/Santiago',
  'America/Costa_Rica',
  'America/New_York',
] as const;

const MIN_DIA = 1440;
const MS_MIN = 60_000;

const formatos = new Map<string, Intl.DateTimeFormat>();

function formato(tz: string): Intl.DateTimeFormat {
  let f = formatos.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatos.set(tz, f);
  }
  return f;
}

/**
 * ¿Es una zona IANA válida **con nombre de región**? Rechaza desfases fijos («UTC», «Etc/GMT-1», «+01:00»), porque no
 * siguen el cambio de hora de verano e invierno.
 */
export function esZonaValida(tz: string): boolean {
  if (!tz || !/^[A-Za-z]+\/[A-Za-z_+\-/]+$/.test(tz) || tz.startsWith('Etc/')) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Hora de pared (fecha y hora local) del instante `d` en `tz`, expresada como milisegundos «como si fuera UTC». */
function paredMs(d: Date, tz: string): number {
  const p: Record<string, number> = {};
  for (const part of formato(tz).formatToParts(d)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

/** Desfase con UTC (minutos, p. ej. +60 en invierno y +120 en verano en Madrid) que se aplica en `tz` en el instante `d`. */
export function desfaseMin(d: Date, tz: string): number {
  const ms = d.getTime() - (d.getTime() % 1000);
  return Math.round((paredMs(new Date(ms), tz) - ms) / MS_MIN);
}

/** Texto del desfase al estilo ISO: +01:00, +02:00, +00:00, -05:00. */
export function desfaseTexto(min: number): string {
  const signo = min < 0 ? '-' : '+';
  const abs = Math.abs(min);
  return `${signo}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

function ymdDeUtcMs(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function utcMsDeYmd(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Fecha local `YYYY-MM-DD` del instante `d` en `tz`. */
export function claveDiaEn(d: Date, tz: string): string {
  return ymdDeUtcMs(paredMs(d, tz));
}

/** Suma `n` días de calendario a una fecha local. */
export function sumarDias(ymd: string, n: number): string {
  return ymdDeUtcMs(utcMsDeYmd(ymd) + n * MIN_DIA * MS_MIN);
}

/** Día de la semana de una fecha local: 1 = lunes … 7 = domingo. */
export function diaSemana(ymd: string): number {
  const d = new Date(utcMsDeYmd(ymd)).getUTCDay(); // 0 = domingo
  return d === 0 ? 7 : d;
}

/** Lunes de la semana (lunes a domingo) de una fecha local. */
export function lunesDe(ymd: string): string {
  return sumarDias(ymd, 1 - diaSemana(ymd));
}

/**
 * Instante en que, en `tz`, el reloj marca `minutos` desde las 00:00 de `ymd` (`minutos` puede pasar de 1440 para
 * el día siguiente). Devuelve `null` si esa hora local NO EXISTE (el salto de marzo, p. ej. 02:30 del 28-mar-2027 en
 * Madrid). Si existe dos veces (la hora repetida de octubre), devuelve la PRIMERA.
 */
export function instanteDe(ymd: string, minutos: number, tz: string): Date | null {
  const pared = utcMsDeYmd(ymd) + minutos * MS_MIN;
  // Los desfases posibles alrededor de esa hora: el de 14 h antes y el de 14 h después cubren cualquier transición.
  const candidatos = new Set([desfaseMin(new Date(pared - 14 * 60 * MS_MIN), tz), desfaseMin(new Date(pared + 14 * 60 * MS_MIN), tz)]);
  const validos: number[] = [];
  for (const off of candidatos) {
    const t = pared - off * MS_MIN;
    if (paredMs(new Date(t), tz) === pared) validos.push(t);
  }
  if (validos.length === 0) return null;
  return new Date(Math.min(...validos));
}

/** Rango [00:00, 24:00) del día local `ymd` en `tz`, como instantes absolutos (un día de cambio de hora dura 23 o 25 h). */
export function rangoDiaEn(ymd: string, tz: string): { desde: Date; hasta: Date } {
  return { desde: inicioDia(ymd, tz), hasta: inicioDia(sumarDias(ymd, 1), tz) };
}

/** Rango de la semana (lunes 00:00 a lunes siguiente 00:00) que contiene `ymd`, en `tz`. */
export function rangoSemanaEn(ymd: string, tz: string): { desde: Date; hasta: Date; lunes: string } {
  const lunes = lunesDe(ymd);
  return { desde: inicioDia(lunes, tz), hasta: inicioDia(sumarDias(lunes, 7), tz), lunes };
}

function inicioDia(ymd: string, tz: string): Date {
  // La medianoche existe en las zonas que usamos; por robustez, si no existiera, el primer minuto que sí exista.
  for (let m = 0; m <= 120; m++) {
    const t = instanteDe(ymd, m, tz);
    if (t) return t;
  }
  throw new Error(`No se puede calcular el inicio del día ${ymd} en ${tz}`);
}

/**
 * Minutos de reloj de pared del instante `d` contados desde las 00:00 locales de `ymd` en `tz` (1440+ si cae al día
 * siguiente, negativo si cae antes). Es la medida para comparar con turnos y horarios, que se definen en hora local.
 */
export function minutosLocalesEn(d: Date, ymd: string, tz: string): number {
  return Math.floor((paredMs(d, tz) - utcMsDeYmd(ymd)) / MS_MIN);
}

/** «HH:MM» de unos minutos desde las 00:00 (los de 1440+ se muestran como hora del día siguiente). */
export function horaTexto(minutos: number): string {
  const m = ((minutos % MIN_DIA) + MIN_DIA) % MIN_DIA;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** «HH:MM» local del instante `d` en `tz`. */
export function horaLocalTexto(d: Date, tz: string): string {
  return horaTexto(minutosLocalesEn(d, claveDiaEn(d, tz), tz));
}

/** Fecha local `YYYY-MM-DD` de un `Date` guardado como DATE en BD (Prisma lo da a las 00:00 UTC). */
export function ymdDeFechaBd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** `Date` (00:00 UTC) para guardar una fecha local `YYYY-MM-DD` en una columna DATE. */
export function fechaBdDeYmd(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

/** ¿Es un texto `YYYY-MM-DD` de una fecha real? */
export function esYmd(x: string | undefined | null): x is string {
  if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  return ymdDeUtcMs(utcMsDeYmd(x)) === x;
}
