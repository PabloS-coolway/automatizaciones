import { MasterProvider } from '../src/application/ports/master-provider.port';
import { OrderReaderPort } from '../src/application/ports/order-reader.port';
import { GenerateLabelsUseCase } from '../src/application/use-cases/generate-labels.use-case';
import { MasterReference } from '../src/domain/model/reference';
import { PurchaseOrder } from '../src/domain/model/order';

const orders: Record<string, PurchaseOrder> = {
  'a.pdf': { orderNumber: '4603418', marca: 'COOLWAY', lines: [{ style: 'NILO', color: 'BRW', refSap: '76033980200S36', assortment: 'S36', boxes: 4 }] },
  'b.pdf': { orderNumber: '4603419', marca: 'COOLWAY', lines: [{ style: 'NILO', color: 'BRW', refSap: '76033980200S37', assortment: 'S37', boxes: 2 }] },
};
const master: MasterReference[] = [
  { style: 'NILO', color: 'BRW', ref: '7643398', size: '36', ean13: '8433852642814', upc: '843385236998', sku: '7643398-36' },
  { style: 'NILO', color: 'BRW', ref: '7643398', size: '37', ean13: '8433852642821', upc: '843385237001', sku: '7643398-37' },
];

describe('GenerateLabelsUseCase (puertos en memoria)', () => {
  const orderReader: OrderReaderPort = { read: async (src) => orders[src] };
  let masterLoads = 0;
  const masterProvider: MasterProvider = { load: async () => { masterLoads++; return master; } };
  const useCase = new GenerateLabelsUseCase(orderReader, masterProvider);

  it('procesa un pedido leyendo el maestro de la BD: reglas + cuadre + importado por', async () => {
    const [result] = await useCase.generate({ orderSources: ['a.pdf'], master: { kind: 'db' }, variant: 'UPC_EAN', importadoPor: 'VANYOR' });
    expect(result.orderNumber).toBe('4603418');
    expect(result.reconciliation.balanced).toBe(true);
    expect(result.rows[0]).toMatchObject({ ref: '7643398', qty: 4, ean13: '8433852642814', importadoPor: 'VANYOR' });
  });

  it('modo batch desde archivo: N pedidos cargando el maestro UNA sola vez', async () => {
    masterLoads = 0;
    const results = await useCase.generate({ orderSources: ['a.pdf', 'b.pdf'], master: { kind: 'file', path: 'm.xlsx' }, variant: 'EAN' });
    expect(results).toHaveLength(2);
    expect(results.map((r) => r.orderNumber)).toEqual(['4603418', '4603419']);
    expect(masterLoads).toBe(1); // maestro cargado una vez para todo el bloque
  });
});

describe('GenerateLabelsUseCase · AUTO-45 cada pedido busca solo en el maestro de su marca', () => {
  // Mismo modelo+color en dos marcas (caso extremo): si se mezclaran, el pedido de Ulanka cogería el EAN de Coolway.
  const porMarca: Record<string, MasterReference[]> = {
    COOLWAY: [{ style: 'DALI', color: 'PNK', ref: '7633525', size: '37', ean13: '8433852600017', sku: '7633525-37' }],
    ULANKA: [{ style: 'DALI', color: 'PNK', ref: '1338525', size: '37', ean13: '8433852682322', sku: '1338525-37' }],
    MUSSE_CLOUD: [],
  };
  const pedidos: Record<string, PurchaseOrder> = {
    'ulanka.pdf': { orderNumber: '4603728', marca: 'ULANKA', marcaLeida: 'Ulanka', lines: [{ style: 'DALI', color: 'PNK', refSap: '13025250000M37', assortment: 'M37', boxes: 1 }] },
    'mc.pdf': { orderNumber: '4603726', marca: 'MUSSE_CLOUD', marcaLeida: 'Musse & Cloud', lines: [{ style: 'MCDANZARIN', color: 'BLK', refSap: '13085320000M37', assortment: 'M37', boxes: 1 }] },
    'rara.pdf': { orderNumber: '4609999', marcaLeida: 'Otra', lines: [{ style: 'DALI', color: 'PNK', refSap: '13025250000M37', assortment: 'M37', boxes: 1 }] },
  };
  const cargas: (string | undefined)[] = [];
  const provider: MasterProvider = {
    load: async (src, marca) => {
      cargas.push(src.kind === 'db' ? marca : 'excel');
      return src.kind === 'db' ? porMarca[marca!] : [...porMarca.COOLWAY, ...porMarca.ULANKA];
    },
  };
  const uc = new GenerateLabelsUseCase({ read: async (s) => pedidos[s] }, provider);

  it('un pedido de Ulanka sale con los códigos de Ulanka, no con los de Coolway', async () => {
    const [r] = await uc.generate({ orderSources: ['ulanka.pdf'], master: { kind: 'db' }, variant: 'EAN' });
    expect(r.marca).toBe('ULANKA');
    expect(r.rows[0]).toMatchObject({ ref: '1338525', ean13: '8433852682322', qty: 6 });
  });

  it('un modelo sin filas en su marca sale como faltante (MCDANZARIN), sin tomar códigos de otra marca', async () => {
    const [r] = await uc.generate({ orderSources: ['mc.pdf'], master: { kind: 'db' }, variant: 'EAN' });
    expect(r.rows).toEqual([]);
    expect(r.missing).toEqual([expect.objectContaining({ style: 'MCDANZARIN', reason: 'no_master_row' })]);
  });

  it('carga el maestro de cada marca una sola vez aunque haya varios pedidos', async () => {
    cargas.length = 0;
    await uc.generate({ orderSources: ['ulanka.pdf', 'mc.pdf', 'ulanka.pdf'], master: { kind: 'db' }, variant: 'EAN' });
    expect(cargas).toEqual(['ULANKA', 'MUSSE_CLOUD']);
  });

  it('marca desconocida con el maestro de la BD: no genera ninguno y dice qué pedido y qué marca leyó', async () => {
    await expect(uc.generate({ orderSources: ['ulanka.pdf', 'rara.pdf'], master: { kind: 'db' }, variant: 'EAN' })).rejects.toThrow(
      /4609999.*«Otra»/,
    );
  });

  it('con un Excel subido no se filtra por marca (el usuario ha elegido ese maestro)', async () => {
    cargas.length = 0;
    const [r] = await uc.generate({ orderSources: ['rara.pdf'], master: { kind: 'file', path: 'm.xlsx' }, variant: 'EAN' });
    expect(cargas).toEqual(['excel']);
    expect(r.rows.length + r.missing.length).toBeGreaterThan(0);
  });
});
