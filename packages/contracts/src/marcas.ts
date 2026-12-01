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

/* ─────────────── Carga de códigos de una marca · POST /api/maestro/import-marca (multipart: marca, codigos) ─────────────── */

/** Por qué algo del Excel no ha entrado al maestro (la fila entera o uno de sus códigos). */
export type MotivoNoCargadaDto =
  | 'sin_referencia'
  | 'incompleta'
  | 'sin_codigo_valido'
  | 'ean_invalido'
  | 'upc_invalido'
  | 'ean_repetido'
  | 'upc_repetido'
  | 'talla_repetida'
  | 'otra_marca';

/** Texto para Silvia de cada motivo. */
export const MOTIVO_NO_CARGADA_LABEL: Record<MotivoNoCargadaDto, string> = {
  sin_referencia: 'sin referencia',
  incompleta: 'falta modelo, color o talla',
  sin_codigo_valido: 'sin ningún código válido',
  ean_invalido: 'EAN con formato inválido',
  upc_invalido: 'UPC con formato inválido',
  ean_repetido: 'EAN repetido en otro producto',
  upc_repetido: 'UPC repetido en otro producto',
  talla_repetida: 'referencia y talla repetidas con códigos distintos',
  otra_marca: 'referencia de otra marca',
};

export interface NoCargadaDto {
  /** Fila del Excel (para que Silvia la encuentre). */
  fila?: number;
  style: string;
  color: string;
  ref: string;
  size: string;
  motivo: MotivoNoCargadaDto;
  detalle?: string;
}

export interface CorreccionCodigoDto {
  style: string;
  color: string;
  ref: string;
  size: string;
  codigo: 'EAN' | 'UPC';
  antes: string;
  despues: string;
}

export interface EanEnOtroProductoDto {
  ean13: string;
  cargada: { style: string; color: string; ref: string; size: string };
  enMaestro: { style: string; color: string; ref: string; size: string; marca: Marca };
}

export interface ImportBrandReportDto {
  marca: Marca;
  filasLeidas: number;
  /** Tallas nuevas en el maestro. */
  altas: number;
  /** Tallas que ya estaban y ganan un código que les faltaba. */
  completadas: number;
  /** Códigos que cambian respecto a lo cargado. */
  correcciones: CorreccionCodigoDto[];
  sinCambios: number;
  noCargadas: NoCargadaDto[];
  /** Aviso (no rechazo): un EAN cargado que el maestro ya tiene en otro producto. */
  avisosEan: EanEnOtroProductoDto[];
  /** Filas de la marca en el maestro tras la carga. */
  totalMarca: number;
}
