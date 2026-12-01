import { Marca } from '@yorga/contracts';
import { ImportBrandCodesUseCase } from '../src/maestro/application/import-brand-codes.use-case';
import { BrandCodesFileReader, FilaConCodigos, ReferenceRepository } from '../src/maestro/application/ports';
import { FilaCodigosMarca } from '../src/maestro/domain/carga-marca';
import { MasterReference } from '../src/maestro/domain/codes';

/** Maestro en memoria con la misma semántica que el repo Prisma: upsert por (ref, talla) que no borra. */
function maestro(inicial: FilaConCodigos[] = []) {
  const filas = new Map(inicial.map((f) => [`${f.ref} ${f.size}`, { ...f }]));
  let escrituras = 0;
  const repo = {
    filasConCodigos: async () => [...filas.values()].map((f) => ({ ...f })),
    countMarca: async (m: Marca) => [...filas.values()].filter((f) => f.marca === m).length,
    upsertMarca: async (rows: MasterReference[], marca: Marca) => {
      for (const r of rows) {
        escrituras++;
        const k = `${r.ref} ${r.size}`;
        const a = filas.get(k);
        if (!a) filas.set(k, { ref: r.ref, size: r.size, style: r.style, color: r.color, marca, ean13: r.ean13 ?? null, upc: r.upc ?? null });
        else if (a.marca === marca)
          filas.set(k, { ...a, style: r.style, color: r.color, ean13: r.ean13 ?? a.ean13, upc: r.upc ?? a.upc });
      }
      return rows.length;
    },
  } as unknown as ReferenceRepository;
  return { repo, filas, escrituras: () => escrituras };
}

const excel = (filas: Omit<FilaCodigosMarca, 'fila'>[]): BrandCodesFileReader => ({
  read: async () => filas.map((f, i) => ({ fila: i + 2, ...f })),
});

const DALI_37 = { style: 'DALI', color: 'PNK', ref: '1338525', size: '37', ean: '8433852682322', upc: '843385262881' };
const DALI_38 = { style: 'DALI', color: 'PNK', ref: '1338525', size: '38', ean: '8433852682339', upc: '843385262898' };

describe('ImportBrandCodesUseCase · carga de códigos de una marca (AUTO-45)', () => {
  it('da de alta con la marca elegida y lo cuenta en el informe', async () => {
    const m = maestro();
    const informe = await new ImportBrandCodesUseCase(excel([DALI_37, DALI_38]), m.repo).execute({ source: 'x', marca: 'ULANKA' });

    expect(informe).toEqual(expect.objectContaining({ marca: 'ULANKA', filasLeidas: 2, altas: 2, completadas: 0, sinCambios: 0, totalMarca: 2 }));
    expect(m.filas.get('1338525 37')).toEqual(expect.objectContaining({ marca: 'ULANKA', ean13: '8433852682322', upc: '843385262881' }));
  });

  it('volver a subir el mismo Excel: 0 altas, 0 correcciones y no escribe nada', async () => {
    const m = maestro();
    const uc = new ImportBrandCodesUseCase(excel([DALI_37, DALI_38]), m.repo);
    await uc.execute({ source: 'x', marca: 'ULANKA' });
    const escriturasPrimera = m.escrituras();

    const otra = await uc.execute({ source: 'x', marca: 'ULANKA' });
    expect(otra).toEqual(expect.objectContaining({ altas: 0, completadas: 0, correcciones: [], sinCambios: 2 }));
    expect(m.escrituras()).toBe(escriturasPrimera);
  });

  it('un código distinto del que había se guarda y sale como corrección (antes → después)', async () => {
    const m = maestro([{ ref: '1338525', size: '37', style: 'DALI', color: 'PNK', marca: 'ULANKA', ean13: '8433852688614', upc: '843385262881' }]);
    const informe = await new ImportBrandCodesUseCase(excel([DALI_37]), m.repo).execute({ source: 'x', marca: 'ULANKA' });

    expect(informe.correcciones).toEqual([
      { style: 'DALI', color: 'PNK', ref: '1338525', size: '37', codigo: 'EAN', antes: '8433852688614', despues: '8433852682322' },
    ]);
    expect(m.filas.get('1338525 37')?.ean13).toBe('8433852682322');
  });

  it('una talla que gana un código que le faltaba cuenta como completada', async () => {
    const m = maestro([{ ref: '1338525', size: '37', style: 'DALI', color: 'PNK', marca: 'ULANKA', ean13: '8433852682322', upc: null }]);
    const informe = await new ImportBrandCodesUseCase(excel([DALI_37]), m.repo).execute({ source: 'x', marca: 'ULANKA' });
    expect(informe).toEqual(expect.objectContaining({ altas: 0, completadas: 1, correcciones: [] }));
    expect(m.filas.get('1338525 37')?.upc).toBe('843385262881');
  });

  it('no borra lo que no viene en el Excel', async () => {
    const m = maestro([{ ref: '1308464', size: '36', style: 'KARVA', color: 'BLK', marca: 'ULANKA', ean13: '8433852680014', upc: null }]);
    await new ImportBrandCodesUseCase(excel([DALI_37]), m.repo).execute({ source: 'x', marca: 'ULANKA' });
    expect(m.filas.has('1308464 36')).toBe(true);
    expect(m.filas.size).toBe(2);
  });

  it('una ref que ya es de Coolway no se toca y sale como «otra_marca» con su fila del Excel', async () => {
    const coolway = { ref: '1338525', size: '37', style: 'GOAL', color: 'NAV', marca: 'COOLWAY' as Marca, ean13: '8433852600017', upc: null };
    const m = maestro([coolway]);
    const informe = await new ImportBrandCodesUseCase(excel([DALI_37]), m.repo).execute({ source: 'x', marca: 'ULANKA' });

    expect(m.filas.get('1338525 37')).toEqual(coolway);
    expect(informe.noCargadas).toEqual([expect.objectContaining({ fila: 2, ref: '1338525', motivo: 'otra_marca', detalle: expect.stringContaining('Coolway') })]);
    expect(informe.altas).toBe(0);
  });

  it('avisa (sin rechazar) si un EAN cargado ya está en el maestro en otro producto', async () => {
    const m = maestro([{ ref: '7603298', size: '40', style: 'GOAL', color: 'RED', marca: 'COOLWAY', ean13: '8433852682322', upc: null }]);
    const informe = await new ImportBrandCodesUseCase(excel([DALI_37]), m.repo).execute({ source: 'x', marca: 'ULANKA' });
    expect(informe.altas).toBe(1);
    expect(informe.avisosEan).toEqual([
      expect.objectContaining({ ean13: '8433852682322', enMaestro: expect.objectContaining({ ref: '7603298', marca: 'COOLWAY' }) }),
    ]);
  });

  it('lo que no pasa la validación sale en el informe ordenado por fila', async () => {
    const m = maestro();
    const informe = await new ImportBrandCodesUseCase(
      excel([DALI_37, { style: 'MCDANZARIN', color: 'BLK', ref: '', size: '36', ean: '8433852669651' }]),
      m.repo,
    ).execute({ source: 'x', marca: 'MUSSE_CLOUD' });
    expect(informe.noCargadas).toEqual([expect.objectContaining({ fila: 3, motivo: 'sin_referencia' })]);
    expect(informe.altas).toBe(1);
  });
});
