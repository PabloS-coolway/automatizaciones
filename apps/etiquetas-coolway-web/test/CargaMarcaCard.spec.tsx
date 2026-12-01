import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ImportBrandReportDto } from '@yorga/contracts';
import { CargaMarcaCard } from '../src/ui/components/CargaMarcaCard';

const importBrandCodes = vi.fn();
/**
 * Si tiene texto, la API «rechaza» con ese mensaje. Va fuera de vi.fn: con mockRejectedValue el test fallaba
 * con ese mismo error aunque la tarjeta lo captura y lo enseña (comprobado pintando el DOM).
 */
let falloApi = '';
vi.mock('../src/ui/composition', () => ({
  maestroGateway: {
    importBrandCodes: async (...a: unknown[]) => {
      if (falloApi) throw new Error(falloApi);
      return importBrandCodes(...a);
    },
  },
}));

const INFORME: ImportBrandReportDto = {
  marca: 'ULANKA',
  filasLeidas: 1125,
  altas: 1111,
  completadas: 0,
  correcciones: [],
  sinCambios: 0,
  noCargadas: [
    { fila: 1070, style: 'VEGA', color: 'BLU', ref: '1346716', size: '42', motivo: 'ean_repetido', detalle: '8433852682933 también en VEGA TUR 1396716' },
  ],
  avisosEan: [],
  totalMarca: 1111,
};

describe('CargaMarcaCard · AUTO-45', () => {
  beforeEach(() => {
    importBrandCodes.mockReset();
    falloApi = '';
  });

  it('no deja cargar sin elegir la marca y el fichero; luego llama con los dos y enseña el informe', async () => {
    importBrandCodes.mockResolvedValue(INFORME);
    const onCargado = vi.fn();
    const { container } = render(<CargaMarcaCard onCargado={onCargado} />);
    const user = userEvent.setup();

    const boton = screen.getByRole('button', { name: /cargar códigos/i });
    expect((boton as HTMLButtonElement).disabled).toBe(true);

    const fichero = new File(['x'], 'modelos_EAN13 Y UPC-81.xlsm');
    await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, fichero);
    expect((boton as HTMLButtonElement).disabled).toBe(true); // falta la marca: no se adivina

    await user.selectOptions(screen.getByLabelText('Marca'), 'ULANKA');
    expect((screen.getByRole('button', { name: /cargar códigos de ulanka/i }) as HTMLButtonElement).disabled).toBe(false);
    await user.click(screen.getByRole('button', { name: /cargar códigos de ulanka/i }));

    expect(importBrandCodes).toHaveBeenCalledWith('ULANKA', fichero);
    expect(await screen.findByText(/1\.?111 SKU de Ulanka en el maestro/)).toBeTruthy();
    expect(screen.getByText('EAN repetido en otro producto')).toBeTruthy();
    expect(screen.getByText('8433852682933 también en VEGA TUR 1396716')).toBeTruthy();
    expect(onCargado).toHaveBeenCalled();
  });

  it('si la API rechaza el Excel, enseña su mensaje', async () => {
    falloApi = 'El Excel no tiene las columnas REF, SIZE en la primera fila.';
    const { container } = render(<CargaMarcaCard onCargado={() => {}} />);
    const user = userEvent.setup();
    await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(['x'], 'B.81.xlsx'));
    await user.selectOptions(screen.getByLabelText('Marca'), 'MUSSE_CLOUD');
    await user.click(screen.getByRole('button', { name: /cargar códigos de musse&cloud/i }));
    await waitFor(() => expect(container.textContent).toContain('no tiene las columnas REF, SIZE'));
  });
});
