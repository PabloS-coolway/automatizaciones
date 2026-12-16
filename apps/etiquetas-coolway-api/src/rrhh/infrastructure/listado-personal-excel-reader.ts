import ExcelJS from 'exceljs';
import { numeroSucursal } from '../domain/listado-personal';
import { cargarWorkbook, esCodigoEmpresa, fecha, FichasExcelInvalidoError, localizarFilaCabecera, normaliza, texto } from './fichas-rrhh-excel-reader';

/**
 * AUTO-50 · Lector del «Listado de personal» de nóminas (Ángeles, 4-dic-2026). Distinto del Excel de REQ-012:
 * - la cabecera va tras unas filas de título («LISTADO PERSONAL …», «Resumen de varias empresas»);
 * - los grupos se CIERRAN DEBAJO: filas «Totales» y «Total Número de matricula N : X empleados», donde N es la
 *   matrícula (tienda) del grupo que acaba de terminar;
 * - cada persona trae su convenio (código + nombre), su porcentaje de jornada y la «Profesión» (que RRHH usa como
 *   situación: guarda legal, sustitución, excedencia…).
 * Las columnas se localizan por cabecera, no por posición.
 */
export interface ListadoFila {
  /** Fila real del Excel (para reportarla). */
  fila: number;
  empresaCodigo: string;
  empresaNombre: string;
  empleadoCodigo: string;
  nombre: string;
  categoria: string;
  fechaAlta: string | null;
  dni: string;
  contrato: string;
  fechaAntiguedad: string | null;
  fechaFinContrato: string | null;
  fechaNacimiento: string | null;
  /** Porcentaje de jornada tal cual (100, 88.83…); `null` si no consta o no es número. */
  jornadaPct: number | null;
  fechaBaja: string | null;
  /** Columna «Profesión»: la situación que RRHH quiere ver en el registro. */
  situacion: string;
  convenioCodigo: string;
  convenioNombre: string;
  /** Matrícula (tienda) del grupo, normalizada a número sin ceros («01» → «1»); `null` si el grupo no se cerró. */
  matricula: string | null;
}

interface ColumnasListado {
  empresa: number;
  empleado: number;
  nombre: number;
  categoria: number;
  fechaAlta: number;
  dni: number;
  contrato: number;
  fechaAntiguedad: number;
  fechaFinContrato: number;
  fechaNacimiento: number;
  jornadaPct: number;
  empresaNombre: number;
  fechaBaja: number;
  profesion: number;
  convenioCodigo: number;
  convenioNombre: number;
}

/** ¿Estas cabeceras son las del listado de nóminas (y no las del Excel de REQ-012)? */
export function esCabeceraListadoPersonal(cabeceras: (string | undefined)[]): boolean {
  const t = cabeceras.map(normaliza);
  return t.includes('porcentaje de jornada') || t.includes('codigo convenio');
}

/** ¿El buffer es un listado de nóminas? Lee solo la cabecera. Si no hay cabecera reconocible, `false`. */
export async function esListadoPersonal(buffer: Buffer): Promise<boolean> {
  const wb = await cargarWorkbook(buffer);
  const ws = wb.worksheets[0];
  if (!ws) return false;
  try {
    return esCabeceraListadoPersonal(cabecerasDe(ws, localizarFilaCabecera(ws)));
  } catch {
    return false;
  }
}

function cabecerasDe(ws: ExcelJS.Worksheet, fila: number): (string | undefined)[] {
  const cabeceras: (string | undefined)[] = [];
  ws.getRow(fila).eachCell({ includeEmpty: true }, (cell, col) => {
    cabeceras[col] = texto(cell);
  });
  return cabeceras;
}

function localizarColumnas(cabeceras: (string | undefined)[]): ColumnasListado {
  const norm = cabeceras.map(normaliza);
  const buscar = (...objetivos: string[]) => {
    for (let c = 1; c < norm.length; c++) if (objetivos.includes(norm[c])) return c;
    return -1;
  };
  const cols: ColumnasListado = {
    empresa: buscar('empresa'),
    empleado: buscar('empleado - codigo', 'empleado - codigo', 'empleado-codigo', 'empleado codigo', 'codigo empleado'),
    nombre: buscar('nombre empleado'),
    categoria: buscar('categoria'),
    fechaAlta: buscar('fecha alta'),
    dni: buscar('dni'),
    contrato: buscar('codigo contrato', 'contrato'),
    fechaAntiguedad: buscar('fecha antiguedad'),
    fechaFinContrato: buscar('fecha final contrato', 'fecha fin contrato'),
    fechaNacimiento: buscar('fecha nacimiento'),
    jornadaPct: buscar('porcentaje de jornada', 'porcentaje jornada', '% jornada'),
    empresaNombre: buscar('nombre de la empresa', 'nombre empresa'),
    fechaBaja: buscar('fecha baja'),
    profesion: buscar('profesion', 'situacion'),
    convenioCodigo: buscar('codigo convenio'),
    convenioNombre: buscar('convenio'),
  };
  const faltan = [
    cols.empresa < 0 ? '«Empresa»' : null,
    cols.empleado < 0 ? '«Empleado - Código»' : null,
    cols.nombre < 0 ? '«Nombre empleado»' : null,
  ].filter(Boolean);
  if (faltan.length) throw new FichasExcelInvalidoError(`El listado de personal no tiene la(s) columna(s) ${faltan.join(', ')}.`);
  return cols;
}

/** «Total Número de matricula 12 : 5 empleados» → «12». `null` si la fila no es el cierre de una matrícula. */
export function matriculaDeTotal(textoFila: string): string | null {
  const m = normaliza(textoFila).match(/^total numero de matricula\s+(\S+)/);
  return m ? numeroSucursal(m[1]) : null;
}

