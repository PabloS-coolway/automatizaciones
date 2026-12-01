import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CuadranteDto } from '@yorga/contracts';
import { CuadranteSemana } from '../src/ui/pages/personas/CuadranteSemana';
import { diasDeSemana, hoyEn, lunesDe } from '../src/domain/jornada';

const cuadrante = vi.fn();
const guardarTurno = vi.fn();
vi.mock('../src/ui/composition', () => ({
  jornadaGateway: {
    cuadrante: (...a: unknown[]) => cuadrante(...a),
    guardarTurno: (...a: unknown[]) => guardarTurno(...a),
    copiarSemana: vi.fn(),
    controlPersona: vi.fn(),
    abrirExcepcion: vi.fn(),
    asignarPin: vi.fn(),
  },
}));

// Semana actual; el turno de prueba va en el DOMINGO, que nunca es pasado dentro de la semana (editable).
const lunes = lunesDe(hoyEn());
const siguiente = diasDeSemana(lunes);

function datos(): CuadranteDto {
  return {
    lunes,
    personas: [
      {
        employeeId: 3,
        nombre: 'Dependiente Tienda 10',
        centro: 'Tienda 10',
        minutosSemanaCorresponden: 1200,
        turnos: [{ fecha: siguiente[6], inicio: 600, fin: 840, descansoMin: 0 }],
        excepciones: [],
        controlJornada: null,
        controlEfectivo: true,
        tienePin: false,
      },
    ],
  };
}

describe('AUTO-46 · Cuadrante semanal', () => {
  beforeEach(() => {
    cuadrante.mockReset().mockResolvedValue(datos());
    guardarTurno.mockReset();
  });

  it('pinta a las personas con sus turnos y las horas de la semana frente a las que le corresponden', async () => {
    render(<CuadranteSemana centros={[]} rol="MANAGER" miId={2} />);
    expect(await screen.findByText('Dependiente Tienda 10')).toBeTruthy();
    expect(screen.getByText('10:00–14:00')).toBeTruthy();
    expect(screen.getByText('/ 20 h')).toBeTruthy();
  });

  it('si el turno no cabe, la celda enseña el motivo que devuelve la API y no se cierra', async () => {
    guardarTurno.mockResolvedValue({ ok: false, motivos: ['La tienda abre a las 10:00.'], turno: null });
    render(<CuadranteSemana centros={[]} rol="MANAGER" miId={2} />);
    await screen.findByText('Dependiente Tienda 10');
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`${siguiente[6]}: 10:00–14:00`) }));
    const modal = await screen.findByRole('dialog');
    const [entrada, salida] = within(modal).getAllByDisplayValue(/:/);
    await userEvent.clear(entrada);
    await userEvent.type(entrada, '09:00');
    expect((salida as HTMLInputElement).value).toBe('14:00');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar turno' }));
    expect(await within(modal).findByText('La tienda abre a las 10:00.')).toBeTruthy();
    expect(guardarTurno).toHaveBeenCalledWith(3, siguiente[6], { inicio: 540, fin: 840, descansoMin: 0 });
  });

  it('un encargado no edita su propio turno (su celda no es un botón)', async () => {
    render(<CuadranteSemana centros={[]} rol="MANAGER" miId={3} />);
    await screen.findByText('Dependiente Tienda 10');
    expect(screen.queryByRole('button', { name: new RegExp(`${siguiente[6]}:`) })).toBeNull();
  });

  it('guardar bien cierra el modal y recarga', async () => {
    guardarTurno.mockResolvedValue({ ok: true, motivos: [], turno: { fecha: siguiente[6], inicio: 600, fin: 900, descansoMin: 0 } });
    render(<CuadranteSemana centros={[]} rol="RRHH" miId={1} />);
    await screen.findByText('Dependiente Tienda 10');
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`${siguiente[6]}: 10:00–14:00`) }));
    const modal = await screen.findByRole('dialog');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar turno' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(cuadrante).toHaveBeenCalledTimes(2);
  });
});
