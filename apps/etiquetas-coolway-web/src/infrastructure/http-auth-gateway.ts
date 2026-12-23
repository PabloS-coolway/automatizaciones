import type { LoginResponse, OlvidoInfo, UserDto } from '@yorga/contracts';
import { apiFetch, errorMessage } from './api-client';

/** Adapter: autenticación contra la API HTTP. */
export class HttpAuthGateway {
  async login(email: string, password: string): Promise<LoginResponse> {
    const res = await apiFetch('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo iniciar sesión.'));
    return res.json();
  }

  /** Recupera el usuario del token guardado (para restaurar la sesión al recargar). */
  async me(): Promise<UserDto> {
    const res = await apiFetch('/auth/me');
    if (!res.ok) throw new Error('Sesión no válida.');
    return res.json();
  }

  /** El propio usuario cambia su contraseña (exige la actual). */
  async cambiarPassword(actual: string, nueva: string): Promise<void> {
    const res = await apiFetch('/auth/cambiar-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actual, nueva }),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cambiar la contraseña.'));
  }

  /** AUTO-86 · Si el panel puede mandar el enlace de contraseña nueva por correo. */
  async olvidoInfo(): Promise<OlvidoInfo> {
    const res = await apiFetch('/auth/olvido/info');
    if (!res.ok) return { correo: false };
    return res.json();
  }

  /** AUTO-86 · Pide el enlace por correo (siempre responde igual, exista o no el correo). */
  async pedirEnlace(email: string): Promise<void> {
    const res = await apiFetch('/auth/olvido', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo pedir el enlace.'));
  }

  /** AUTO-86 · Pone la contraseña nueva con el token del enlace. */
  async restablecer(token: string, password: string): Promise<void> {
    const res = await apiFetch('/auth/restablecer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cambiar la contraseña.'));
  }
}
