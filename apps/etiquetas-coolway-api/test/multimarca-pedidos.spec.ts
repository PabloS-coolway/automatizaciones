import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseBrandText, parseSapOrderText } from '../src/infrastructure/pdf/sap-order-parser';
import { assortmentTotalPairs, expandAssortment } from '../src/domain/services/assortment-catalog';
import { marcaDesdeTexto } from '../src/domain/services/marca';

const fixture = (n: string) => readFileSync(join(__dirname, 'fixtures', `${n}.layout.txt`), 'utf8');

/** Pares del pedido según NUESTRO parser + catálogo de surtidos (lo que luego tiene que cuadrar). */
const paresCalculados = (n: string) =>
  parseSapOrderText(fixture(n)).lines.reduce((s, l) => s + l.boxes * assortmentTotalPairs(l.assortment), 0);

describe('AUTO-45 · marca del pedido (cabecera BRAND del PDF)', () => {
  it.each([
    ['4603418', 'COOLWAY', 'Coolway'],
    ['4603663', 'COOLWAY', 'Coolway'],
    ['4603728', 'ULANKA', 'Ulanka'],
    ['4603719', 'MUSSE_CLOUD', 'Musse & Cloud'],
    ['4603726', 'MUSSE_CLOUD', 'Musse & Cloud'],
  ])('pedido %s → %s', (n, marca, leida) => {
    const order = parseSapOrderText(fixture(n));
    expect(order.marca).toBe(marca);
    expect(order.marcaLeida).toBe(leida);
  });

  it('sin cabecera BRAND no se inventa la marca', () => {
    const order = parseSapOrderText('PEDIDO SIN CABECERA\n  1 GOAL  GOAL ROJO  RED  2  S36  1  35/42\n');
    expect(order.marca).toBeUndefined();
    expect(parseBrandText(['nada'])).toBeUndefined();
  });

  it('normaliza el texto: mayúsculas, espacios y «&» no importan; lo desconocido es undefined', () => {
    expect(marcaDesdeTexto('MUSSE&CLOUD')).toBe('MUSSE_CLOUD');
    expect(marcaDesdeTexto(' ulanka ')).toBe('ULANKA');
    expect(marcaDesdeTexto('Otra marca')).toBeUndefined();
    expect(marcaDesdeTexto(undefined)).toBeUndefined();
  });
});

describe('AUTO-45 · surtidos de curva de Ulanka y Musse&Cloud', () => {
  it('00F, 00G y 0NY con su composición', () => {
    expect(expandAssortment('F').pairs).toEqual({ '36': 1, '37': 1, '38': 1, '39': 1, '40': 1 });
    expect(expandAssortment('G').pairs).toEqual({ '37': 1, '38': 1, '39': 1, '40': 1, '41': 1 });
    expect(expandAssortment('NY').pairs).toEqual({ '36': 1, '37': 3, '38': 5, '39': 4, '40': 2, '41': 1 });
    expect(assortmentTotalPairs('NY')).toBe(16);
  });

  it.each([
    ['4603719', 697, 3704], // Musse&Cloud: MCTRINITY + BERLY
    ['4603726', 889, 4857], // Musse&Cloud
    ['4603728', undefined, 3480], // Ulanka (curvas 0NY, 00F, 00G, 00L, 00M, 00N)
  ])('el pedido %s cuadra con el pie del PDF', (n, cajas, pares) => {
    const order = parseSapOrderText(fixture(n));
    expect(order.declared?.pairs).toBe(pares);
    if (cajas) expect(order.declared?.boxes).toBe(cajas);
    expect(order.lines.reduce((s, l) => s + l.boxes, 0)).toBe(order.declared?.boxes);
    expect(paresCalculados(n)).toBe(pares);
  });
});
