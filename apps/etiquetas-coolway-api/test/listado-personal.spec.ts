import ExcelJS from 'exceljs';
import { convenioEfectivo } from '../src/rrhh/domain/convenio-efectivo';
import { cambiosCondiciones, minutosSemanaDesdePct, numeroSucursal, pctTexto } from '../src/rrhh/domain/listado-personal';
import { esListadoPersonal, leerConvenios, leerListadoPersonal, matriculaDeTotal } from '../src/rrhh/infrastructure/listado-personal-excel-reader';
import { leerFichasDesdeBuffer } from '../src/rrhh/infrastructure/fichas-rrhh-excel-reader';

// AUTO-50 · Listado de personal de nóminas. Todos los datos de este fichero son INVENTADOS (nombres y DNI falsos):
// el listado real lleva DNI de 409 personas y no entra en el repo.

describe('convenio efectivo (persona > zona)', () => {
  const propio = { id: 1, name: 'COMERCIO CALZADO VALENCIA' };
  const zona = { id: 2, name: 'COMERCIO GALICIA' };
  it('manda el convenio propio de la persona', () => {
    expect(convenioEfectivo(propio, zona)).toEqual({ convenio: propio, fuente: 'PERSONA' });
  });
  it('sin convenio propio, el de la zona de su centro', () => {
    expect(convenioEfectivo(null, zona)).toEqual({ convenio: zona, fuente: 'ZONA' });
  });
  it('sin ninguno, null', () => {
    expect(convenioEfectivo(null, undefined)).toEqual({ convenio: null, fuente: null });
  });
});

describe('jornada semanal desde el % de jornada', () => {
  it('75 % de la jornada completa por defecto (40 h) = 30 h', () => expect(minutosSemanaDesdePct(75, null)).toBe(1800));
  it('usa la jornada completa del convenio si la fija', () => expect(minutosSemanaDesdePct(50, 2340)).toBe(1170));
  it('redondea los porcentajes de nóminas (88,83 % de 40 h)', () => expect(minutosSemanaDesdePct(88.83, null)).toBe(2132));
  it('sin % válido no inventa jornada', () => {
    expect(minutosSemanaDesdePct(null, null)).toBeNull();
    expect(minutosSemanaDesdePct(0, null)).toBeNull();
  });
  it('nunca pasa de la jornada completa', () => expect(minutosSemanaDesdePct(120, null)).toBe(2400));
  it('% como texto estable para el historial', () => {
    expect(pctTexto(88.83)).toBe('88.83');
    expect(pctTexto(100)).toBe('100');
    expect(pctTexto(null)).toBeNull();
  });
});

describe('matrícula ↔ código de sucursal', () => {
  it('normaliza códigos de centro y matrículas', () => {
    expect(numeroSucursal('SUC.01')).toBe('1');
    expect(numeroSucursal('SUC 1')).toBe('1');
    expect(numeroSucursal('01')).toBe('1');
    expect(numeroSucursal(12)).toBe('12');
    expect(numeroSucursal('0')).toBe('0');
    expect(numeroSucursal('CENTRAL')).toBeNull();
    expect(numeroSucursal(null)).toBeNull();
  });
  it('lee la matrícula de la fila de totales', () => {
    expect(matriculaDeTotal('Total Número de matricula 12 : 5 empleados')).toBe('12');
    expect(matriculaDeTotal('Total Numero de matricula 0 : 28 empleados')).toBe('0');
    expect(matriculaDeTotal('Totales')).toBeNull();
  });
});

describe('cambios de condiciones (historial)', () => {
  it('solo los campos que cambian, y nada si se repite', () => {
    const antes = { CATEGORIA: 'AY.DEPENDI', JORNADA_PCT: '50', SITUACION: 'INDEFINIDA' };
    expect(cambiosCondiciones(antes, { CATEGORIA: 'AY.DEPENDI', JORNADA_PCT: '75', SITUACION: 'INDEFINIDA' })).toEqual([
      { campo: 'JORNADA_PCT', valorAnterior: '50', valorNuevo: '75' },
    ]);
    expect(cambiosCondiciones(antes, { ...antes })).toEqual([]);
  });
  it('un campo que no viene no se compara (no se registra como borrado)', () => {
    expect(cambiosCondiciones({ CENTRO: 'TIENDA 1' }, { CATEGORIA: 'X' })).toEqual([{ campo: 'CATEGORIA', valorAnterior: null, valorNuevo: 'X' }]);
  });
  it('ignora espacios de más', () => {
    expect(cambiosCondiciones({ SITUACION: 'SUST AMOR' }, { SITUACION: 'SUST  AMOR ' })).toEqual([]);
  });
});

// ---------------- Excel sintético con el formato del listado de nóminas ----------------

