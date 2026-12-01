import { readFile } from 'node:fs/promises';
import * as ExcelJS from 'exceljs';
import { unzipSync, zipSync } from 'fflate';
import { FilaCodigosMarca } from '../domain/carga-marca';
import { BrandCodesFileReader } from '../application/ports';

/** El Excel no trae las columnas mínimas. El controller lo traduce a 400 con este mensaje. */
export class ExcelCodigosMarcaInvalidoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExcelCodigosMarcaInvalidoError';
  }
}

/** «REF.» → «REF», «EAN 13» → «EAN13»: así casan las variantes de cabecera de cada Excel de Silvia. */
export const normalizarCabecera = (s: string) => s.trim().toUpperCase().replace(/[.\s]+/g, '');

const COLUMNAS = {
  style: ['MODELO', 'STYLE', 'NAME'],
  color: ['COLOR'],
  ref: ['REF', 'REFERENCIA'],
  size: ['SIZE', 'TALLA'],
  ean: ['EAN', 'EAN13'],
  upc: ['UPC'],
} as const;

/** Columnas (1-based) a partir de la fila de cabecera. El UPC es opcional (Musse&Cloud no lo tiene). */
export function localizarColumnasCodigosMarca(cabeceras: (string | undefined)[]): Record<keyof typeof COLUMNAS, number> {
  const idx = new Map<string, number>();
  cabeceras.forEach((c, col) => {
    if (c && !idx.has(normalizarCabecera(c))) idx.set(normalizarCabecera(c), col);
  });
  const buscar = (nombres: readonly string[]) => nombres.map((n) => idx.get(n)).find((c) => c !== undefined) ?? 0;
  const cols = {
    style: buscar(COLUMNAS.style),
    color: buscar(COLUMNAS.color),
    ref: buscar(COLUMNAS.ref),
    size: buscar(COLUMNAS.size),
    ean: buscar(COLUMNAS.ean),
    upc: buscar(COLUMNAS.upc),
  };
  const faltan: string[] = (['style', 'color', 'ref', 'size'] as const).filter((k) => !cols[k]).map((k) => COLUMNAS[k][0]);
  if (!cols.ean && !cols.upc) faltan.push('EAN o UPC');
  if (faltan.length) {
    throw new ExcelCodigosMarcaInvalidoError(
      `El Excel no tiene las columnas ${faltan.join(', ')} en la primera fila. Se esperan MODELO (o STYLE), COLOR, REF, SIZE, EAN y, si la marca lo tiene, UPC.`,
    );
  }
  return cols;
}

function texto(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v == null) return '';
  if (typeof v === 'object') {
    const o = v as { text?: string; result?: unknown };
    return String(o.text ?? o.result ?? '').trim();
  }
  return String(v).trim();
}

/** Igual que el lector del borrador (BUG-007): si exceljs no abre el zip, se re-normaliza con fflate. */
async function abrirWorkbook(path: string): Promise<ExcelJS.Workbook> {
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path);
    return wb;
  } catch {
    const entradas = unzipSync(new Uint8Array(await readFile(path)));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(zipSync(entradas)) as unknown as Parameters<typeof wb.xlsx.load>[0]);
    return wb;
  }
}

/**
 * Adapter: lee el Excel de códigos de una marca (p. ej. `modelos_EAN13 Y UPC-81.xlsm` de Ulanka o
 * `modelos_EAN13-62.xlsm` de Musse&Cloud). Devuelve TODAS las filas con algún dato —también las que no
 * traen referencia—: decidir qué entra es cosa del dominio, y lo que no entra se tiene que poder reportar.
 */
export class ExcelBrandCodesReader implements BrandCodesFileReader {
  async read(source: string): Promise<FilaCodigosMarca[]> {
    const wb = await abrirWorkbook(source);
    const ws = wb.worksheets[0];
    if (!ws) throw new ExcelCodigosMarcaInvalidoError('El Excel no tiene ninguna hoja.');

    const cabeceras: (string | undefined)[] = [];
    ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
      cabeceras[col] = texto(cell);
    });
    const cols = localizarColumnasCodigosMarca(cabeceras);

    const out: FilaCodigosMarca[] = [];
    for (let r = 2; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const v = (col: number) => (col ? texto(row.getCell(col)) : '');
      const fila: FilaCodigosMarca = {
        fila: r,
        style: v(cols.style),
        color: v(cols.color),
        ref: v(cols.ref),
        size: v(cols.size),
        ean: v(cols.ean) || undefined,
        upc: v(cols.upc) || undefined,
      };
      if (!fila.style && !fila.color && !fila.ref && !fila.size && !fila.ean && !fila.upc) continue; // fila vacía
      out.push(fila);
    }
    return out;
  }
}
