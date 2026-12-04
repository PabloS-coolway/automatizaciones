/**
 * AUTO-50 · Reglas **puras** del import del listado de personal de nóminas: jornada semanal desde el porcentaje, casado
 * de la matrícula con el código de sucursal del centro y qué condiciones cambian (para el historial).
 */

/** Jornada completa por defecto (40 h) cuando el convenio no fija su máximo semanal. */
export const JORNADA_COMPLETA_MIN = 40 * 60;

/** Minutos semanales de un porcentaje de jornada: 75 % de 40 h → 1800. `null` si no hay porcentaje válido. */
export function minutosSemanaDesdePct(pct: number | null | undefined, completaMin: number | null | undefined): number | null {
  if (pct == null || !Number.isFinite(pct) || pct <= 0) return null;
  const completa = completaMin != null && completaMin > 0 ? completaMin : JORNADA_COMPLETA_MIN;
  return Math.round((Math.min(pct, 100) / 100) * completa);
}

/**
 * Número de sucursal de un código de centro o de una matrícula: «SUC.01», «SUC 1», «suc.1», «01» y «1» → «1»; «0» → «0».
 * `null` si no hay ningún número. Sirve para casar la matrícula del listado con `Center.code`.
 */
export function numeroSucursal(codigo: string | number | null | undefined): string | null {
  if (codigo == null) return null;
  const m = String(codigo).match(/(\d+)/);
  if (!m) return null;
  return String(Number(m[1]));
}

/** Campos cuyo cambio queda en el historial de condiciones. */
export const CAMPOS_CONDICION = ['CATEGORIA', 'JORNADA_PCT', 'CONVENIO', 'CENTRO', 'SITUACION', 'CONTRATO'] as const;
export type CampoCondicion = (typeof CAMPOS_CONDICION)[number];

/** Valores legibles de las condiciones de una ficha (nombre de la categoría, del convenio…); `null` = sin valor. */
export type Condiciones = Partial<Record<CampoCondicion, string | null>>;

export interface CambioCondicion {
  campo: CampoCondicion;
  valorAnterior: string | null;
  valorNuevo: string | null;
}

/** Texto normalizado para comparar (sin espacios de más). Vacío = sin valor. */
function norma(v: string | null | undefined): string | null {
  const t = (v ?? '').replace(/\s+/g, ' ').trim();
  return t ? t : null;
}

/**
 * Qué condiciones cambian de `antes` a `despues`. Solo se comparan los campos PRESENTES en `despues` (un campo que el
 * import no trae no se toca ni se registra). Un import repetido con los mismos datos no da cambios.
 */
export function cambiosCondiciones(antes: Condiciones, despues: Condiciones): CambioCondicion[] {
  const cambios: CambioCondicion[] = [];
  for (const campo of CAMPOS_CONDICION) {
    if (!(campo in despues)) continue;
    const a = norma(antes[campo]);
    const d = norma(despues[campo]);
    if (a !== d) cambios.push({ campo, valorAnterior: a, valorNuevo: d });
  }
  return cambios;
}

/** «88.83» / «100» / «50,76» como texto estable para el historial (sin ceros de más). */
export function pctTexto(pct: number | null | undefined): string | null {
  if (pct == null || !Number.isFinite(pct)) return null;
  return String(Math.round(pct * 100) / 100);
}
