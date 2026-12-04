import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FichajeHoyDto } from '@yorga/contracts';
import { App } from '../src/App';

/** fetch de mentira: responde según la ruta con lo que diga cada test. */
type Respuesta = { status: number; body?: unknown } | 'sin-red';
let rutas: Record<string, Respuesta | Respuesta[]> = {};
const llamadas: { url: string; init?: RequestInit }[] = [];
beforeEach(() => {
  rutas = {};
  llamadas.length = 0;
  localStorage.clear();
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({ url, init });
    const clave = `${init?.method ?? 'GET'} ${url.replace(/\?.*$/, '')}`;
    const r = rutas[clave];
    const resp = Array.isArray(r) ? r.shift() : r;
    if (!resp) throw new Error(`ruta sin preparar: ${clave}`);
    if (resp === 'sin-red') throw new TypeError('Failed to fetch');
    return new Response(resp.body === undefined ? null : JSON.stringify(resp.body), { status: resp.status, headers: { 'Content-Type': 'application/json' } });
  });
});
afterEach(() => vi.unstubAllGlobals());

const hoy = (over: Partial<FichajeHoyDto> = {}): FichajeHoyDto => ({
  nombre: 'Pablo Javier Silva',
  empresa: 'VANYOR, SAU',
  centro: null,
  fecha: '2026-12-07',
  zona: 'Europe/Madrid',
  estado: 'FUERA',
  posibles: ['IN'],
  turno: { fecha: '2026-12-07', inicio: 495, fin: 1080, descansoMin: 90 },
  aperturaHoy: 'sin horario',
  minutosHoy: 0,
  minutosSemana: 0,
  minutosSemanaCorresponden: 2400,
  maxMinutosDia: 540,
  control: true,
  excepcion: null,
  aviso: null,
  fichajes: [],
  ...over,
});

describe('AUTO-46 · app del móvil', () => {
  it('entra con el usuario del panel y guarda la sesión larga en el móvil', async () => {
    rutas['POST /api/auth/login'] = { status: 200, body: { token: 'corto' } };
    rutas['POST /api/fichaje/sesion'] = { status: 201, body: { token: 'largo-30-dias', caduca: '2026-12-31T00:00:00Z', nombre: 'Pablo' } };
    rutas['GET /api/fichaje/hoy'] = { status: 200, body: hoy() };
    render(<App ruta="/fichar/" />);
    await userEvent.type(screen.getByLabelText('Correo'), 'pablo@coolway.com');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'secreto');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Pablo Javier Silva')).toBeTruthy();
    expect(localStorage.getItem('fichaje.sesion')).toBe('largo-30-dias');
    const hoyLlamada = llamadas.find((l) => l.url === '/api/fichaje/hoy')!;
    expect(new Headers(hoyLlamada.init?.headers).get('Authorization')).toBe('Bearer largo-30-dias');
  });

  it('enseña el turno de hoy y solo los botones posibles según el estado', async () => {
    localStorage.setItem('fichaje.sesion', 't');
    rutas['GET /api/fichaje/hoy'] = { status: 200, body: hoy({ estado: 'TRABAJANDO', posibles: ['OUT', 'BREAK_START'], minutosHoy: 225 }) };
    render(<App ruta="/fichar/" />);
    expect(await screen.findByText('08:15–18:00')).toBeTruthy();
    expect(screen.getByText('1 h 30 de descanso')).toBeTruthy();
    expect(screen.getByText('3 h 45')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pausa' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Salida' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Entrada' })).toBeNull();
  });

  it('AUTO-49 · con horario habitual de oficina enseña la franja de entrada y las horas del día', async () => {
    localStorage.setItem('fichaje.sesion', 't');
    rutas['GET /api/fichaje/hoy'] = { status: 200, body: hoy({ turno: { fecha: '2026-12-07', inicio: 480, fin: 1110, descansoMin: 60, entradaHasta: 570, origen: 'HABITUAL' } }) };
    render(<App ruta="/fichar/" />);
    expect(await screen.findByText('Entrada 08:00–09:30')).toBeTruthy();
    expect(screen.getByText('8 h · 1 h de descanso')).toBeTruthy();
  });

  it('si no deja fichar (409), dice por qué y no da el fichaje por hecho', async () => {
    localStorage.setItem('fichaje.sesion', 't');
    rutas['GET /api/fichaje/hoy'] = { status: 200, body: hoy({ turno: null }) };
    rutas['POST /api/fichaje/marcar'] = { status: 409, body: { statusCode: 409, codigo: 'SIN_TURNO', message: 'Hoy no tienes turno en el cuadrante; habla con tu encargado.', desde: null } };
    render(<App ruta="/fichar/" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Entrada' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Hoy no tienes turno en el cuadrante; habla con tu encargado.');
    expect(screen.queryByText(/fichada/)).toBeNull();
  });

  it('sin conexión, avisa y no finge que ha fichado', async () => {
    localStorage.setItem('fichaje.sesion', 't');
    rutas['GET /api/fichaje/hoy'] = { status: 200, body: hoy({ estado: 'TRABAJANDO', posibles: ['OUT', 'BREAK_START'] }) };
    rutas['POST /api/fichaje/marcar'] = 'sin-red';
    render(<App ruta="/fichar/" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Salida' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/No hay conexión: no se ha fichado/);
    expect(screen.queryByText(/Salida fichada/)).toBeNull();
  });

  it('al fichar bien, confirma con la hora del servidor en la zona del fichaje', async () => {
    localStorage.setItem('fichaje.sesion', 't');
    rutas['GET /api/fichaje/hoy'] = { status: 200, body: hoy() };
    rutas['POST /api/fichaje/marcar'] = {
      status: 201,
      body: hoy({ estado: 'TRABAJANDO', posibles: ['OUT', 'BREAK_START'], fichajes: [{ id: 1, kind: 'IN', at: '2026-12-07T07:16:00.000Z', source: 'MOBILE', note: null, timeZone: 'Europe/Madrid', utcOffsetMin: 60 }] }),
    };
    render(<App ruta="/fichar/" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Entrada' }));
    expect((await screen.findByRole('status')).textContent).toBe('Entrada fichada a las 08:16.');
  });

  it('ficha dada de baja (403): vuelve a entrar diciendo por qué', async () => {
    localStorage.setItem('fichaje.sesion', 't');
    rutas['GET /api/fichaje/hoy'] = { status: 403, body: { message: 'Tu ficha de empleado está dada de baja.' } };
    render(<App ruta="/fichar/" />);
    expect((await screen.findByRole('alert')).textContent).toBe('Tu ficha de empleado está dada de baja.');
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
    expect(localStorage.getItem('fichaje.sesion')).toBeNull();
  });
});
