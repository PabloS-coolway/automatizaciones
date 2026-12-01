/**
 * REQ-013 / AUTO-45 · Marcas que compra el grupo con los mismos pedidos de SAP. Cada fila del maestro
 * lleva la suya: al generar etiquetas solo se buscan códigos en el maestro de la marca del pedido.
 * Todo lo cargado antes de este cambio es Coolway.
 */
export const MARCAS = ['COOLWAY', 'ULANKA', 'MUSSE_CLOUD'] as const;
export type Marca = (typeof MARCAS)[number];

/** Cómo se enseña cada marca en la web y en los informes. */
export const MARCA_LABEL: Record<Marca, string> = {
  COOLWAY: 'Coolway',
  ULANKA: 'Ulanka',
  MUSSE_CLOUD: 'Musse&Cloud',
};

export const isMarca = (v: unknown): v is Marca => typeof v === 'string' && (MARCAS as readonly string[]).includes(v);
