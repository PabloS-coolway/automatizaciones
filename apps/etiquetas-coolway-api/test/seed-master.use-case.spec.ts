import { SeedMasterUseCase, findSharedEan13 } from '../src/maestro/application/seed-master.use-case';
import { Marca } from '@yorga/contracts';
import { MasterFileReader, ReferenceRepository, SeedFailure, SeedRow, SeedRowInput } from '../src/maestro/application/ports';

const fila = (p: Partial<SeedRow>): SeedRow => ({
  style: 'GOAL',
  color: 'RED',
  ref: '7603298',
  size: '40',
  sku: '7603298-40',
  ...p,
});

describe('findSharedEan13 · qué EAN repetido es un problema y cuál no', () => {
  it('NO avisa de la re-referenciación: mismo modelo+color con dos refs comparte código legítimamente', () => {
    // GOAL MIX se re-referenció en SAP (7643409 ↔ 7673119) y conserva su EAN. Es correcto.
    const filas = [
      fila({ style: 'GOAL', color: 'MIX', ref: '7673119', size: '36', ean13: '8433852502965' }),
      fila({ style: 'GOAL', color: 'MIX', ref: '7643409', size: '36', ean13: '8433852502965' }),
    ];
    expect(findSharedEan13(filas)).toEqual([]);
  });

  it('SÍ avisa cuando el mismo EAN está en PRODUCTOS distintos (en caja sería ambiguo)', () => {
    const filas = [
      fila({ style: 'BECKS', color: 'BUR', ref: '7693165', size: '36', ean13: '8433852544569' }),
      fila({ style: 'BECKS', color: 'RED', ref: '7653165', size: '36', ean13: '8433852544569' }),
    ];
    const avisos = findSharedEan13(filas);

    expect(avisos).toHaveLength(1);
    expect(avisos[0].ean13).toBe('8433852544569');
    expect(avisos[0].rows.map((r) => r.color)).toEqual(['BUR', 'RED']);
  });

  it('ignora las filas sin EAN (no se inventa nada: no son duplicados)', () => {
    const filas = [fila({ ean13: undefined }), fila({ ref: '8603810', ean13: undefined })];
    expect(findSharedEan13(filas)).toEqual([]);
  });

  it('un EAN usado una sola vez no es aviso', () => {
    expect(findSharedEan13([fila({ ean13: '8433852502965' })])).toEqual([]);
  });
});

