import { join } from 'node:path';
import { FilaCodigosMarca, validarCargaMarca } from '../src/maestro/domain/carga-marca';
import {
  ExcelBrandCodesReader,
  ExcelCodigosMarcaInvalidoError,
  localizarColumnasCodigosMarca,
} from '../src/maestro/infrastructure/excel-brand-codes-reader';

const MUESTRAS = join(__dirname, '../../../docs/requerimientos/validaciones/01-12-2026');
const ULANKA = join(MUESTRAS, 'ulanka/modelos_EAN13 Y UPC-81.xlsm');
const MUSSE = join(MUESTRAS, 'musse-cloud/modelos_EAN13-62.xlsm');

let n = 1;
const f = (p: Partial<FilaCodigosMarca>): FilaCodigosMarca => ({
  fila: ++n,
  style: 'DALI',
  color: 'PNK',
  ref: '1338525',
  size: '37',
  ean: '8433852682322',
  upc: '843385262881',
  ...p,
});

describe('validarCargaMarca · qué entra del Excel de códigos de una marca (AUTO-45)', () => {
  it('una fila completa entra con sus dos códigos y su SKU', () => {
    const { validas, noCargadas } = validarCargaMarca([f({})]);
    expect(noCargadas).toEqual([]);
    expect(validas).toEqual([
      { style: 'DALI', color: 'PNK', ref: '1338525', size: '37', sku: '1338525-37', ean13: '8433852682322', upc: '843385262881' },
    ]);
  });

  it('un código que FALTA no impide cargar el otro (JULIETA YEL solo UPC; KARVA PIS solo EAN)', () => {
    const { validas, noCargadas } = validarCargaMarca([
      f({ style: 'JULIETA', color: 'YEL', ref: '1393485', size: '36', ean: undefined, upc: '843385270572' }),
      f({ style: 'KARVA', color: 'PIS', ref: '1368460', size: '36', ean: '8433852680007', upc: undefined }),
    ]);
    expect(noCargadas).toEqual([]);
    expect(validas[0]).toEqual(expect.objectContaining({ ref: '1393485', upc: '843385270572' }));
    expect(validas[0].ean13).toBeUndefined();
    expect(validas[1].upc).toBeUndefined();
  });

  it('una fila sin referencia no entra y se reporta (MCDANZARIN en el Excel de Musse&Cloud)', () => {
    const { validas, noCargadas } = validarCargaMarca([f({ style: 'MCDANZARIN', color: 'BLK', ref: '', ean: '8433852669651', upc: undefined })]);
    expect(validas).toEqual([]);
    expect(noCargadas).toEqual([expect.objectContaining({ style: 'MCDANZARIN', motivo: 'sin_referencia' })]);
  });

  it('el mismo EAN en dos productos (VEGA BLU y TUR, talla 42) no se carga en ninguno', () => {
    const { validas, noCargadas } = validarCargaMarca([
      f({ style: 'VEGA', color: 'BLU', ref: '1346716', size: '42', ean: '8433852682933', upc: undefined }),
      f({ style: 'VEGA', color: 'TUR', ref: '1396716', size: '42', ean: '8433852682933', upc: undefined }),
    ]);
    expect(validas).toEqual([]);
    expect(noCargadas.map((x) => [x.ref, x.motivo])).toEqual([
      ['1346716', 'ean_repetido'],
      ['1396716', 'ean_repetido'],
    ]);
    expect(noCargadas[0].detalle).toContain('VEGA TUR 1396716');
  });

  it('el mismo UPC en dos productos (HALO FUX y LIL): se quita el UPC y los EAN sí entran', () => {
    const { validas, noCargadas } = validarCargaMarca([
      f({ style: 'HALO', color: 'FUX', ref: '1378528', size: '36', ean: '8433852683800', upc: '843385264300' }),
      f({ style: 'HALO', color: 'LIL', ref: '1388529', size: '36', ean: '8433852683817', upc: '843385264300' }),
    ]);
    expect(validas.map((v) => [v.ref, v.ean13, v.upc])).toEqual([
      ['1378528', '8433852683800', undefined],
      ['1388529', '8433852683817', undefined],
    ]);
    expect(noCargadas.map((x) => x.motivo)).toEqual(['upc_repetido', 'upc_repetido']);
  });

  it('el mismo modelo+color con dos referencias (re-referenciado) SÍ puede compartir EAN', () => {
    const { validas, noCargadas } = validarCargaMarca([
      f({ ref: '1338525', ean: '8433852682322', upc: undefined }),
      f({ ref: '1338599', ean: '8433852682322', upc: undefined }),
    ]);
    expect(noCargadas).toEqual([]);
    expect(validas).toHaveLength(2);
  });

  it('un código con formato inválido no se carga y se reporta; la fila entra con el otro', () => {
    const { validas, noCargadas } = validarCargaMarca([f({ ean: '84338526823', upc: '843385262881' })]);
    expect(validas[0].ean13).toBeUndefined();
    expect(validas[0].upc).toBe('843385262881');
    expect(noCargadas).toEqual([expect.objectContaining({ motivo: 'ean_invalido', detalle: '84338526823' })]);
  });

  it('una fila sin ningún código válido no entra', () => {
    const { validas, noCargadas } = validarCargaMarca([f({ ean: undefined, upc: undefined })]);
    expect(validas).toEqual([]);
    expect(noCargadas).toEqual([expect.objectContaining({ motivo: 'sin_codigo_valido' })]);
  });

  it('la misma ref+talla dos veces: si es idéntica entra una; si los códigos difieren, ninguna', () => {
    expect(validarCargaMarca([f({}), f({})]).validas).toHaveLength(1);
    const r = validarCargaMarca([f({}), f({ ean: '8433852688614' })]);
    expect(r.validas).toEqual([]);
    expect(r.noCargadas.map((x) => x.motivo)).toEqual(['talla_repetida', 'talla_repetida']);
  });
});

