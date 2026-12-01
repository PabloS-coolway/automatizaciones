import { ImportMasterUseCase } from '../src/maestro/application/import-master.use-case';
import { CodesFileReader, FilaConMarca, ReferenceRepository } from '../src/maestro/application/ports';
import { MasterReference } from '../src/maestro/domain/codes';

/** AUTO-45 · La carga EAN.xlsm + UPC.xlsm es de Coolway: no puede tocar una ref que ya es de otra marca. */
describe('ImportMasterUseCase · carga EAN + UPC de Coolway', () => {
  const reader: CodesFileReader = {
    read: async (_src, col) =>
      col === 'EAN'
        ? [
            { style: 'GOAL', color: 'NAV', ref: '8643956', size: '40', code: '8433852600017' },
            { style: 'DALI', color: 'PNK', ref: '1338525', size: '37', code: '8433852682322' },
          ]
        : [
            { style: 'GOAL', color: 'NAV', ref: '8643956', size: '40', code: '843385260001' },
            { style: 'DALI', color: 'PNK', ref: '1338525', size: '37', code: '843385268232' },
          ],
  };

  const repo = (enBd: FilaConMarca[]) => {
    const guardadas: MasterReference[] = [];
    const r = {
      count: async () => guardadas.length,
      allKeys: async () => enBd,
      upsertMany: async (refs: MasterReference[]) => {
        guardadas.push(...refs);
        return refs.length;
      },
    } as unknown as ReferenceRepository;
    return { r, guardadas };
  };

  it('una ref que ya es de Ulanka no se guarda y se reporta como «otra_marca»', async () => {
    const { r, guardadas } = repo([{ ref: '1338525', size: '37', style: 'DALI', color: 'PNK', marca: 'ULANKA' }]);
    const informe = await new ImportMasterUseCase(reader, r).execute({ eanSource: 'e', upcSource: 'u' });

    expect(guardadas.map((g) => g.ref)).toEqual(['8643956']);
    expect(informe.issues).toContainEqual(expect.objectContaining({ ref: '1338525', size: '37', reason: 'otra_marca' }));
    expect(informe.skipped).toBe(1);
  });

  it('sin filas de otra marca, guarda todo como siempre', async () => {
    const { r, guardadas } = repo([]);
    await new ImportMasterUseCase(reader, r).execute({ eanSource: 'e', upcSource: 'u' });
    expect(guardadas).toHaveLength(2);
  });
});