describe('SeedMasterUseCase · carga del maestro', () => {
  const reader = (rows: SeedRowInput[]): MasterFileReader => ({ read: async () => rows });

  /** Repo en memoria: guarda todo salvo las refs que se le digan que rechace (p.ej. error de BD). */
  const repo = (
    rechaza: string[] = [],
    enBd: { ref: string; size: string; style: string; color: string; marca?: Marca }[] = [],
  ) => {
    const guardadas: SeedRow[] = [];
    const borradas: { ref: string; size: string }[] = [];
    let previas = 0;
    const r: ReferenceRepository = {
      count: async () => (guardadas.length ? guardadas.length : previas),
      upsertMany: async () => 0,
      allKeys: async () => enBd.map((f) => ({ marca: 'COOLWAY' as Marca, ...f })),
      filasConCodigos: async () => [],
      upsertMarca: async () => 0,
      countMarca: async () => 0,
      deleteMany: async (keys) => {
        borradas.push(...keys);
        return keys.length;
      },
      upsertManySeed: async (rows) => {
        const failures: SeedFailure[] = [];
        for (const row of rows) {
          if (rechaza.includes(row.ref)) {
            failures.push({ style: row.style, color: row.color, ref: row.ref, size: row.size, reason: 'rejected' });
          } else guardadas.push(row);
        }
        return { ok: guardadas.length, failures, colorWebProtegidas: 0 };
      },
      existingColorWebValues: async () => [],
      updateColorWebByRefColor: async () => ({ updated: 0, before: null }),
    };
    return { r, guardadas, borradas, setPrevias: (n: number) => (previas = n) };
  };

  it('compone el SKU cuando el Excel no lo trae (nunca se inventa un CÓDIGO, el SKU sí se calcula)', async () => {
    const { r, guardadas } = repo();
    await new SeedMasterUseCase(reader([{ style: 'GOAL', color: 'RED', ref: '7603298', size: '40' }]), r).execute({
      source: 'x.xlsx',
    });
    expect(guardadas[0].sku).toBeTruthy();
  });

  it('un EAN13 con formato inválido se guarda VACÍO (no se inventa el código)', async () => {
    const { r, guardadas } = repo();
    await new SeedMasterUseCase(
      // "ice green" es un caso real del maestro: una celda desplazada.
      reader([{ style: 'DUCK', color: 'KAK', ref: '8663596', size: '46', ean13: 'ice green', upc: '12345' }]),
      r,
    ).execute({ source: 'x.xlsx' });

    expect(guardadas[0].ean13).toBeUndefined();
    expect(guardadas[0].upc).toBeUndefined(); // UPC de 5 dígitos: tampoco es válido
  });

  it('ignora las filas sin modelo/color/ref/talla y lo refleja en el informe', async () => {
    const { r } = repo();
    const informe = await new SeedMasterUseCase(
      reader([
        { style: 'GOAL', color: 'RED', ref: '7603298', size: '40' },
        { style: '', color: 'RED', ref: '7603298', size: '41' }, // sin modelo → fuera
      ]),
      r,
    ).execute({ source: 'x.xlsx' });

    expect(informe.rows).toBe(2);
    expect(informe.valid).toBe(1);
  });

  it('una fila rechazada por la BD no tumba el resto, y se reporta', async () => {
    const { r } = repo(['8603810']);
    const informe = await new SeedMasterUseCase(
      reader([
        { style: 'GOAL', color: 'RED', ref: '7603298', size: '40' },
        { style: 'GOAL', color: 'BLU', ref: '8603810', size: '41' },
      ]),
      r,
    ).execute({ source: 'x.xlsx' });

    expect(informe.upserted).toBe(1);
    expect(informe.failed).toBe(1);
    expect(informe.issues[0].ref).toBe('8603810');
  });

  it('EL CASO REAL: corregir una talla borra la fila vieja y lo REPORTA', async () => {
    // Silvia cambió el SIZE de la mochila de 35 → U. La corregida es una fila nueva; la vieja se
    // quedaba y GANABA al generar (ambas con talla SAP C01), así que la etiqueta seguía diciendo "35".
    const { r, borradas } = repo([], [
      { ref: '308280', size: 'U', style: 'BACKPACK', color: 'BLK' },
      { ref: '308280', size: '35', style: 'BACKPACK', color: 'BLK' }, // la vieja
    ]);
    const informe = await new SeedMasterUseCase(
      reader([{ style: 'BACKPACK', color: 'BLK', ref: '308280', size: 'U', tallaSap: 'C01', tallaTiendas: '35' }]),
      r,
    ).execute({ source: 'x.xlsx' });

    expect(borradas).toEqual([{ ref: '308280', size: '35' }]);
    expect(informe.removed).toEqual([{ style: 'BACKPACK', color: 'BLK', ref: '308280', size: '35' }]);
  });

  it('AUTO-45 · la limpieza de huérfanas NO borra filas de otra marca aunque compartan modelo+color', async () => {
    // Si una fila de Ulanka coincidiera en modelo+color con un producto del Excel de Coolway, la limpieza
    // la vería "huérfana" (no viene en el Excel) y la borraría. Solo se consideran filas de Coolway.
    const { r, borradas } = repo([], [
      { ref: '1338525', size: '37', style: 'DALI', color: 'PNK', marca: 'ULANKA' },
      { ref: '7603298', size: '41', style: 'DALI', color: 'PNK' }, // Coolway, de verdad huérfana
    ]);
    const informe = await new SeedMasterUseCase(
      reader([{ style: 'DALI', color: 'PNK', ref: '7603298', size: '40' }]),
      r,
    ).execute({ source: 'x.xlsx' });

    expect(borradas).toEqual([{ ref: '7603298', size: '41' }]);
    expect(informe.removed.map((f) => f.ref)).toEqual(['7603298']);
  });

  it('AUTO-45 · una ref que ya es de otra marca no se toca y se reporta como «otra_marca»', async () => {
    const { r, guardadas } = repo([], [{ ref: '1338525', size: '37', style: 'DALI', color: 'PNK', marca: 'ULANKA' }]);
    const informe = await new SeedMasterUseCase(
      reader([
        { style: 'DALI', color: 'PNK', ref: '1338525', size: '37', ean13: '8433852682322' },
        { style: 'GOAL', color: 'RED', ref: '7603298', size: '40' },
      ]),
      r,
    ).execute({ source: 'x.xlsx' });

    expect(guardadas.map((g) => g.ref)).toEqual(['7603298']);
    expect(informe.issues).toEqual([
      expect.objectContaining({ ref: '1338525', size: '37', reason: 'otra_marca', detail: expect.stringContaining('Ulanka') }),
    ]);
    expect(informe.failed).toBe(1);
  });

  it('NO borra nada de un producto que el Excel no trae (la salvaguarda de GOAL)', async () => {
    const { r, borradas } = repo([], [{ ref: '7603298', size: '40', style: 'GOAL', color: 'RED' }]);
    const informe = await new SeedMasterUseCase(
      reader([{ style: 'BACKPACK', color: 'BLK', ref: '308280', size: 'U' }]),
      r,
    ).execute({ source: 'x.xlsx' });

    expect(borradas).toEqual([]);
    expect(informe.removed).toEqual([]);
  });

  it('REQ-009 · el informe reporta cuántas filas conservaron su color web editado a mano', async () => {
    // El repo protege esas filas (no se pisan); el use-case sólo debe TRASLADARLO al informe, sin ocultarlo.
    const r: ReferenceRepository = {
      count: async () => 1,
      upsertMany: async () => 0,
      allKeys: async () => [],
      filasConCodigos: async () => [],
      upsertMarca: async () => 0,
      countMarca: async () => 0,
      deleteMany: async () => 0,
      upsertManySeed: async () => ({ ok: 1, failures: [], colorWebProtegidas: 2 }),
      existingColorWebValues: async () => [],
      updateColorWebByRefColor: async () => ({ updated: 0, before: null }),
    };
    const informe = await new SeedMasterUseCase(
      reader([{ style: 'GOAL', color: 'RED', ref: '7603298', size: '40', colorNameWeb: 'DEL EXCEL' }]),
      r,
    ).execute({ source: 'x.xlsx' });

    expect(informe.colorWebProtegidas).toBe(2);
  });

  it('el informe incluye los avisos de EAN compartido entre productos distintos', async () => {
    const { r } = repo();
    const informe = await new SeedMasterUseCase(
      reader([
        { style: 'BECKS', color: 'BUR', ref: '7693165', size: '36', ean13: '8433852544569' },
        { style: 'BECKS', color: 'RED', ref: '7653165', size: '36', ean13: '8433852544569' },
      ]),
      r,
    ).execute({ source: 'x.xlsx' });

    // Entran las dos filas (el EAN repetido ya no rechaza)…
    expect(informe.upserted).toBe(2);
    expect(informe.failed).toBe(0);
    // …pero se avisa, para que se corrija en origen.
    expect(informe.sharedEan13).toHaveLength(1);
    expect(informe.sharedEan13[0].ean13).toBe('8433852544569');
  });
});
