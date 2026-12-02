import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RoleDto, UserDto } from '@yorga/contracts';
import { UsuariosPage } from '../src/ui/pages/UsuariosPage';

// AUTO-48 · Crear la ficha de RRHH de un usuario que ya existe, desde la tabla de Usuarios.

const ANA: UserDto = { id: 1, email: 'ana@coolway.com', name: 'Ana', role: 'operador', active: true } as UserDto;
const LUIS: UserDto = { id: 2, email: 'luis@coolway.com', name: 'Luis', role: 'operador', active: true } as UserDto;
const ROLES = [{ key: 'operador', name: 'Operador', active: true }] as RoleDto[];

const list = vi.fn();
const sinFicha = vi.fn();
const crearEmpleado = vi.fn();
vi.mock('../src/ui/composition', () => ({
  usersGateway: { list: (...a: unknown[]) => list(...a) },
  rolesGateway: { list: () => Promise.resolve(ROLES) },
  rrhhGateway: {
    usuariosSinFicha: (...a: unknown[]) => sinFicha(...a),
    crearEmpleado: (...a: unknown[]) => crearEmpleado(...a),
  },
}));
vi.mock('../src/ui/auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 99 }, hasFeature: () => false }) }));
let gestiona = true;
vi.mock('../src/ui/rrhh/RrhhContext', () => ({ useRrhh: () => ({ puedeGestionar: gestiona }) }));
// La página lleva el modal de importar; no hace falta aquí.
vi.mock('../src/ui/pages/ImportUsuariosModal', () => ({ ImportUsuariosModal: () => null }));

const fila = (email: string) => within(screen.getByText(email).closest('tr') as HTMLElement);

async function pintar() {
  render(<UsuariosPage />);
  await screen.findByText('ana@coolway.com');
}

beforeEach(() => {
  gestiona = true;
  list.mockReset().mockResolvedValue([ANA, LUIS]);
  sinFicha.mockReset().mockResolvedValue([{ id: 2, email: LUIS.email, name: LUIS.name }]);
  crearEmpleado.mockReset();
});

describe('UsuariosPage · ficha de RRHH (AUTO-48)', () => {
  it('enseña quién tiene ficha y el botón solo en quien no la tiene', async () => {
    await pintar();
    await waitFor(() => expect(fila(LUIS.email).getByText('no')).toBeTruthy());
    expect(fila(LUIS.email).getByRole('button', { name: /crear ficha/i })).toBeTruthy();
    expect(fila(ANA.email).getByText('sí')).toBeTruthy();
    expect(fila(ANA.email).queryByRole('button', { name: /crear ficha/i })).toBeNull();
  });

  it('crear la ficha la da de alta con nombre y correo y la fila pasa a «sí»', async () => {
    await pintar();
    const boton = await waitFor(() => fila(LUIS.email).getByRole('button', { name: /crear ficha/i }));
    crearEmpleado.mockResolvedValue({ id: 50 });
    sinFicha.mockResolvedValue([]); // tras el alta ya no está entre los que no tienen ficha
    await userEvent.click(boton);
    expect(crearEmpleado).toHaveBeenCalledWith({ email: LUIS.email, fullName: LUIS.name });
    await waitFor(() => expect(fila(LUIS.email).getByText('sí')).toBeTruthy());
    expect(screen.getByText(/ficha de luis@coolway.com creada/i)).toBeTruthy();
  });

  it('si la API rechaza el alta, enseña el motivo y la fila sigue en «no»', async () => {
    await pintar();
    const boton = await waitFor(() => fila(LUIS.email).getByRole('button', { name: /crear ficha/i }));
    crearEmpleado.mockRejectedValue(new Error('Ya existe una ficha con ese correo.'));
    await userEvent.click(boton);
    expect(await screen.findByText(/ya existe una ficha con ese correo/i)).toBeTruthy();
    expect(fila(LUIS.email).getByText('no')).toBeTruthy();
  });

  it('quien no gestiona la plantilla no ve la columna ni el botón (ni se pregunta a RRHH)', async () => {
    gestiona = false;
    await pintar();
    expect(screen.queryByText(/ficha rrhh/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /crear ficha/i })).toBeNull();
    expect(sinFicha).not.toHaveBeenCalled();
  });
});