function numero(cell: ExcelJS.Cell): number | null {
  const v = cell.value;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = texto(cell).trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Lee el listado → una fila por persona, cada una con la matrícula del grupo que la contiene. */
export async function leerListadoPersonal(buffer: Buffer): Promise<ListadoFila[]> {
  const wb = await cargarWorkbook(buffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new FichasExcelInvalidoError('El Excel no tiene ninguna hoja.');
  const filaCabecera = localizarFilaCabecera(ws);
  const cols = localizarColumnas(cabecerasDe(ws, filaCabecera));

  const filas: ListadoFila[] = [];
  let pendientes: ListadoFila[] = []; // personas del grupo en curso, a la espera de su fila de matrícula

  for (let r = filaCabecera + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const celda = (c: number) => (c > 0 ? texto(row.getCell(c)).trim() : '');
    const a = celda(cols.empresa);
    const nombre = celda(cols.nombre);

    // El cierre de matrícula puede venir en cualquier celda de la fila (normalmente la A).
    let matricula: string | null = null;
    row.eachCell((cell) => {
      if (!matricula) matricula = matriculaDeTotal(texto(cell));
    });
    if (matricula) {
      for (const p of pendientes) p.matricula = matricula;
      pendientes = [];
      continue;
    }

    if (esCodigoEmpresa(a) && nombre) {
      const f: ListadoFila = {
        fila: r,
        empresaCodigo: a,
        empresaNombre: celda(cols.empresaNombre).replace(/\s+/g, ' '),
        empleadoCodigo: celda(cols.empleado),
        nombre: nombre.replace(/\s+/g, ' '),
        categoria: celda(cols.categoria),
        fechaAlta: cols.fechaAlta > 0 ? fecha(row.getCell(cols.fechaAlta)) : null,
        dni: celda(cols.dni),
        contrato: celda(cols.contrato),
        fechaAntiguedad: cols.fechaAntiguedad > 0 ? fecha(row.getCell(cols.fechaAntiguedad)) : null,
        fechaFinContrato: cols.fechaFinContrato > 0 ? fecha(row.getCell(cols.fechaFinContrato)) : null,
        fechaNacimiento: cols.fechaNacimiento > 0 ? fecha(row.getCell(cols.fechaNacimiento)) : null,
        jornadaPct: cols.jornadaPct > 0 ? numero(row.getCell(cols.jornadaPct)) : null,
        fechaBaja: cols.fechaBaja > 0 ? fecha(row.getCell(cols.fechaBaja)) : null,
        situacion: celda(cols.profesion).replace(/\s+/g, ' '),
        convenioCodigo: celda(cols.convenioCodigo),
        convenioNombre: celda(cols.convenioNombre).replace(/\s+/g, ' '),
        matricula: null,
      };
      filas.push(f);
      pendientes.push(f);
    }
    // «Totales», filas en blanco o títulos: no son dato.
  }
  return filas;
}

// ---------------- Catálogo de convenios (CONVENIOS.xlsx) ----------------

export interface ConvenioFila {
  fila: number;
  /** Código interno de nóminas (1, 2, 100…). Clave del upsert. */
  codigo: string;
  nombre: string;
  /** Código oficial REGCON (14 dígitos), el «Cód. Convenio Colectivo» (o el antiguo si el nuevo falta). */
  regcon: string | null;
  vigencia: string | null;
}

/** Lee CONVENIOS.xlsx: Cód. Convenio | Vigencia | Convenio | Cód. Convenio Colectivo Antiguo | Cód. Convenio Colectivo. */
export async function leerConvenios(buffer: Buffer): Promise<ConvenioFila[]> {
  const wb = await cargarWorkbook(buffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new FichasExcelInvalidoError('El Excel no tiene ninguna hoja.');
  let filaCab = -1;
  let cols = { codigo: -1, vigencia: -1, nombre: -1, regcon: -1, regconAntiguo: -1 };
  for (let r = 1; r <= Math.min(ws.rowCount, 15) && filaCab < 0; r++) {
    const norm = cabecerasDe(ws, r).map(normaliza);
    const idx = (pred: (t: string) => boolean) => norm.findIndex((t, i) => i > 0 && pred(t));
    const codigo = idx((t) => t === 'cod. convenio' || t === 'cod convenio' || t === 'codigo convenio');
    const nombre = idx((t) => t === 'convenio');
    if (codigo > 0 && nombre > 0) {
      filaCab = r;
      cols = {
        codigo,
        nombre,
        vigencia: idx((t) => t === 'vigencia'),
        regcon: idx((t) => /convenio colectivo$/.test(t) && !/antiguo/.test(t)),
        regconAntiguo: idx((t) => /convenio colectivo antiguo/.test(t)),
      };
    }
  }
  if (filaCab < 0) throw new FichasExcelInvalidoError('No se encuentra la cabecera del catálogo de convenios («Cód. Convenio» y «Convenio»).');

  const out: ConvenioFila[] = [];
  for (let r = filaCab + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const celda = (c: number) => (c > 0 ? texto(row.getCell(c)).trim() : '');
    const codigo = celda(cols.codigo);
    const nombre = celda(cols.nombre).replace(/\s+/g, ' ');
    if (!codigo || !nombre) continue;
    const regcon = celda(cols.regcon) || celda(cols.regconAntiguo) || null;
    out.push({ fila: r, codigo, nombre, regcon, vigencia: cols.vigencia > 0 ? fecha(row.getCell(cols.vigencia)) : null });
  }
  return out;
}
