import { ZONA_POR_DEFECTO } from '../domain/zona-horaria';

/**
 * AUTO-46 · Puerto: zona horaria IANA de un trabajador en un instante (la de su tienda vigente en esa fecha según el
 * historial de zonas; sin tienda, Europe/Madrid).
 */
export const ZONA_RESOLVER = Symbol('ZONA_RESOLVER');

export interface ZonaResolver {
  zonaDe(employeeId: number, en: Date): Promise<string>;
  zonasDe(employeeIds: number[], en: Date): Promise<Map<number, string>>;
  /** Zona vigente de una tienda en el instante `en` (para la tablet y el cuadrante). */
  zonaDeCentro(centerId: number, en: Date): Promise<string>;
}

/** Resolver fijo (Europe/Madrid): el de los tests y el comportamiento si no se inyecta otro. */
export const ZONA_FIJA: ZonaResolver = {
  zonaDe: async () => ZONA_POR_DEFECTO,
  zonasDe: async (ids) => new Map(ids.map((id) => [id, ZONA_POR_DEFECTO])),
  zonaDeCentro: async () => ZONA_POR_DEFECTO,
};

/**
 * Elige la zona vigente de una tienda en el instante `en` a partir de su historial (`desde` = fecha local de efecto,
 * interpretada en la propia zona de esa fila). Puro, para poder probarlo sin BD.
 */
export function zonaVigente(historial: { timeZone: string; desde: string }[], en: Date, claveDiaEn: (d: Date, tz: string) => string): string {
  const ordenado = [...historial].sort((a, b) => b.desde.localeCompare(a.desde));
  for (const h of ordenado) if (claveDiaEn(en, h.timeZone) >= h.desde) return h.timeZone;
  return ordenado.length ? ordenado[ordenado.length - 1].timeZone : ZONA_POR_DEFECTO;
}
