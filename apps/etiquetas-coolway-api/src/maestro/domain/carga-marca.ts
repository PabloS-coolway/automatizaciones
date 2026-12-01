import { buildSku, isValidEan13, isValidUpc, MasterReference } from './codes';

/**
 * REQ-013 / AUTO-45 · Fila del Excel de códigos de una marca (Ulanka, Musse&Cloud…): modelo, color,
 * referencia, talla, EAN y, si la marca lo tiene, UPC. `fila` es la fila real del Excel, para poder decirle
 * a Silvia dónde está lo que no ha entrado.
 */
export interface FilaCodigosMarca {
  fila: number;
  style: string;
  color: string;
  ref: string;
  size: string;
  ean?: string;
  upc?: string;
}

export type MotivoNoCargada =
  | 'sin_referencia' // la columna de referencia viene vacía (p. ej. MCDANZARIN en el Excel de Musse&Cloud)
  | 'incompleta' // falta el modelo, el color o la talla
  | 'sin_codigo_valido' // ni EAN ni UPC con formato válido
  | 'ean_invalido' // el EAN no tiene 13 dígitos: no se carga ESE código (la fila sí, si trae UPC)
  | 'upc_invalido' // el UPC no tiene 12 dígitos
  | 'ean_repetido' // el mismo EAN en otro producto (otro modelo o color) del mismo Excel
  | 'upc_repetido'
  | 'talla_repetida' // la misma referencia y talla dos veces con códigos distintos
  | 'otra_marca'; // la referencia ya está en el maestro con otra marca

/** Algo del Excel que NO se ha cargado (la fila entera o uno de sus códigos), con su motivo. */
export interface NoCargada {
  fila?: number;
  style: string;
  color: string;
  ref: string;
  size: string;
  motivo: MotivoNoCargada;
  detalle?: string;
}

export interface ValidacionCargaMarca {
  /** Filas que se pueden guardar, cada una solo con los códigos que han pasado la validación. */
  validas: MasterReference[];
  noCargadas: NoCargada[];
}

const producto = (f: { style: string; color: string }) => `${f.style.toUpperCase()}|${f.color.toUpperCase()}`;
const refTalla = (f: { ref: string; size: string }) => `${f.ref}|${f.size}`;
const ident = (f: FilaCodigosMarca) => ({ fila: f.fila, style: f.style, color: f.color, ref: f.ref, size: f.size });

/**
 * Decide qué entra al maestro de un Excel de códigos de marca. Regla de oro: los códigos NUNCA se inventan
 * ni se eligen por Silvia — lo que no está claro no se carga y se reporta, para que lo corrija en su Excel.
 *
 * - Un código que FALTA no es un error (sin EAN = solo se vende en USA; sin UPC = no se vende en USA): la
 *   fila entra con el que tenga y al generar el otro saldrá como faltante.
 * - Un código REPETIDO en dos productos distintos (VEGA BLU y VEGA TUR en la 42) no se carga en NINGUNO:
 *   no sabemos cuál es el bueno. El mismo modelo+color con dos referencias (re-referenciado en SAP) sí puede
 *   compartir código: es legítimo, igual que en la carga del maestro de Coolway.
 */
export function validarCargaMarca(filas: FilaCodigosMarca[]): ValidacionCargaMarca {
  const noCargadas: NoCargada[] = [];

  // 1) Filas utilizables y formato de cada código.
  type Candidata = FilaCodigosMarca;
  const candidatas: Candidata[] = [];
  for (const f of filas) {
    if (!f.ref) {
      noCargadas.push({ ...ident(f), motivo: 'sin_referencia' });
      continue;
    }
    if (!f.style || !f.color || !f.size) {
      noCargadas.push({ ...ident(f), motivo: 'incompleta' });
      continue;
    }
    const c: Candidata = { ...f };
    if (c.ean && !isValidEan13(c.ean)) {
      noCargadas.push({ ...ident(f), motivo: 'ean_invalido', detalle: c.ean });
      c.ean = undefined;
    }
    if (c.upc && !isValidUpc(c.upc)) {
      noCargadas.push({ ...ident(f), motivo: 'upc_invalido', detalle: c.upc });
      c.upc = undefined;
    }
    candidatas.push(c);
  }

  // 2) Misma referencia y talla repetida: si es idéntica se queda una; si los códigos difieren, ninguna.
  const porRefTalla = new Map<string, Candidata[]>();
  for (const c of candidatas) porRefTalla.set(refTalla(c), [...(porRefTalla.get(refTalla(c)) ?? []), c]);
  const unicas: Candidata[] = [];
  for (const grupo of porRefTalla.values()) {
    const distintas = new Set(grupo.map((c) => `${c.ean ?? ''}|${c.upc ?? ''}|${producto(c)}`));
    if (distintas.size === 1) unicas.push(grupo[grupo.length - 1]);
    else
      for (const c of grupo)
        noCargadas.push({
          ...ident(c),
          motivo: 'talla_repetida',
          detalle: `Filas ${grupo.map((g) => g.fila).join(', ')} (${[...new Set(grupo.map((g) => `${g.style} ${g.color}`))].join(', ')})`,
        });
  }

  // 3) Código repetido en productos distintos: se quita ESE código de todas las filas implicadas.
  quitarRepetidos(unicas, 'ean', 'ean_repetido', noCargadas);
  quitarRepetidos(unicas, 'upc', 'upc_repetido', noCargadas);

  // 4) Lo que se queda sin ningún código no entra.
  const validas: MasterReference[] = [];
  for (const c of unicas) {
    if (!c.ean && !c.upc) {
      // Si ya se reportó por qué perdió sus códigos, no se repite; si nunca trajo ninguno, se dice.
      if (!noCargadas.some((n) => n.ref === c.ref && n.size === c.size)) noCargadas.push({ ...ident(c), motivo: 'sin_codigo_valido' });
      continue;
    }
    validas.push({
      style: c.style,
      color: c.color,
      ref: c.ref,
      size: c.size,
      sku: buildSku(c.ref, c.size),
      ...(c.ean ? { ean13: c.ean } : {}),
      ...(c.upc ? { upc: c.upc } : {}),
    });
  }

  return { validas, noCargadas };
}

function quitarRepetidos(
  filas: FilaCodigosMarca[],
  campo: 'ean' | 'upc',
  motivo: 'ean_repetido' | 'upc_repetido',
  noCargadas: NoCargada[],
): void {
  const porCodigo = new Map<string, FilaCodigosMarca[]>();
  for (const f of filas) {
    const v = f[campo];
    if (v) porCodigo.set(v, [...(porCodigo.get(v) ?? []), f]);
  }
  for (const [codigo, grupo] of porCodigo) {
    if (new Set(grupo.map(producto)).size < 2) continue; // mismo producto (re-referenciado): legítimo
    for (const f of grupo) {
      const otros = grupo.filter((g) => g !== f).map((g) => `${g.style} ${g.color} ${g.ref}`);
      noCargadas.push({ ...ident(f), motivo, detalle: `${codigo} también en ${[...new Set(otros)].join(', ')}` });
      f[campo] = undefined;
    }
  }
}
