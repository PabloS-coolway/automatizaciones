import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { EmployeeDto } from '@yorga/contracts';
import { ExportarRegistro } from '../src/ui/pages/personas/ExportarRegistro';
import { mesAnterior, opcionesRegistro } from '../src/domain/registro-horario';

// AUTO-51 · Descargar el registro horario legal desde el panel.

const emp = (id: number, over: Partial<EmployeeDto> = {}): EmployeeDto =>
  ({ id, fullName: `Persona ${id}`, active: true, center: 'Tienda A', centerId: 10, company: 'SOCIEDAD UNO', companyId: 1, ...over }) as EmployeeDto;

const listEmpleados = vi.fn();
const descargarRegistro = vi.fn();
vi.mock('../src/ui/composition', () => ({
  rrhhGateway: {
    listEmpleados: (...a: unknown[]) => listEmpleados(...a),
    descargarRegistro: (...a: unknown[]) => descargarRegistro(...a),
  },
}));

beforeEach(() => {
  listEmpleados.mockReset().mockResolvedValue([emp(1), emp(2, { active: false, center: 'Tienda B', centerId: 20, company: 'SOCIEDAD DOS', companyId: 2 })]);
  descargarRegistro.mockReset().mockResolvedValue('registro-horario_x.csv');
});

describe('ExportarRegistro · trabajador', () => {
  it('descarga su propio registro del mes anterior sin pedir ámbito', async () => {
    render(<ExportarRegistro modo="propio" />);
    expect(screen.queryByLabelText('Ámbito')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /descargar mi registro/i }));
    expect(descargarRegistro).toHaveBeenCalledWith(mesAnterior());
    expect(await screen.findByText(/descargado registro-horario_x.csv/i)).toBeTruthy();
    expect(listEmpleados).not.toHaveBeenCalled();
  });

  it('enseña el motivo si la API lo rechaza', async () => {
    descargarRegistro.mockRejectedValue(new Error('Como mucho 366 días por exportación (pediste 400).'));
    render(<ExportarRegistro modo="propio" />);
    await userEvent.click(screen.getByRole('button', { name: /descargar mi registro/i }));
    expect(await screen.findByText(/como mucho 366 días/i)).toBeTruthy();
  });
});

describe('ExportarRegistro · equipo', () => {
  it('RRHH elige una sociedad y descarga con su ámbito e id', async () => {
    render(<ExportarRegistro modo="equipo" gestiona />);
    await waitFor(() => expect(listEmpleados).toHaveBeenCalled());
    await userEvent.selectOptions(screen.getByLabelText('Ámbito'), 'empresa');
    await userEvent.selectOptions(await screen.findByLabelText('Sociedad'), 'SOCIEDAD DOS');
    await userEvent.click(screen.getByRole('button', { name: /descargar csv/i }));
    expect(descargarRegistro).toHaveBeenCalledWith({ ...mesAnterior(), ambito: 'empresa', id: 2 });
  });

  it('un encargado no tiene la opción de sociedad', async () => {
    render(<ExportarRegistro modo="equipo" />);
    await waitFor(() => expect(listEmpleados).toHaveBeenCalled());
    const ambitos = Array.from((screen.getByLabelText('Ámbito') as HTMLSelectElement).options).map((o) => o.value);
    expect(ambitos).toEqual(['empleado', 'centro']);
  });

  it('las bajas salen marcadas en la lista de personas', async () => {
    render(<ExportarRegistro modo="equipo" gestiona />);
    expect(await screen.findByRole('option', { name: 'Persona 2 (baja)' })).toBeTruthy();
  });
});

describe('registro-horario · dominio web', () => {
  it('mes anterior completo, también en enero', () => {
    expect(mesAnterior(new Date(2026, 11, 4))).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
    expect(mesAnterior(new Date(2027, 0, 15))).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' });
  });

  it('opciones sin duplicados ni vacíos', () => {
    const o = opcionesRegistro([emp(1), emp(3), emp(4, { centerId: null, center: null, companyId: null, company: null })]);
    expect(o.centro).toEqual([{ id: 10, nombre: 'Tienda A' }]);
    expect(o.empresa).toEqual([{ id: 1, nombre: 'SOCIEDAD UNO' }]);
    expect(o.empleado).toHaveLength(3);
  });
});
