import { Prisma } from '@prisma/client';
import { Marca } from '@yorga/contracts';
import { CodeRow, MasterReference } from '../domain/codes';
import { FilaCodigosMarca } from '../domain/carga-marca';

/** Puerto: leer un export de códigos (EAN.xlsm / UPC.xlsm). */
export interface CodesFileReader {
  read(source: string, codeColumn: 'EAN' | 'UPC'): Promise<CodeRow[]>;
}

/** AUTO-45 · Puerto: leer el Excel de códigos de una marca (un solo fichero con EAN y UPC opcional). */
export interface BrandCodesFileReader {
  read(source: string): Promise<FilaCodigosMarca[]>;
}

/** AUTO-45 · Fila del maestro con sus códigos actuales (para el informe de correcciones y los avisos). */
export interface FilaConCodigos extends RefSize {
  style: string;
  color: string;
  marca: Marca;
  ean13: string | null;
  upc: string | null;
}

/** Fila del Excel maestro completo (REFERENCIAS COOLWAY): trae también el color web. */
export interface SeedRow extends MasterReference {
  colorNameWeb?: string;
}

/** Puerto: leer el Excel maestro completo (REFERENCIAS COOLWAY.xlsx). */
export interface MasterFileReader {
  read(source: string): Promise<SeedRowInput[]>;
}

/** Lo que devuelve el lector del Excel maestro (el SKU puede venir vacío y se compone). */
export interface SeedRowInput {
  style: string;
  color: string;
  ref: string;
  size: string;
  /** REQ-003 · la del PDF y la del código de barras (vacías en calzado: valen lo mismo que `size`). */
  tallaSap?: string;
  tallaTiendas?: string;
  sku?: string;
  ean13?: string;
  upc?: string;
  colorNameWeb?: string;
}

/**
 * Fila del maestro que NO se pudo guardar. Se reporta siempre: una fila rechazada
 * es una talla que luego faltará al generar etiquetas (RF-12: se avisa, no se inventa).
 */
export interface SeedFailure {
  style: string;
  color: string;
  ref: string;
  size: string;
  reason: 'duplicate_ean13' | 'rejected' | 'otra_marca';
  detail?: string;
}

/** Identifica una fila del maestro. La identidad del SKU es (ref, talla). */
export interface RefSize {
  ref: string;
  size: string;
}

/** Identidad + producto + marca de una fila del maestro. */
export interface FilaConMarca extends RefSize {
  style: string;
  color: string;
  marca: Marca;
}

/** Una fila del maestro que se borró por haber quedado huérfana (ver `SeedReport.removed`). */
export interface RemovedRow {
  style: string;
  color: string;
  ref: string;
  size: string;
}

/** Puerto: repositorio del maestro (Postgres). */
export interface ReferenceRepository {
  count(): Promise<number>;
  upsertMany(refs: MasterReference[]): Promise<number>; // nº de filas procesadas
  /**
   * Upsert tolerante: una fila que falle (p.ej. EAN13 duplicado) no aborta el resto, pero se reporta.
   * REQ-009 · `colorWebProtegidas`: filas cuyo color web NO se pisó por estar editado a mano (el Excel
   * traía otro valor). Se reporta para que la carga no mienta.
   */
  upsertManySeed(rows: SeedRow[]): Promise<{ ok: number; failures: SeedFailure[]; colorWebProtegidas: number }>;
  /** Todas las filas del maestro (identidad + producto + marca), para detectar huérfanas y refs de otra marca. */
  allKeys(): Promise<FilaConMarca[]>;
  /** AUTO-45 · Todas las filas con sus códigos actuales. */
  filasConCodigos(): Promise<FilaConCodigos[]>;
  /**
   * AUTO-45 · Alta o actualización por (ref, talla) con la marca indicada. Un código vacío NO borra el que
   * ya hubiera (vacío = «no lo sé», como en la carga del maestro). Nunca borra filas.
   */
  upsertMarca(rows: MasterReference[], marca: Marca): Promise<number>;
  /** AUTO-45 · Cuántas filas tiene una marca. */
  countMarca(marca: Marca): Promise<number>;
  /** Borra las filas indicadas por (ref, talla). Devuelve cuántas se borraron. */
  deleteMany(keys: RefSize[]): Promise<number>;
  /** REQ-009 · Valores de "color web" que ya existen (para no crear uno nuevo por un typo). */
  existingColorWebValues(): Promise<string[]>;
  /**
   * REQ-009 · Fija el "color web" de una referencia+color en TODAS sus tallas y lo marca como editado a
   * mano (para que la reimportación lo respete). Devuelve cuántas filas cambió y el valor previo.
   */
  updateColorWebByRefColor(
    ref: string,
    color: string,
    value: string,
    editedBy: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ updated: number; before: string | null }>;
}
