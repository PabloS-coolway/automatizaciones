import { Prisma } from '@prisma/client';

/** AUTO-86 · Puerto de salida: mandar un correo. */
export interface MailSender {
  /** Si hay servidor de correo configurado. Sin él no se manda nada. */
  configurado(): boolean;
  enviar(m: { para: string; asunto: string; texto: string; html: string }): Promise<void>;
}
export const MAIL_SENDER = Symbol('MAIL_SENDER');

/** AUTO-86 · Puerto de salida: enlaces de «he olvidado mi contraseña». */
export interface PasswordResetRepository {
  /** Anula los enlaces sin usar del usuario y crea uno nuevo. */
  reemplazar(userId: number, tokenHash: string, expiresAt: Date): Promise<void>;
  buscar(tokenHash: string): Promise<{ id: number; userId: number; expiresAt: Date; usedAt: Date | null } | null>;
  /** Marca el enlace como usado solo si nadie lo usó antes. Devuelve si lo ha marcado esta llamada. */
  marcarUsado(id: number, tx?: Prisma.TransactionClient): Promise<boolean>;
}
export const PASSWORD_RESET_REPOSITORY = Symbol('PASSWORD_RESET_REPOSITORY');
