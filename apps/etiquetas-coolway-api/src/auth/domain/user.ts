import { Role } from '@yorga/contracts';

export { Role };

/** Usuario del sistema (incluye el hash de contraseña; nunca sale del dominio/infra). */
export interface User {
  id: number;
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  active: boolean;
  /** AUTO-86 · Tiene ficha de empleado y RRHH la ha dado de baja. Se calcula al leer: no se guarda en el usuario. */
  bajaRrhh?: boolean;
}

/** AUTO-86 · Dominio de los usuarios internos de la tablet de fichaje (sin correo real; fichan con PIN). */
export const DOMINIO_INTERNO_FICHAJE = '@fichaje.invalid';

/**
 * AUTO-86 · Quién puede entrar al panel: usuario activo, sin baja en RRHH y que no sea interno de fichaje. Es una regla
 * derivada a propósito: dar de baja por cualquier camino (a mano, importador) corta el acceso, y reactivar lo devuelve.
 */
export function puedeEntrar(u: Pick<User, 'active' | 'email' | 'bajaRrhh'>): boolean {
  return u.active && !u.bajaRrhh && !u.email.toLowerCase().endsWith(DOMINIO_INTERNO_FICHAJE);
}
