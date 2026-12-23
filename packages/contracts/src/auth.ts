import { Feature } from './permissions';

/**
 * Rol de un usuario = la **clave** de un rol gobernable (REQ-006). Antes era un enum fijo
 * (`operador | admin`); ahora es un string porque los roles son dato administrable. `operador` y `admin`
 * siguen existiendo (roles de sistema), pero se pueden crear más.
 */
export type Role = string;

/** Usuario tal como lo expone la API (nunca incluye la contraseña). */
export interface UserDto {
  id: number;
  email: string;
  name: string;
  /** Clave del rol del usuario. */
  role: Role;
  /** Las features efectivas de ese rol — lo que el front usa para mostrar/ocultar y la API para permitir. */
  features: Feature[];
  active: boolean;
  /** AUTO-86 · Su ficha de RRHH está de baja: no puede entrar aunque el usuario siga activo. */
  bajaRrhh?: boolean;
}

/** AUTO-86 · POST /api/auth/olvido: pide el enlace para poner contraseña nueva. Responde siempre 204. */
export interface OlvidoRequest {
  email: string;
}

/** AUTO-86 · GET /api/auth/olvido/info: si el panel puede mandar el enlace por correo. */
export interface OlvidoInfo {
  correo: boolean;
}

/** AUTO-86 · POST /api/auth/restablecer: pone la contraseña nueva con el token del enlace. */
export interface RestablecerRequest {
  token: string;
  password: string;
}

/** POST /api/users (alta de usuario, sólo admin). */
export interface CreateUserRequest {
  email: string;
  name: string;
  password: string;
  role: Role;
}

/** PATCH /api/users/:id (cambiar rol o activar/desactivar; feature `usuarios.gestionar`). */
export interface UpdateUserRequest {
  role?: Role;
  active?: boolean;
}

/** POST /api/users/:id/reset-password (resetear la contraseña de OTRO usuario; feature `usuarios.password`). */
export interface ResetPasswordRequest {
  password: string;
}

/** POST /api/auth/login */
export interface LoginRequest {
  email: string;
  password: string;
}

/** POST /api/auth/cambiar-password (el propio usuario cambia su contraseña; exige la actual). */
export interface CambiarPasswordDto {
  actual: string;
  nueva: string;
}

// ---- Import masivo de usuarios (desde Excel) ----

/** Un usuario creado por el import, con la contraseña temporal generada (para repartir). */
export interface UsuarioImportadoDto {
  email: string;
  name: string;
  role: Role;
  /** Contraseña temporal generada; el usuario la cambia al entrar. */
  passwordTemporal: string;
  /** ¿Se creó también su ficha de empleado (RRHH)? */
  fichaCreada: boolean;
}

/** Una fila que NO se importó, con el motivo (duplicado, datos incompletos, rol inválido…). */
export interface UsuarioSaltadoDto {
  fila: number;
  email: string;
  motivo: string;
}

/** Resultado del import masivo de usuarios. */
export interface ImportUsuariosResultDto {
  creados: UsuarioImportadoDto[];
  saltados: UsuarioSaltadoDto[];
}

/** Respuesta de login: token JWT + datos del usuario autenticado. */
export interface LoginResponse {
  token: string;
  user: UserDto;
}
