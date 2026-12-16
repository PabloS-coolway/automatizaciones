import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CompanyDto, EmployeeDto } from '@yorga/contracts';
import { ExportarRegistro } from '../src/ui/pages/personas/ExportarRegistro';
import { mesAnterior, opcionesRegistro } from '../src/domain/registro-horario';

// AUTO-51 · Descargar el registro horario legal desde el panel.

const emp = (id: number, over: Partial<EmployeeDto> = {}): EmployeeDto =>
  ({ id, fullName: `Persona ${id}`, active: true, center: 'Tienda A', centerId: 10, company: 'SOCIEDAD UNO', companyId: 1, ...over }) as EmployeeDto;

const emps = (over: Partial<CompanyDto>): CompanyDto => ({ id: 1, code: '12', name: 'YORGA, S.A.U', cif: 'A46048799', registraHorario: true, employees: 5, ...over });
const EMPRESAS = [emps({}), emps({ id: 2, code: '120' }), emps({ id: 3, code: '97', name: 'MOOMAI, S.L.', cif: 'B98790447', registraHorario: false })];
const listEmpresas = vi.fn();
const listEmpleados = vi.fn();
const descargarRegistro = vi.fn();
vi.mock('../src/ui/composition', () => ({
  rrhhGateway: {
    listEmpleados: (...a: unknown[]) => listEmpleados(...a),
    listEmpresas: () => listEmpresas(),
    descargarRegistro: (...a: unknown[]) => descargarRegistro(...a),
  },
}));

beforeEach(() => {
  listEmpleados.mockReset().mockResolvedValue([emp(1), emp(2, { active: false, center: 'Tienda B', centerId: 20, company: 'SOCIEDAD DOS', companyId: 2 })]);
  listEmpresas.mockReset().mockResolvedValue(EMPRESAS);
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
  it('RRHH elige una sociedad y descarga todos sus códigos por el CIF', async () => {
    render(<ExportarRegistro modo="equipo" gestiona />);
    await userEvent.selectOptions(screen.getByLabelText('Ámbito'), 'sociedad');
    await userEvent.selectOptions(await screen.findByLabelText('Sociedad (CIF)'), await screen.findByRole('option', { name: 'YORGA, S.A.U · A46048799 (2 códigos)' }));
    expect(screen.queryByRole('option', { name: /MOOMAI/ })).toBeNull();
    expect(screen.queryByText(/empresas sin CIF/i)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /descargar csv/i }));
    expect(descargarRegistro).toHaveBeenCalledWith({ ...mesAnterior(), ambito: 'sociedad', cif: 'A46048799' });
  });

  it('avisa de las empresas con gente y sin CIF', async () => {
    listEmpresas.mockResolvedValue([...EMPRESAS, emps({ id: 9, code: '300', name: 'NUEVA, S.L.', cif: null }), emps({ id: 10, code: '301', name: 'VACIA, S.L.', cif: null, employees: 0 })]);
    render(<ExportarRegistro modo="equipo" gestiona />);
    await userEvent.selectOptions(screen.getByLabelText('Ámbito'), 'sociedad');
    const aviso = await screen.findByText(/empresas sin CIF/i);
    expect(aviso.textContent).toContain('NUEVA, S.L. · 300');
    expect(aviso.textContent).not.toContain('VACIA');
  });

  it('RRHH elige un código de empresa y descarga con su ámbito e id', async () => {
    render(<ExportarRegistro modo="equipo" gestiona />);
    await waitFor(() => expect(listEmpleados).toHaveBeenCalled());
    await userEvent.selectOptions(screen.getByLabelText('Ámbito'), 'empresa');
    await userEvent.selectOptions(await screen.findByLabelText('Código de empresa'), await screen.findByRole('option', { name: 'YORGA, S.A.U · 120' }));
    await userEvent.click(screen.getByRole('button', { name: /descargar csv/i }));
    expect(descargarRegistro).toHaveBeenCalledWith({ ...mesAnterior(), ambito: 'empresa', id: 2 });
  });

  it('un encargado no tiene la opción de sociedad ni pide las empresas', async () => {
    render(<ExportarRegistro modo="equipo" />);
    await waitFor(() => expect(listEmpleados).toHaveBeenCalled());
    const ambitos = Array.from((screen.getByLabelText('Ámbito') as HTMLSelectElement).options).map((o) => o.value);
    expect(ambitos).toEqual(['empleado', 'centro']);
    expect(listEmpresas).not.toHaveBeenCalled();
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
    const o = opcionesRegistro([emp(1), emp(3), emp(4, { centerId: null, center: null, companyId: null, company: null })], EMPRESAS);
    expect(o.centro).toEqual([{ id: 10, nombre: 'Tienda A' }]);
    expect(o.empresa).toEqual([{ id: 1, nombre: 'YORGA, S.A.U · 12' }, { id: 2, nombre: 'YORGA, S.A.U · 120' }]);
    expect(o.empleado).toHaveLength(3);
  });
});
