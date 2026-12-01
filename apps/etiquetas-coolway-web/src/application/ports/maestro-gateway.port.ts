import type {
  FacetsDto,
  ImportBrandReportDto,
  ImportReportDto,
  Marca,
  MaestroStatsDto,
  ReferenceFacetColumn,
  ReferenceFiltersDto,
  ReferencesPageDto,
  SeedReportDto,
  UpdateColorWebDto,
  UpdateColorWebResultDto,
} from '@yorga/contracts';

/** Puerto de salida: lectura y actualización del maestro (BD) para la sección "Base de datos". */
export interface MaestroGateway {
  getStats(): Promise<MaestroStatsDto>;
  /** Filtra y ordena EN LA BD: el maestro está paginado y filtrar en cliente daría un resultado falso. */
  listReferences(filters: ReferenceFiltersDto, take: number, skip: number): Promise<ReferencesPageDto>;
  /** Valores del desplegable de una columna, con los filtros de las demás aplicados. */
  getFacets(column: ReferenceFacetColumn, filters: ReferenceFiltersDto): Promise<FacetsDto>;
  /** Excel de LA VISTA FILTRADA. Lo genera el servidor: pueden ser miles de filas. */
  exportReferences(filters: ReferenceFiltersDto): Promise<{ blob: Blob; fileName: string }>;
  /** Actualiza códigos a partir de los exports de prepedidos (EAN.xlsm + UPC.xlsm). */
  importCodes(ean: File, upc: File): Promise<ImportReportDto>;
  /** AUTO-45 · Carga el Excel de códigos de una marca (EAN y UPC opcional en un solo fichero). */
  importBrandCodes(marca: Marca, codigos: File): Promise<ImportBrandReportDto>;
  /** Carga el maestro completo (REFERENCIAS COOLWAY.xlsx). */
  seedMaster(master: File): Promise<SeedReportDto>;
  /** REQ-009 · Edita el "color web" de una referencia+color (propaga a todas sus tallas). */
  updateColorWeb(input: UpdateColorWebDto): Promise<UpdateColorWebResultDto>;
}
