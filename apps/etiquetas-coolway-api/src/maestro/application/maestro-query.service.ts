import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  FacetDto,
  isMarca,
  MaestroStatsDto,
  REFERENCE_FACET_COLUMNS,
  REFERENCE_SORT_COLUMNS,
  ReferenceDto,
  ReferenceFacetColumn,
  ReferenceFiltersDto,
  ReferencesPageDto,
  SortDir,
  VALOR_VACIO,
} from '@yorga/contracts';
import { PrismaService } from '../../infrastructure/db/prisma.service';

/**
 * Tope de filas al exportar. Hoy el maestro tiene 5.736; el tope está para que, si un día crece
 * mucho, la exportación no se lleve por delante la memoria del servidor. Si se alcanza, se AVISA
 * (nunca se recorta en silencio: un Excel a medias es peor que ninguno).
 */
export const MAX_EXPORT = 50_000;

/** Orden por defecto (el de siempre): por modelo, color, referencia y talla. */
const ORDEN_POR_DEFECTO: Prisma.ReferenceOrderByWithRelationInput[] = [
  { style: 'asc' },
  { color: 'asc' },
  { ref: 'asc' },
  { size: 'asc' },
];

/** Filtro de valores marcados: `(vacío)` significa NULL en la BD. */
function porValores(valores: string[] | undefined, campo: string): Prisma.ReferenceWhereInput | undefined {
  if (!valores) return undefined;
  // Selección vacía = "no quiero ninguno" → no debe pasar ninguna fila (no es "sin filtro").
  if (valores.length === 0) return { [campo]: { in: [] } } as Prisma.ReferenceWhereInput;

  const concretos = valores.filter((v) => v !== VALOR_VACIO);
  const incluyeVacio = valores.includes(VALOR_VACIO);

  const or: Prisma.ReferenceWhereInput[] = [];
  if (concretos.length) or.push({ [campo]: { in: concretos } } as Prisma.ReferenceWhereInput);
  if (incluyeVacio) or.push({ OR: [{ [campo]: null }, { [campo]: '' }] } as Prisma.ReferenceWhereInput);
  return or.length === 1 ? or[0] : { OR: or };
}

/**
 * AUTO-45 · Filtro de marcas. La columna es un enum NOT NULL: no hay «(vacío)» y un valor desconocido no
 * puede llegar a Prisma (fallaría la consulta). Lo que no es una marca se ignora; la selección vacía = 0 filas.
 */
function porMarcas(valores: string[] | undefined): Prisma.ReferenceWhereInput | undefined {
  if (!valores) return undefined;
  return { marca: { in: valores.filter(isMarca) } };
}

/** Filas SIN el código dado: nulo o cadena vacía (un vacío del Excel es "no lo sé", no un código). */
const sinCodigo = (activo: boolean | undefined, campo: 'ean13' | 'upc'): Prisma.ReferenceWhereInput | undefined =>
  activo ? ({ OR: [{ [campo]: null }, { [campo]: '' }] } as Prisma.ReferenceWhereInput) : undefined;

const contiene = (v: string | undefined, campo: string): Prisma.ReferenceWhereInput | undefined =>
  v?.trim() ? ({ [campo]: { contains: v.trim(), mode: 'insensitive' } } as Prisma.ReferenceWhereInput) : undefined;

/**
 * Traduce los filtros de la UI a un `where` de Prisma.
 * `excepto` deja fuera el filtro de una columna: es lo que hace que su desplegable siga ofreciendo
 * todos sus valores (si no, al marcar GOAL desaparecería BECKS y no podrías volver a marcarlo).
 */
export function buildWhere(f: ReferenceFiltersDto, excepto?: string): Prisma.ReferenceWhereInput {
  const and: Prisma.ReferenceWhereInput[] = [];

  const q = f.search?.trim();
  if (q) {
    and.push({
      OR: [
        { ref: { contains: q, mode: 'insensitive' } },
        { sku: { contains: q, mode: 'insensitive' } },
        { ean13: { contains: q } },
        { upc: { contains: q } },
        { style: { contains: q, mode: 'insensitive' } },
        { color: { contains: q, mode: 'insensitive' } },
      ],
    });
  }

  const trozos: (Prisma.ReferenceWhereInput | undefined)[] = [
    excepto === 'marca' ? undefined : porMarcas(f.marca),
    excepto === 'style' ? undefined : porValores(f.style, 'style'),
    excepto === 'color' ? undefined : porValores(f.color, 'color'),
    excepto === 'size' ? undefined : porValores(f.size, 'size'),
    excepto === 'colorNameWeb' ? undefined : porValores(f.colorNameWeb, 'colorNameWeb'),
    excepto === 'season' ? undefined : porValores(f.season, 'season'),
    excepto === 'ref' ? undefined : contiene(f.ref, 'ref'),
    excepto === 'sku' ? undefined : contiene(f.sku, 'sku'),
    excepto === 'ean13' ? undefined : contiene(f.ean13, 'ean13'),
    excepto === 'upc' ? undefined : contiene(f.upc, 'upc'),
    sinCodigo(f.sinEan, 'ean13'),
    sinCodigo(f.sinUpc, 'upc'),
  ];

  for (const t of trozos) if (t) and.push(t);
  return and.length ? { AND: and } : {};
}

/**
 * Orden pedido por el cliente, SÓLO si la columna está en la lista blanca.
 * Es seguridad, no cosmética: pasar el `orderBy` tal cual desde la UI sería inyectable.
 */
