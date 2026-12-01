import { Marca } from '@yorga/contracts';
import { FilaConMarca } from './ports';

const clave = (ref: string, size: string) => `${ref} ${size}`;

/**
 * AUTO-45 · Separa las filas que una carga de la marca `marca` puede tocar de las que NO: las que ya
 * existen en el maestro con OTRA marca. Una referencia SAP es única en el grupo, así que si llega con otra
 * marca es un error de datos: no se le cambia la marca en silencio (ni sus códigos), se reporta.
 */
export function separarOtraMarca<T extends { ref: string; size: string }>(
  filas: T[],
  enBd: FilaConMarca[],
  marca: Marca,
): { propias: T[]; deOtraMarca: (T & { marcaActual: Marca })[] } {
  const marcaDe = new Map(enBd.map((f) => [clave(f.ref, f.size), f.marca] as const));
  const propias: T[] = [];
  const deOtraMarca: (T & { marcaActual: Marca })[] = [];
  for (const f of filas) {
    const actual = marcaDe.get(clave(f.ref, f.size));
    if (actual && actual !== marca) deOtraMarca.push({ ...f, marcaActual: actual });
    else propias.push(f);
  }
  return { propias, deOtraMarca };
}
