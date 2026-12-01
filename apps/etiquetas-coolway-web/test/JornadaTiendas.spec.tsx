import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { HorarioTiendaDto } from '@yorga/contracts';
import { JornadaTiendas } from '../src/ui/pages/personas/JornadaTiendas';

const horario = vi.fn();
const tablets = vi.fn();
const crearTablet = vi.fn();
const guardarHorario = vi.fn();
vi.mock('../src/ui/composition', () => ({
  jornadaGateway: {
    horario: (...a: unknown[]) => horario(...a),
    tablets: (...a: unknown[]) => tablets(...a),
    crearTablet: (...a: unknown[]) => crearTablet(...a),
    guardarHorario: (...a: unknown[]) => guardarHorario(...a),
    cambiarZona: vi.fn(),
    guardarExcepcion: vi.fn(),
    borrarExcepcion: vi.fn(),
    controlTienda: vi.fn(),
    desactivarTablet: vi.fn(),
  },
}));

const LAS_PALMAS: HorarioTiendaDto = {
  centerId: 7,
  centro: 'TIENDA LAS PALMAS',
  zona: 'Atlantic/Canary',
  zonas: [
    { timeZone: 'Atlantic/Canary', desde: '2027-02-01', actorEmail: 'rrhh@y.com' },
    { timeZone: 'Europe/Madrid', desde: '2000-01-01', actorEmail: 'migracion-auto-46' },
  ],
  controlJornada: false,
  semanal: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ diaSemana: d, tramos: d < 7 ? [{ abre: 600, cierra: 840 }, { abre: 1020, cierra: 1260 }] : [] })),
  excepciones: [],
};

describe('AUTO-46 · Horarios y tablets de la tienda', () => {
  beforeEach(() => {
    horario.mockReset().mockResolvedValue(LAS_PALMAS);
    tablets.mockReset().mockResolvedValue([]);
    crearTablet.mockReset();
    guardarHorario.mockReset();
  });

  it('enseña la zona con su historial y el horario partido', async () => {
    render(<JornadaTiendas centros={[{ id: 7, name: 'TIENDA LAS PALMAS', brand: 'COOLWAY', employees: 3 }]} puedeGestionar miCentroId={null} />);
    expect(await screen.findByText('Atlantic/Canary', { selector: 'strong' })).toBeTruthy();
    expect(screen.getByText('(hora canaria)')).toBeTruthy();
    expect(screen.getByText('siempre')).toBeTruthy();
    expect(screen.getAllByLabelText('Abre lunes')).toHaveLength(2);
  });

  it('el enlace de la tablet se enseña UNA vez, al activarla', async () => {
    crearTablet.mockResolvedValue({ id: 1, centerId: 7, centro: 'TIENDA LAS PALMAS', nombre: 'Caja 1', activa: true, ultimoUso: null, createdAt: '2026-12-01T10:00:00Z', enlace: '/fichar/tablet#secreto-de-prueba' });
    render(<JornadaTiendas centros={[{ id: 7, name: 'TIENDA LAS PALMAS', brand: 'COOLWAY', employees: 3 }]} puedeGestionar miCentroId={null} />);
    await screen.findByText('Atlantic/Canary', { selector: 'strong' });
    await userEvent.type(screen.getByPlaceholderText('Nombre (p. ej. Caja 1)'), 'Caja 1');
    await userEvent.click(screen.getByRole('button', { name: 'Activar tablet' }));
    const campo = (await screen.findByLabelText('Enlace de la tablet')) as HTMLInputElement;
    expect(campo.value).toBe(`${location.origin}/fichar/tablet#secreto-de-prueba`);
    expect(crearTablet).toHaveBeenCalledWith(7, 'Caja 1');
  });

  it('un horario con una hora vacía no se envía y dice qué día', async () => {
    render(<JornadaTiendas centros={[{ id: 7, name: 'TIENDA LAS PALMAS', brand: 'COOLWAY', employees: 3 }]} puedeGestionar miCentroId={null} />);
    await screen.findByText('Atlantic/Canary', { selector: 'strong' });
    await userEvent.clear(screen.getAllByLabelText('Abre martes')[0]);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar horario' }));
    expect(await screen.findByText(/El martes tiene una hora sin rellenar/)).toBeTruthy();
    expect(guardarHorario).not.toHaveBeenCalled();
  });

  it('un encargado solo ve su tienda y no edita el horario semanal', async () => {
    render(<JornadaTiendas centros={[{ id: 7, name: 'TIENDA LAS PALMAS', brand: 'COOLWAY', employees: 3 }, { id: 8, name: 'OTRA', brand: 'COOLWAY', employees: 1 }]} puedeGestionar={false} miCentroId={7} />);
    await screen.findByText('Atlantic/Canary', { selector: 'strong' });
    const selector = screen.getByRole('combobox', { name: 'Tienda' }) as HTMLSelectElement;
    expect(within(selector).getAllByRole('option')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Guardar horario' })).toBeNull();
    expect((screen.getAllByLabelText('Abre lunes')[0] as HTMLInputElement).disabled).toBe(true);
  });
});