const CAB = ['Empresa', 'Empleado -  Código', 'Nombre empleado', 'Categoría', 'Fecha alta', 'Dni', 'Código contrato ', 'Fecha antigüedad', 'Fecha final contrato', 'Fecha nacimiento', 'Porcentaje de jornada', 'Nombre de la empresa', 'Fecha baja', 'Profesión', 'Código convenio', 'Convenio '];
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/** [empresa, código, nombre, categoría, %, situación, conv, baja?] */
type P = [number, number, string, string | null, number, string, number | null, string?];
function persona(p: P): ExcelJS.CellValue[] {
  const [emp, cod, nombre, cat, pct, sit, conv, baja] = p;
  return [emp, cod, nombre, cat, d('2024-01-15'), `0000000${cod}X`, 100, d('2020-03-01'), null, d('1990-05-20'), pct, emp === 105 ? 'MAYUKA, S.L.U' : 'YORGA, S.A.U', baja ? d(baja) : null, sit, conv, conv === 1 ? 'COMERCIO CALZADO VALENCIA smi 26' : conv === 99 ? 'CONVENIO QUE NO EXISTE' : 'COMERCIO CALZADO ALICANTE '];
}

async function listado(grupos: { matricula: number; personas: P[] }[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Informe');
  ws.getRow(2).getCell(6).value = 'LISTADO PERSONAL Diciembre del 2026 (Todos)';
  ws.getRow(3).getCell(1).value = 'Resumen de varias empresas';
  ws.getRow(5).values = CAB;
  let r = 6;
  for (const g of grupos) {
    for (const p of g.personas) ws.getRow(r++).values = persona(p);
    ws.getRow(r++).getCell(1).value = 'Totales';
    ws.getRow(r++).getCell(1).value = `Total Número de matricula ${g.matricula} : ${g.personas.length} empleados`;
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('lector del listado de personal', () => {
  it('asigna a cada persona la matrícula del grupo que la cierra DEBAJO', async () => {
    const buf = await listado([
      { matricula: 1, personas: [[105, 10, 'PRUEBA UNO, ANA', 'ENCAR P.EX', 100, '', 1], [105, 11, 'PRUEBA DOS, LUIS', 'AY.DEPENDI', 76.14, 'INDEF FS', 1]] },
      { matricula: 2, personas: [[12, 20, 'PRUEBA TRES, EVA', 'DEPENDIENT', 37.5, 'G LEGAL', 2, '2026-11-30']] },
    ]);
    expect(await esListadoPersonal(buf)).toBe(true);
    const filas = await leerListadoPersonal(buf);
    expect(filas.map((f) => [f.empleadoCodigo, f.matricula])).toEqual([['10', '1'], ['11', '1'], ['20', '2']]);
    const luis = filas[1];
    expect(luis).toMatchObject({ empresaCodigo: '105', empresaNombre: 'MAYUKA, S.L.U', categoria: 'AY.DEPENDI', jornadaPct: 76.14, situacion: 'INDEF FS', convenioCodigo: '1', convenioNombre: 'COMERCIO CALZADO VALENCIA smi 26', fechaAntiguedad: '2020-03-01', fechaNacimiento: '1990-05-20', fechaBaja: null });
    expect(filas[2].fechaBaja).toBe('2026-11-30');
  });

  it('el Excel de REQ-012 NO se toma por listado de nóminas (sigue su lector)', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Hoja');
    ws.getRow(3).values = ['Empresa', 'Empleado - Código', 'Nombre empleado', 'Categoría', 'Fecha alta', 'DNI', 'Código sección', 'Código contrato', 'Fecha antigüedad', 'Dirección mail', 'EMPRESA', 'AREA/ZONA'];
    ws.getRow(4).values = ['TIENDA SUC.01 PRUEBA'];
    ws.getRow(5).values = [105, 1, 'PRUEBA, ANA', 'ENCARGADA', null, '00000001X', '01', 100, null, '', 'MAYUKA SLU', 'VALENCIA'];
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    expect(await esListadoPersonal(buf)).toBe(false);
    expect((await leerFichasDesdeBuffer(buf)).map((f) => f.grupo)).toEqual(['TIENDA SUC.01 PRUEBA']);
  });
});

describe('lector del catálogo de convenios', () => {
  it('lee código interno, nombre, REGCON y vigencia', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Hoja1');
    ws.getRow(1).values = ['Cód. Convenio', 'Vigencia', 'Convenio', 'Cód. Convenio Colectivo Antiguo', 'Cód. Convenio Colectivo'];
    ws.getRow(2).values = [1, d('2026-01-01'), 'COMERCIO CALZADO VALENCIA smi 26', '46000865011981', '46000865011981'];
    ws.getRow(3).values = [100, d('2025-01-01'), 'CONVENIO INDUSTRIA CALZADO smi26 ', '99000805011981', null];
    const filas = await leerConvenios(Buffer.from(await wb.xlsx.writeBuffer()));
    expect(filas).toEqual([
      { fila: 2, codigo: '1', nombre: 'COMERCIO CALZADO VALENCIA smi 26', regcon: '46000865011981', vigencia: '2026-01-01' },
      { fila: 3, codigo: '100', nombre: 'CONVENIO INDUSTRIA CALZADO smi26', regcon: '99000805011981', vigencia: '2025-01-01' },
    ]);
  });
});

