import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';
import { SEGUNDOS_CONFIRMACION } from '../src/Tablet';

type Respuesta = { status: number; body?: unknown };
let rutas: Record<string, Respuesta[]> = {};
const llamadas: { url: string; init?: RequestInit }[] = [];
beforeEach(() => {
  rutas = {};
  llamadas.length = 0;
  localStorage.clear();
  history.replaceState(null, '', '/fichar/tablet');
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({ url, init });
    const r = rutas[`${init?.method ?? 'GET'} ${url}`]?.shift();
    if (!r) throw new Error(`ruta sin preparar: ${init?.method ?? 'GET'} ${url}`);
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status, headers: { 'Content-Type': 'application/json' } });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const SECRETO = 'f7sar_ABCdefGHIjklMNOpq-123';

describe('AUTO-46 · tablet de tienda', () => {
  it('se activa con el enlace: guarda el secreto, lo quita de la URL y lo manda en cada petición', async () => {
    history.replaceState(null, '', `/fichar/tablet#${SECRETO}`);
    rutas['GET /api/fichaje/tablet/estado'] = [{ status: 200, body: { centro: 'TIENDA LAS PALMAS', nombre: 'Caja 1', zona: 'Atlantic/Canary' } }];
    render(<App ruta="/fichar/tablet" />);
    expect(await screen.findByText('TIENDA LAS PALMAS')).toBeTruthy();
    expect(localStorage.getItem('fichaje.tablet')).toBe(SECRETO);
    expect(location.hash).toBe('');
    expect(new Headers(llamadas[0].init?.headers).get('X-Tablet-Token')).toBe(SECRETO);
  });

  it('sin activar, lo dice', async () => {
    render(<App ruta="/fichar/tablet" />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/no está activada/);
  });

  it('número + PIN → elige → fichado con la hora → vuelve sola al inicio', async () => {
    localStorage.setItem('fichaje.tablet', SECRETO);
    rutas['GET /api/fichaje/tablet/estado'] = [{ status: 200, body: { centro: 'TIENDA LAS PALMAS', nombre: 'Caja 1', zona: 'Atlantic/Canary' } }];
    rutas['POST /api/fichaje/tablet/identificar'] = [{ status: 200, body: { nombre: 'Ana Dependienta', estado: 'FUERA', posibles: ['IN'] } }];
    rutas['POST /api/fichaje/tablet/fichar'] = [{ status: 200, body: { nombre: 'Ana Dependienta', marcaje: 'IN', hora: '10:00', estado: 'TRABAJANDO' } }];
    render(<App ruta="/fichar/tablet" />);
    await screen.findByText('TIENDA LAS PALMAS');
    await userEvent.type(screen.getByLabelText('Número de empleado'), '0101');
    await userEvent.type(screen.getByLabelText('PIN'), '4646');
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await userEvent.click(await screen.findByRole('button', { name: 'Entrada' }));
    expect((await screen.findByRole('status')).textContent).toBe('✓ Ana Dependienta: entrada fichada a las 10:00.');
    await act(async () => {
      vi.advanceTimersByTime(SEGUNDOS_CONFIRMACION * 1000 + 100);
    });
    expect(screen.queryByRole('status')).toBeNull();
    expect((screen.getByLabelText('Número de empleado') as HTMLInputElement).value).toBe('');
    const fichar = llamadas.find((l) => l.url === '/api/fichaje/tablet/fichar')!;
    expect(JSON.parse(String(fichar.init?.body))).toEqual({ codigoEmpleado: '0101', pin: '4646', marcaje: 'IN' });
  });

  it('PIN bloqueado: enseña el motivo de la API y limpia el PIN', async () => {
    localStorage.setItem('fichaje.tablet', SECRETO);
    rutas['GET /api/fichaje/tablet/estado'] = [{ status: 200, body: { centro: 'TIENDA LAS PALMAS', nombre: 'Caja 1', zona: 'Atlantic/Canary' } }];
    rutas['POST /api/fichaje/tablet/identificar'] = [{ status: 400, body: { tipo: 'PIN_BLOQUEADO', message: 'PIN incorrecto. Este número queda bloqueado 15 minutos; espera o habla con tu encargado.' } }];
    render(<App ruta="/fichar/tablet" />);
    await screen.findByText('TIENDA LAS PALMAS');
    await userEvent.type(screen.getByLabelText('Número de empleado'), '0101');
    await userEvent.type(screen.getByLabelText('PIN'), '0000');
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/bloqueado 15 minutos/);
    expect((screen.getByLabelText('PIN') as HTMLInputElement).value).toBe('');
  });

  it('tablet desactivada: lo dice y no deja teclear', async () => {
    localStorage.setItem('fichaje.tablet', SECRETO);
    rutas['GET /api/fichaje/tablet/estado'] = [{ status: 401, body: { message: 'x' } }];
    render(<App ruta="/fichar/tablet" />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/desactivada/);
    expect(screen.queryByLabelText('PIN')).toBeNull();
  });
});
