import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { puedeEntrar } from '../domain/user';
import { PASSWORD_HASHER, PasswordHasher, USER_REPOSITORY, UserRepository } from './ports';
import { MAIL_SENDER, MailSender, PASSWORD_RESET_REPOSITORY, PasswordResetRepository } from './recuperar.port';

/** El enlace caduca en una hora. */
export const CADUCIDAD_ENLACE_MS = 60 * 60_000;
export const MINIMO_PASSWORD = 6;

const sha256 = (t: string) => createHash('sha256').update(t).digest('hex');
const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Mensaje cuando el enlace no vale (no se distingue entre caducado, usado o inventado). */
export const ENLACE_NO_VALE = 'El enlace no es válido o ha caducado. Pide otro desde «¿Has olvidado tu contraseña?».';

/**
 * AUTO-86 · «He olvidado mi contraseña». Mismo esquema que Tareas Yorga: token aleatorio de 32 bytes, solo se guarda su
 * sha256, caduca en 1 h, sirve una vez y pedir otro anula los anteriores.
 *
 * La dirección del enlace sale SOLO de `APP_URL`, nunca de las cabeceras de la petición: si saliera de `Origin` o `Host`,
 * cualquiera podría pedir el enlace de otra persona con una dirección suya y llevarse el token.
 */
@Injectable()
export class RecuperarPasswordService {
  private readonly log = new Logger('Recuperar');

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, 'findByEmail' | 'findById' | 'update'>,
    @Inject(PASSWORD_RESET_REPOSITORY) private readonly enlaces: PasswordResetRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(MAIL_SENDER) private readonly correo: MailSender,
    @Inject('APP_URL') private readonly appUrl: string | null,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  /** Si el panel puede mandar el enlace (hay correo y dirección pública). */
  disponible(): boolean {
    return this.correo.configurado() && !!this.appUrl;
  }

  /** Manda el enlace si el correo es de alguien que puede entrar. Nunca dice si existe: no lanza por eso. */
  async pedir(email: string): Promise<void> {
    if (!this.disponible()) return;
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    if (!user || !puedeEntrar(user)) return;

    const token = randomBytes(32).toString('base64url');
    await this.enlaces.reemplazar(user.id, sha256(token), new Date(this.ahora().getTime() + CADUCIDAD_ENLACE_MS));
    const enlace = `${this.appUrl!.replace(/\/+$/, '')}/restablecer?token=${token}`;
    try {
      await this.correo.enviar({
        para: user.email,
        asunto: 'Contraseña nueva para el panel del Grupo Yorga',
        texto: `Hola, ${user.name}:\n\nPara poner una contraseña nueva entra aquí (caduca en una hora y sirve una vez):\n${enlace}\n\nSi no lo has pedido tú, ignora este correo: tu contraseña no cambia.`,
        html: `<p>Hola, ${escapar(user.name)}:</p><p>Para poner una contraseña nueva pulsa aquí. El enlace caduca en una hora y sirve una vez.</p><p><a href="${escapar(enlace)}">Poner contraseña nueva</a></p><p>Si no lo has pedido tú, ignora este correo: tu contraseña no cambia.</p>`,
      });
    } catch (e) {
      // No se le dice al que lo pide (no debe saber si el correo existe); queda en el registro.
      this.log.error(`No se pudo mandar el enlace: ${(e as Error).message}`);
    }
  }

  /** Pone la contraseña nueva con el token del enlace. */
  async restablecer(token: string, password: string): Promise<void> {
    const limpia = String(password ?? '');
    if (limpia.length < MINIMO_PASSWORD) {
      throw new BadRequestException(`La contraseña debe tener al menos ${MINIMO_PASSWORD} caracteres.`);
    }
    const enlace = token ? await this.enlaces.buscar(sha256(String(token))) : null;
    if (!enlace || enlace.usedAt || enlace.expiresAt.getTime() <= this.ahora().getTime()) {
      throw new BadRequestException(ENLACE_NO_VALE);
    }
    const user = await this.users.findById(enlace.userId);
    if (!user || !puedeEntrar(user)) throw new BadRequestException(ENLACE_NO_VALE);
    // Se marca primero, y solo si nadie lo usó: dos clics a la vez no cambian la contraseña dos veces.
    if (!(await this.enlaces.marcarUsado(enlace.id))) throw new BadRequestException(ENLACE_NO_VALE);
    await this.users.update(user.id, { passwordHash: await this.hasher.hash(limpia) });
  }
}
