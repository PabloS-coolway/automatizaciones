import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from '../../application/auth.service';
import { USER_REPOSITORY, UserRepository } from '../../application/ports';
import { puedeEntrar } from '../../domain/user';
import { IS_PUBLIC, PERMITE_TOKEN_FICHAJE } from './decorators';

/**
 * Guard global: exige un JWT válido salvo en rutas marcadas @Public.
 *
 * AUTO-86 · Además lee el usuario en CADA petición: si lo han desactivado o RRHH lo ha dado de baja, queda fuera en su
 * siguiente clic (antes seguía dentro hasta que caducaba el token, 12 h). Y pone en `req.user` el rol, nombre y correo
 * actuales, así que un cambio de rol se aplica al momento.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, 'findById'>,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Falta el token de acceso.');

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Token inválido o caducado.');
    }
    // AUTO-46 · El token largo de la app de fichaje solo abre las rutas de fichaje: con él no se entra al panel.
    if (payload.scope === 'fichaje') {
      const permite = this.reflector.getAllAndOverride<boolean>(PERMITE_TOKEN_FICHAJE, [ctx.getHandler(), ctx.getClass()]);
      if (!permite) throw new ForbiddenException('Este acceso solo sirve para fichar.');
    }

    const user = await this.users.findById(payload.sub);
    if (!user || !puedeEntrar(user)) throw new UnauthorizedException('Tu acceso ya no está activo.');

    req.user = { ...payload, email: user.email, name: user.name, role: user.role } satisfies JwtPayload;
    return true;
  }
}
