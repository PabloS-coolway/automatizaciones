/**
 * AUTO-46 · PIN de la tablet de tienda — **puro**. 4 a 6 cifras; 5 fallos seguidos bloquean ese número de empleado
 * 15 minutos (en todas las tablets, porque el contador vive en el empleado).
 */
export const PIN_MAX_INTENTOS = 5;
export const PIN_BLOQUEO_MIN = 15;

export function esPinValido(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{4,6}$/.test(pin);
}

/** ¿Está bloqueado ahora? */
export function pinBloqueado(bloqueadoHasta: Date | null, ahora: Date): boolean {
  return bloqueadoHasta != null && bloqueadoHasta > ahora;
}

/** Estado tras un intento: acierto → contador a 0; fallo → suma y, al llegar a 5, bloquea 15 min y reinicia. */
export function trasIntento(intentos: number, acierto: boolean, ahora: Date): { intentos: number; bloqueadoHasta: Date | null } {
  if (acierto) return { intentos: 0, bloqueadoHasta: null };
  const n = intentos + 1;
  if (n >= PIN_MAX_INTENTOS) return { intentos: 0, bloqueadoHasta: new Date(ahora.getTime() + PIN_BLOQUEO_MIN * 60000) };
  return { intentos: n, bloqueadoHasta: null };
}
