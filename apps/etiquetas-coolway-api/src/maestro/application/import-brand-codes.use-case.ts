import { Marca, MARCA_LABEL } from '@yorga/contracts';
import { NoCargada, validarCargaMarca } from '../domain/carga-marca';
import { MasterReference } from '../domain/codes';
import { BrandCodesFileReader, FilaConCodigos, ReferenceRepository } from './ports';
import { separarOtraMarca } from './otra-marca';

/** Un código que ya estaba en el maestro y la carga ha cambiado. Siempre se enseña: cambia etiquetas futuras. */
export interface CorreccionCodigo {
  style: string;
  color: string;
  ref: string;
  size: string;
  codigo: 'EAN' | 'UPC';
  antes: string;
  despues: string;
}

/** Un EAN de la carga que el maestro ya tiene en OTRO producto (de esta u otra marca). Aviso: la fila entra. */
export interface EanEnOtroProducto {
  ean13: string;
  cargada: { style: string; color: string; ref: string; size: string };
  enMaestro: { style: string; color: string; ref: string; size: string; marca: Marca };
}

export interface ImportBrandReport {
  marca: Marca;
  filasLeidas: number;
  /** Tallas nuevas en el maestro. */
  altas: number;
  /** Tallas que ya estaban y ganan un código que les faltaba (o cambian modelo/color). */
  completadas: number;
  correcciones: CorreccionCodigo[];
  sinCambios: number;
  noCargadas: NoCargada[];
  avisosEan: EanEnOtroProducto[];
  /** Filas de la marca en el maestro tras la carga. */
  totalMarca: number;
}

const clave = (ref: string, size: string) => `${ref} ${size}`;
const producto = (f: { style: string; color: string }) => `${f.style.toUpperCase()}|${f.color.toUpperCase()}`;

/**
 * REQ-013 / AUTO-45 · Carga el Excel de códigos de una marca en el maestro. Solo añade o corrige: nunca borra.
 * El informe dice qué ha entrado, qué código ha cambiado (antes → después) y qué no se ha cargado y por qué.
 */
export class ImportBrandCodesUseCase {
  constructor(
    private readonly reader: BrandCodesFileReader,
    private readonly repo: ReferenceRepository,
  ) {}

  async execute(input: { source: string; marca: Marca }): Promise<ImportBrandReport> {
    const { marca } = input;
    const filas = await this.reader.read(input.source);
    const { validas, noCargadas } = validarCargaMarca(filas);

    const enBd = await this.repo.filasConCodigos();
    const { propias, deOtraMarca } = separarOtraMarca(validas, enBd, marca);
    const filaDe = new Map(filas.map((f) => [clave(f.ref, f.size), f.fila] as const));
    for (const r of deOtraMarca) {
      noCargadas.push({
        fila: filaDe.get(clave(r.ref, r.size)),
        style: r.style,
        color: r.color,
        ref: r.ref,
        size: r.size,
        motivo: 'otra_marca',
        detalle: `Ya está en el maestro como ${MARCA_LABEL[r.marcaActual]}.`,
      });
    }

    const { altas, completadas, correcciones, sinCambios } = clasificar(propias, enBd);
    const avisosEan = eanEnOtroProducto(propias, enBd);

    if (altas + completadas + correcciones.length > 0) await this.repo.upsertMarca(cambiadas(propias, enBd), marca);

    return {
      marca,
      filasLeidas: filas.length,
      altas,
      completadas,
      correcciones,
      sinCambios,
      noCargadas: noCargadas.sort((a, b) => (a.fila ?? 0) - (b.fila ?? 0)),
      avisosEan,
      totalMarca: await this.repo.countMarca(marca),
    };
  }
}

/** Altas, tallas completadas, correcciones (código distinto del que había) y filas que ya estaban igual. */
function clasificar(rows: MasterReference[], enBd: FilaConCodigos[]) {
  const actual = new Map(enBd.map((f) => [clave(f.ref, f.size), f] as const));
  let altas = 0;
  let completadas = 0;
  let sinCambios = 0;
  const correcciones: CorreccionCodigo[] = [];
  for (const r of rows) {
    const a = actual.get(clave(r.ref, r.size));
    if (!a) {
      altas++;
      continue;
    }
    const antes = correcciones.length;
    const base = { style: r.style, color: r.color, ref: r.ref, size: r.size };
    if (r.ean13 && a.ean13 && r.ean13 !== a.ean13) correcciones.push({ ...base, codigo: 'EAN', antes: a.ean13, despues: r.ean13 });
    if (r.upc && a.upc && r.upc !== a.upc) correcciones.push({ ...base, codigo: 'UPC', antes: a.upc, despues: r.upc });
    if (correcciones.length > antes) continue;
    const completa = (!!r.ean13 && !a.ean13) || (!!r.upc && !a.upc) || r.style !== a.style || r.color !== a.color;
    if (completa) completadas++;
    else sinCambios++;
  }
  return { altas, completadas, correcciones, sinCambios };
}

/** Solo se escriben las filas que cambian algo: volver a subir el mismo Excel no toca la BD. */
function cambiadas(rows: MasterReference[], enBd: FilaConCodigos[]): MasterReference[] {
  const actual = new Map(enBd.map((f) => [clave(f.ref, f.size), f] as const));
  return rows.filter((r) => {
    const a = actual.get(clave(r.ref, r.size));
    if (!a) return true;
    return (
      (!!r.ean13 && r.ean13 !== a.ean13) || (!!r.upc && r.upc !== a.upc) || r.style !== a.style || r.color !== a.color
    );
  });
}

function eanEnOtroProducto(rows: MasterReference[], enBd: FilaConCodigos[]): EanEnOtroProducto[] {
  const porEan = new Map<string, FilaConCodigos[]>();
  for (const f of enBd) if (f.ean13) porEan.set(f.ean13, [...(porEan.get(f.ean13) ?? []), f]);
  const out: EanEnOtroProducto[] = [];
  for (const r of rows) {
    if (!r.ean13) continue;
    for (const f of porEan.get(r.ean13) ?? []) {
      if (producto(f) === producto(r)) continue; // mismo producto (o la propia fila): no es aviso
      out.push({
        ean13: r.ean13,
        cargada: { style: r.style, color: r.color, ref: r.ref, size: r.size },
        enMaestro: { style: f.style, color: f.color, ref: f.ref, size: f.size, marca: f.marca },
      });
    }
  }
  return out;
}
