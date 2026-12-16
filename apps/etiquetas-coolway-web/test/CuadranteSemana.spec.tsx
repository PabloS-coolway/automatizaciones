import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CuadranteDto } from '@yorga/contracts';
import { CuadranteSemana } from '../src/ui/pages/personas/CuadranteSemana';
import { diasDeSemana, hoyEn, lunesDe } from '../src/domain/jornada';

const cuadrante = vi.fn();
const guardarTurno = vi.fn();
const horarioHabitual = vi.fn();
const guardarHorarioHabitual = vi.fn();
vi.mock('../src/ui/composition', () => ({
  jornadaGateway: {
    cuadrante: (...a: unknown[]) => cuadrante(...a),
    guardarTurno: (...a: unknown[]) => guardarTurno(...a),
    copiarSemana: vi.fn(),
    controlPersona: vi.fn(),
    abrirExcepcion: vi.fn(),
    asignarPin: vi.fn(),
    horarioHabitual: (...a: unknown[]) => horarioHabitual(...a),
    guardarHorarioHabitual: (...a: unknown[]) => guardarHorarioHabitual(...a),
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
        habitual: [],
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

describe('AUTO-49 · horario habitual en el cuadrante', () => {
  beforeEach(() => {
    horarioHabitual.mockReset();
    guardarHorarioHabitual.mockReset();
  });

  it('los días sin turno cubiertos por el horario habitual salen en gris como «habitual» y cuentan en la semana', async () => {
    const d = datos();
    d.personas[0].turnos = [];
    d.personas[0].habitual = [{ fecha: siguiente[0], inicio: 480, fin: 1110, descansoMin: 60, entradaHasta: 570, origen: 'HABITUAL' }];
    cuadrante.mockResolvedValue(d);
    render(<CuadranteSemana centros={[]} rol="RRHH" miId={2} />);
    expect(await screen.findByText('08:00–09:30')).toBeTruthy();
    expect(screen.getByText('entrada flexible · 8 h')).toBeTruthy();
    expect(screen.getByLabelText(new RegExp(`${siguiente[0]}: habitual, entra 08:00–09:30 · 8 h \\(1 h desc\\.\\)`))).toBeTruthy();
    expect(screen.getByText('8 h')).toBeTruthy(); // total de la semana
  });

  it('desde la persona se abre su horario habitual y se guarda con la franja', async () => {
    horarioHabitual.mockResolvedValue({ dias: [], heredado: null, maxMinDia: 540 });
    guardarHorarioHabitual.mockResolvedValue({ dias: [], heredado: null, maxMinDia: 540 });
    render(<CuadranteSemana centros={[]} rol="RRHH" miId={2} />);
    await screen.findByText('Dependiente Tienda 10');
    await userEvent.click(screen.getByRole('button', { name: /horario habitual/i }));
    const modal = await screen.findByRole('dialog');
    await userEvent.click(within(modal).getByLabelText('lunes'));
    const hasta = within(modal).getByLabelText('Entrada hasta el lunes');
    await userEvent.clear(hasta);
    await userEvent.type(hasta, '09:30');
    await userEvent.click(within(modal).getByRole('button', { name: 'Copiar el lunes de martes a viernes' }));
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardarHorarioHabitual).toHaveBeenCalled());
    const [dueno, dias] = guardarHorarioHabitual.mock.calls[0];
    expect(dueno).toEqual({ employeeId: 3 });
    expect(dias).toHaveLength(5);
    expect(dias[0]).toEqual({ diaSemana: 1, entradaDesde: 480, entradaHasta: 570, netoMin: 480, descansoMin: 60 });
    expect(dias[4].diaSemana).toBe(5);
  });

  it('si la API rechaza el horario, enseña el motivo y no cierra', async () => {
    horarioHabitual.mockResolvedValue({ dias: [], heredado: { departamento: 'Informática', dias: [] }, maxMinDia: 540 });
    guardarHorarioHabitual.mockRejectedValue(new Error('Lunes: 10 h superan el máximo de 9 h al día.'));
    render(<CuadranteSemana centros={[]} rol="RRHH" miId={2} />);
    await screen.findByText('Dependiente Tienda 10');
    await userEvent.click(screen.getByRole('button', { name: /horario habitual/i }));
    const modal = await screen.findByRole('dialog');
    expect(within(modal).getByText(/usa el horario de su departamento \(Informática\)/)).toBeTruthy();
    await userEvent.click(within(modal).getByLabelText('lunes'));
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    expect(await within(modal).findByText('Lunes: 10 h superan el máximo de 9 h al día.')).toBeTruthy();
  });
});