export function buildOrderBy(sort?: string, dir?: string): Prisma.ReferenceOrderByWithRelationInput[] {
  const columna = REFERENCE_SORT_COLUMNS.find((c) => c === sort);
  if (!columna) return ORDEN_POR_DEFECTO;
  const sentido: SortDir = dir === 'desc' ? 'desc' : 'asc';
  return [{ [columna]: sentido } as Prisma.ReferenceOrderByWithRelationInput];
}

/** ¿Es una columna con autofiltro de casillas? (evita agrupar por una columna arbitraria) */
export function esColumnaDeFacetas(col: string): col is ReferenceFacetColumn {
  return (REFERENCE_FACET_COLUMNS as readonly string[]).includes(col);
}

/** Columnas de facetas que admite el MCP de lectura: las de la UI y, además, la temporada. */
export const FACET_COLUMNS_LECTURA = [...REFERENCE_FACET_COLUMNS, 'season'] as const;
export type FacetColumnLectura = (typeof FACET_COLUMNS_LECTURA)[number];

/** Fila COMPACTA del maestro para cruzar en código (p.ej. con Shopify): sólo identidad y códigos. */
export interface SkuCompacto {
  sku: string;
  ean13: string | null;
  upc: string | null;
  style: string;
  color: string;
  size: string;
  season: string | null;
}

/** Consultas de lectura del maestro (Postgres) para la UI. */
@Injectable()
export class MaestroQuery {
  constructor(private readonly prisma: PrismaService) {}

  async stats(): Promise<MaestroStatsDto> {
    const [total, conEan, conUpc] = await this.prisma.$transaction([
      this.prisma.reference.count(),
      this.prisma.reference.count({ where: { ean13: { not: null } } }),
      this.prisma.reference.count({ where: { upc: { not: null } } }),
    ]);
    const models = await this.prisma.$queryRaw<{ style: string; count: number }[]>`
      SELECT style, COUNT(*)::int AS count FROM reference GROUP BY style ORDER BY style`;
    return { total, conEan, conUpc, models };
  }

  async references(filters: ReferenceFiltersDto, take: number, skip: number): Promise<ReferencesPageDto> {
    const where = buildWhere(filters);
    const [total, grandTotal, items] = await this.prisma.$transaction([
      this.prisma.reference.count({ where }),
      this.prisma.reference.count(), // sin filtrar: para el "N de M"
      this.prisma.reference.findMany({
        where,
        take,
        skip,
        orderBy: buildOrderBy(filters.sort, filters.dir),
        select: { marca: true, style: true, color: true, ref: true, size: true, sku: true, ean13: true, upc: true, colorNameWeb: true, season: true },
      }),
    ]);
    return { total, grandTotal, items };
  }

  /**
   * TODAS las filas que cumplen el filtro (sin paginar), para exportar la vista tal como se ve.
   * Con tope: exportar es cómodo, pero no a costa de tumbar el servidor si el maestro crece.
   */
  async allForExport(filters: ReferenceFiltersDto): Promise<ReferenceDto[]> {
    return this.prisma.reference.findMany({
      where: buildWhere(filters),
      orderBy: buildOrderBy(filters.sort, filters.dir),
      take: MAX_EXPORT,
      select: { marca: true, style: true, color: true, ref: true, size: true, sku: true, ean13: true, upc: true, colorNameWeb: true },
    });
  }

  /** Cuántas filas cumplen el filtro (para estadísticas: "cuántas sin EAN", "sin color web"…). */
  count(filters: ReferenceFiltersDto): Promise<number> {
    return this.prisma.reference.count({ where: buildWhere(filters) });
  }

  /**
   * Lista COMPACTA (sku + códigos + producto) de las filas que cumplen el filtro, sin paginar.
   * Se piden `max + 1` filas: si vuelven más de `max`, `completo` es false y quien llama DEBE avisar
   * (nunca recortar en silencio: una lista a medias haría creer que faltan SKU que sí existen).
   */
  async skus(filters: ReferenceFiltersDto, max: number): Promise<{ total: number; filas: SkuCompacto[]; completo: boolean }> {
    const where = buildWhere(filters);
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.reference.count({ where }),
      this.prisma.reference.findMany({
        where,
        take: max + 1,
        orderBy: ORDEN_POR_DEFECTO,
        select: { sku: true, ean13: true, upc: true, style: true, color: true, size: true, season: true },
      }),
    ]);
    const completo = filas.length <= max;
    return { total, filas: completo ? filas : filas.slice(0, max), completo };
  }

  /**
   * Valores del desplegable de una columna, con los filtros de las DEMÁS ya aplicados (como Excel).
   * No se pueden deducir de la página: con 100 filas en pantalla no se sabe qué colores tiene GOAL.
   */
  async facets<C extends FacetColumnLectura>(column: C, filters: ReferenceFiltersDto): Promise<{ column: C; values: FacetDto[] }> {
    const col: FacetColumnLectura = column; // sin genérico para Prisma: su groupBy tipado no lo digiere
    const grupos = await this.prisma.reference.groupBy({
      by: [col],
      where: buildWhere(filters, col),
      _count: { _all: true },
    });

    const values = grupos
      .map((g) => ({
        value: (g as Record<string, unknown>)[col] as string | null,
        count: (g._count as { _all: number })._all,
      }))
      .map((v) => ({ value: v.value === null || v.value === '' ? VALOR_VACIO : v.value, count: v.count }))
      .sort((a, b) => a.value.localeCompare(b.value, 'es', { numeric: true, sensitivity: 'base' }));

    return { column, values };
  }
}
