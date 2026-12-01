import { MasterReference } from '../src/domain/model/reference';
import { PurchaseOrder } from '../src/domain/model/order';
import { buildLabels } from '../src/domain/services/label-builder';
import { MasterIndex } from '../src/domain/services/master-index';
import { reconcile } from '../src/domain/services/reconciliation';

/**
 * AUTO-44 · Productos re-referenciados en SAP: el maestro guarda la referencia vieja y la nueva para el
 * mismo modelo, color, talla y género. Silvia (17-nov-2026, pedido 4603663): GOAL NAV salió con 8643602
 * (vieja) en 42, 43 y 45 y con 8643956 (nueva) en el resto; GOAL ROS con 7633551 (nueva) solo en 38 y 39.
 * Causa: el índice no miraba la referencia del pedido y elegía por número de códigos u orden de entrada.
 */
const fila = (style: string, color: string, ref: string, size: string, ean13?: string, upc?: string): MasterReference => ({
  style, color, ref, size, ean13, upc, sku: `${ref}-${size}`,
});

const TALLAS_NAV = ['40', '41', '42', '43', '44', '45', '46'];
const TALLAS_ROS = ['36', '37', '38', '39', '40', '41'];

// La vieja ENTRA PRIMERO, como en la base real (se cargó antes).
const NAV_VIEJA = TALLAS_NAV.map((t) => fila('GOAL', 'NAV', '8643602', t, `E602-${t}`, `U602-${t}`));
const NAV_NUEVA = TALLAS_NAV.map((t) => fila('GOAL', 'NAV', '8643956', t, `E956-${t}`, `U956-${t}`));
const ROS_VIEJA = TALLAS_ROS.map((t) => fila('GOAL', 'ROS', '7633403', t, `E403-${t}`, `U403-${t}`));
const ROS_NUEVA = TALLAS_ROS.map((t) => fila('GOAL', 'ROS', '7633551', t, `E551-${t}`, `U551-${t}`));

// En la base real, unas tallas de la vieja tenían un código más que la nueva (y por eso ganaba la vieja).
// Se reproduce quitando el UPC de la nueva en 42, 43 y 45 (NAV) y en 36, 37, 40 y 41 (ROS).
const sinUpc = (rows: MasterReference[], tallas: string[]) =>
  rows.map((r) => (tallas.includes(r.size) ? { ...r, upc: undefined } : r));

const MAESTRO = new MasterIndex([
  ...NAV_VIEJA,
  ...sinUpc(NAV_NUEVA, ['42', '43', '45']),
  ...ROS_VIEJA,
  ...sinUpc(ROS_NUEVA, ['36', '37', '40', '41']),
]);

const pedido = (style: string, color: string, refSapBase: string, tallas: string[]): PurchaseOrder => ({
  orderNumber: '4603663',
  lines: tallas.map((t) => ({ style, color, refSap: `${refSapBase}M${t}`, assortment: `M${t}`, boxes: 1 })),
});

describe('AUTO-44 · la referencia del pedido decide entre referencias del mismo producto', () => {
  it('GOAL NAV con la ref nueva (SAP 8603956…) sale con 8643956 en TODAS las tallas', () => {
    const { rows } = buildLabels(pedido('GOAL', 'NAV', '86039560460', TALLAS_NAV), MAESTRO, 'EAN');
    expect(rows.map((r) => r.ref)).toEqual(TALLAS_NAV.map(() => '8643956'));
    expect(rows.map((r) => r.ean13)).toEqual(TALLAS_NAV.map((t) => `E956-${t}`));
    expect(rows.map((r) => r.sku)).toEqual(TALLAS_NAV.map((t) => `8643956-${t}`));
  });

  it('GOAL ROS con la ref nueva (SAP 7603551…) sale con 7633551 en TODAS las tallas', () => {
    const { rows } = buildLabels(pedido('GOAL', 'ROS', '76035510812', TALLAS_ROS), MAESTRO, 'EAN');
    expect(rows.map((r) => r.ref)).toEqual(TALLAS_ROS.map(() => '7633551'));
  });

  it('un pedido antiguo con la ref vieja (SAP 8603602…) sigue saliendo con la vieja', () => {
    const { rows } = buildLabels(pedido('GOAL', 'NAV', '86036020460', TALLAS_NAV), MAESTRO, 'EAN');
    expect(rows.map((r) => r.ref)).toEqual(TALLAS_NAV.map(() => '8643602'));
  });

  it('a la ref del pedido le falta el UPC: sale como faltante, sin el UPC de la ref vieja', () => {
    const { rows, missing } = buildLabels(pedido('GOAL', 'NAV', '86039560460', ['42']), MAESTRO, 'UPC_EAN');
    expect(rows[0]).toMatchObject({ ref: '8643956', ean13: 'E956-42' });
    expect(rows[0].upc).toBeUndefined();
    expect(missing).toEqual([expect.objectContaining({ ref: '8643956', size: '42', reason: 'missing_upc' })]);
  });

  it('a la ref del pedido le falta el EAN13: sale como faltante, sin el EAN de la ref vieja', () => {
    const maestro = new MasterIndex([
      fila('GOAL', 'NAV', '8643602', '44', 'E602-44', 'U602-44'),
      fila('GOAL', 'NAV', '8643956', '44', undefined, 'U956-44'),
    ]);
    const { rows, missing } = buildLabels(pedido('GOAL', 'NAV', '86039560460', ['44']), maestro, 'EAN');
    expect(rows[0].ref).toBe('8643956');
    expect(rows[0].ean13).toBeUndefined();
    expect(missing).toEqual([expect.objectContaining({ ref: '8643956', size: '44', reason: 'missing_ean13' })]);
  });

  it('si ninguna ref coincide con la del pedido (BARESI FUX, la 42 vive en otra ref), sale como hoy', () => {
    const maestro = new MasterIndex([
      fila('BARESI', 'FUX', '7693164', '41', 'E164-41'),
      fila('BARESI', 'FUX', '7693169', '42', 'E169-42'),
    ]);
    const order = pedido('BARESI', 'FUX', '76031640000', ['41', '42']);
    const { rows, missing } = buildLabels(order, maestro, 'EAN');
    expect(missing).toHaveLength(0);
    expect(rows.map((r) => [r.size, r.ref])).toEqual([['41', '7693164'], ['42', '7693169']]);
    expect(reconcile(order, rows)).toMatchObject({ balanced: true });
  });

  it('el respaldo de UPC entre géneros (RN-05) se mantiene', () => {
    const maestro = new MasterIndex([
      fila('NILO', 'BRW', '7643398', '40', 'E76-40', undefined),
      fila('NILO', 'BRW', '8643808', '40', 'E86-40', 'U-COMPARTIDO'),
    ]);
    const { rows } = buildLabels(pedido('NILO', 'BRW', '76033980200', ['40']), maestro, 'UPC_EAN');
    expect(rows[0]).toMatchObject({ ref: '7643398', upc: 'U-COMPARTIDO' });
  });
});