describe('ExcelBrandCodesReader · los Excel reales de Silvia (1-dic-2026)', () => {
  it('cabeceras: acepta «REF.» y STYLE, y exige al menos EAN o UPC', () => {
    expect(localizarColumnasCodigosMarca([undefined, 'STYLE', 'COLOR', 'REF.', 'SIZE', 'EAN'])).toEqual({
      style: 1,
      color: 2,
      ref: 3,
      size: 4,
      ean: 5,
      upc: 0,
    });
    expect(() => localizarColumnasCodigosMarca([undefined, 'STYLE', 'COLOR', 'REF.', 'SIZE'])).toThrow(ExcelCodigosMarcaInvalidoError);
  });

  it('Ulanka (MODELO, COLOR, REF, SIZE, EAN, UPC): lee las 1.125 filas con sus dos códigos', async () => {
    const filas = await new ExcelBrandCodesReader().read(ULANKA);
    expect(filas).toHaveLength(1125);
    expect(filas.find((x) => x.ref === '1338525' && x.size === '37')).toEqual(
      expect.objectContaining({ style: 'DALI', color: 'PNK', ean: '8433852682322', upc: '843385262881' }),
    );
    const julieta = filas.find((x) => x.ref === '1393485' && x.size === '36');
    expect(julieta?.ean).toBeUndefined();
    expect(julieta?.upc).toBe('843385270572');
  });

  it('Musse&Cloud (STYLE, COLOR, REF., SIZE, EAN, sin UPC): devuelve también las filas sin referencia', async () => {
    const filas = await new ExcelBrandCodesReader().read(MUSSE);
    expect(filas).toHaveLength(975);
    expect(filas.every((x) => x.upc === undefined)).toBe(true);
    const sinRef = filas.filter((x) => !x.ref);
    expect(sinRef.length).toBeGreaterThan(0);
    expect(new Set(sinRef.map((x) => x.style))).toEqual(new Set(['MCDANZARIN']));
  });

  it('Ulanka entero por la validación: VEGA BLU/TUR 42 fuera; JULIETA YEL entra solo con UPC', async () => {
    const { validas, noCargadas } = validarCargaMarca(await new ExcelBrandCodesReader().read(ULANKA));
    const vega = noCargadas.filter((x) => x.style === 'VEGA' && x.size === '42');
    expect(vega.map((x) => x.motivo).sort()).toEqual(['ean_repetido', 'ean_repetido', 'upc_repetido', 'upc_repetido']);
    expect(validas.find((v) => v.ref === '1346716' && v.size === '42')).toBeUndefined();
    expect(validas.find((v) => v.ref === '1393485' && v.size === '36')).toEqual(expect.objectContaining({ upc: '843385270572' }));
    // Ningún código repetido entre productos llega al maestro.
    const porEan = new Map<string, Set<string>>();
    for (const v of validas) if (v.ean13) porEan.set(v.ean13, (porEan.get(v.ean13) ?? new Set()).add(`${v.style}|${v.color}`));
    expect([...porEan.values()].every((s) => s.size === 1)).toBe(true);
  });
});

describe('validarCargaMarca · caso real del Excel de Ulanka', () => {
  it('KALITA PNK y KALITA PUR con la MISMA referencia 1438160 y distinto EAN: ninguna entra y se dice por qué', () => {
    const { validas, noCargadas } = validarCargaMarca([
      { fila: 580, style: 'KALITA', color: 'PNK', ref: '1438160', size: '36', ean: '8433852679582', upc: '843385260146' },
      { fila: 587, style: 'KALITA', color: 'PUR', ref: '1438160', size: '36', ean: '8433852690013' },
    ]);
    expect(validas).toEqual([]);
    expect(noCargadas.map((x) => x.motivo)).toEqual(['talla_repetida', 'talla_repetida']);
    expect(noCargadas[0].detalle).toBe('Filas 580, 587 (KALITA PNK, KALITA PUR)');
  });
});
