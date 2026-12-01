/**
 * AUTO-46 · Cliente de la API para la app de fichaje. Mismo origen que el panel: rutas relativas a `/api`.
 * - Sesión del móvil: token largo (`scope: fichaje`, 30 días) guardado en este dispositivo.
 * - Tablet: su secreto va en la cabecera `X-Tablet-Token`.
 * - Sin red: error claro, nunca se finge que se ha fichado.
 */
import type {
  FichajeHoyDto,
  Marcaje,
  SemanaFichajeDto,
  SesionFichajeDto,
  TabletEstadoDto,
  TabletFichadoDto,
  TabletIdentificadoDto,
} from '@yorga/contracts';

const CLAVE_SESION = 'fichaje.sesion';
const CLAVE_TABLET = 'fichaje.tablet';

export const sesion = {
  token: (): string | null => localStorage.getItem(CLAVE_SESION),
  guardar: (t: string) => localStorage.setItem(CLAVE_SESION, t),
  borrar: () => localStorage.removeItem(CLAVE_SESION),
};

export const tablet = {
  secreto: (): string | null => localStorage.getItem(CLAVE_TABLET),
  guardar: (s: string) => localStorage.setItem(CLAVE_TABLET, s),
  borrar: () => localStorage.removeItem(CLAVE_TABLET),
};

/** Error de la API con lo que la app tiene que enseñar. */
export class ErrorApi extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly codigo?: string,
    readonly desde?: string | null,
  ) {
    super(message);
  }
}

export const SIN_CONEXION = 'No hay conexión: no se ha fichado. Inténtalo otra vez cuando tengas red.';

async function pedir<T>(ruta: string, init: RequestInit & { token?: string | null; tablet?: string | null } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (init.token) headers.set('Authorization', `Bearer ${init.token}`);
  if (init.tablet) headers.set('X-Tablet-Token', init.tablet);
  let res: Response;
  try {
    res = await fetch(`/api${ruta}`, { ...init, headers });
  } catch {
    throw new ErrorApi(SIN_CONEXION, 0);
  }
  if (res.status === 204) return undefined as T;
  let cuerpo: { message?: string | string[]; codigo?: string; tipo?: string; desde?: string | null } = {};
  try {
    cuerpo = await res.json();
  } catch {
    /* sin cuerpo */
  }
  if (!res.ok) {
    const msg = Array.isArray(cuerpo.message) ? cuerpo.message.join(' ') : cuerpo.message;
    throw new ErrorApi(msg || 'No se ha podido completar. Inténtalo otra vez.', res.status, cuerpo.codigo ?? cuerpo.tipo, cuerpo.desde);
  }
  return cuerpo as T;
}

const json = (body: unknown) => JSON.stringify(body);

export const api = {
  /** Login con el usuario del panel y cambio por la sesión larga de la app. */
  async entrar(email: string, password: string): Promise<SesionFichajeDto> {
    const login = await pedir<{ token: string }>('/auth/login', { method: 'POST', body: json({ email, password }) });
    const s = await pedir<SesionFichajeDto>('/fichaje/sesion', { method: 'POST', token: login.token });
    sesion.guardar(s.token);
    return s;
  },
  hoy: () => pedir<FichajeHoyDto>('/fichaje/hoy', { token: sesion.token() }),
  marcar: (marcaje: Marcaje, geo?: { latitude: number; longitude: number; accuracy: number }) =>
    pedir<FichajeHoyDto>('/fichaje/marcar', { method: 'POST', token: sesion.token(), body: json({ marcaje, ...geo }) }),
  semana: (lunes?: string) => pedir<SemanaFichajeDto>(`/fichaje/semana${lunes ? `?lunes=${lunes}` : ''}`, { token: sesion.token() }),
  ponerPin: (pin: string) => pedir<void>('/fichaje/pin', { method: 'PUT', token: sesion.token(), body: json({ pin }) }),

  tabletEstado: () => pedir<TabletEstadoDto>('/fichaje/tablet/estado', { tablet: tablet.secreto() }),
  tabletIdentificar: (codigoEmpleado: string, pin: string) =>
    pedir<TabletIdentificadoDto>('/fichaje/tablet/identificar', { method: 'POST', tablet: tablet.secreto(), body: json({ codigoEmpleado, pin }) }),
  tabletFichar: (codigoEmpleado: string, pin: string, marcaje: Marcaje) =>
    pedir<TabletFichadoDto>('/fichaje/tablet/fichar', { method: 'POST', tablet: tablet.secreto(), body: json({ codigoEmpleado, pin, marcaje }) }),
};

/** Ubicación si el móvil la da en poco tiempo; si no, se ficha igual sin ella. Nunca bloquea. */
export function ubicacion(): Promise<{ latitude: number; longitude: number; accuracy: number } | undefined> {
  if (!('geolocation' in navigator)) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(undefined), 3000);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        clearTimeout(t);
        resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy });
      },
      () => {
        clearTimeout(t);
        resolve(undefined);
      },
      { maximumAge: 60000, timeout: 3000 },
    );
  });
}
