import { MasterReference } from '../model/reference';
import { Gender, Size } from '../model/types';
import { genderFromRef } from './gender';

const key = (style: string, color: string, size: Size, gender: Gender) =>
  `${style.toUpperCase()}|${color.toUpperCase()}|${size}|${gender}`;

/** La talla POR LA QUE SE BUSCA es la del PDF (talla SAP). En calzado coincide con la impresa. */
export const tallaDeBusqueda = (row: MasterReference): string => row.tallaSap || row.size;

/**
 * Cuántos códigos trae una fila (EAN13 + UPC). Sirve para desempatar cuando dos refs comparten clave:
 * gana la que más códigos tenga. A igualdad (misma cobertura), se conserva la primera — determinista.
 */
const codigos = (row: MasterReference): number => (row.ean13 ? 1 : 0) + (row.upc ? 1 : 0);

/**
 * Índice del maestro. Es la AUTORIDAD de códigos: solo se busca y se lee, nunca se inventa.
 * El género de cada fila se deduce del prefijo de su `ref` (76→W / 86→M).
 *
 * ⚠️ REQ-003 · Se indexa por la **talla SAP**, que es la que viene en el PDF del pedido. Indexar por
 * la talla impresa haría que la ropa no se encontrase nunca: el PDF dice `31` y el maestro guarda `S`.
 */
/**
 * AUTO-44 · "Huella" de una referencia: dígitos 1-2 + 4-7. El tercer dígito no cuenta porque en SAP es
 * 0 y en el maestro es el color (RN-01): `76033980200S36` (SAP) y `7643398` (maestro) dan `763398`.
 * Solo sirve para ELEGIR entre filas que ya existen en el maestro; nunca para reconstruir una ref.
 */
export const huellaRef = (ref: string): string => ref.slice(0, 2) + ref.slice(3, 7);

/** Criterio de siempre: la fila con más códigos y, a igualdad, la primera que entró (BUG-005). */
const masCompleta = (rows: MasterReference[]): MasterReference =>
  rows.reduce((mejor, row) => (codigos(row) > codigos(mejor) ? row : mejor));

export class MasterIndex {
  /** Todas las candidatas por clave, en orden de entrada (AUTO-44: antes se guardaba solo una). */
  private readonly byKey = new Map<string, MasterReference[]>();

  constructor(rows: MasterReference[]) {
    for (const row of rows) {
      const gender = genderFromRef(row.ref);
      const k = key(row.style, row.color, tallaDeBusqueda(row), gender);
      // Una misma clave puede llegar en varias refs: un producto re-referenciado en SAP conserva su
      // código en la ref vieja y en la nueva (misma identidad style+color+talla). Se guardan TODAS y se
      // elige al buscar (ver `find`).
      const lista = this.byKey.get(k);
      if (lista) lista.push(row);
      else this.byKey.set(k, [row]);
    }
  }

  /**
   * Busca la fila por (style, color, size, género).
   * Si hay varias referencias candidatas y se pasa la ref SAP de la línea del pedido, gana la que
   * coincide con ella por huella (AUTO-44: GOAL NAV/ROS mezclaban la ref vieja y la nueva según la
   * talla). Si no se pasa o ninguna coincide (BARESI FUX: la 42 vive en otra ref), el criterio de
   * siempre: la más completa y, a igualdad, la primera.
   */
  find(style: string, color: string, size: Size, gender: Gender, refSap?: string): MasterReference | undefined {
    const candidatas = this.byKey.get(key(style, color, size, gender));
    if (!candidatas?.length) return undefined;
    if (candidatas.length === 1) return candidatas[0];
    if (refSap) {
      const huella = huellaRef(refSap);
      const coinciden = candidatas.filter((row) => huellaRef(row.ref) === huella);
      if (coinciden.length) return masCompleta(coinciden);
    }
    return masCompleta(candidatas);
  }

  /**
   * RN-05 · UPC con respaldo entre géneros: si la fila no tiene UPC (típico en tallas
   * solapadas 40-42 de la ref chica), se toma el de la ref del otro género (comparten UPC).
   * AUTO-44 · El UPC propio sale de la MISMA fila que elige `find` con la ref del pedido: nunca se
   * completa con el de otra referencia del mismo género. En el otro género la ref del pedido no
   * coincide nunca (76 frente a 86), así que allí se aplica el criterio de siempre.
   */
  resolveUpc(style: string, color: string, size: Size, gender: Gender, refSap?: string): string | undefined {
    const own = this.find(style, color, size, gender, refSap)?.upc;
    if (own) return own;
    const other: Gender = gender === 'W' ? 'M' : 'W';
    return this.find(style, color, size, other)?.upc;
  }

  /** Número de claves distintas (modelo|color|talla|género), no de filas. */
  get size(): number {
    return this.byKey.size;
  }
}
