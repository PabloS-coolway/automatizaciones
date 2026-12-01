import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from '../../application/auth.service';
import { IS_PUBLIC, PERMITE_TOKEN_FICHAJE } from './decorators';

/** Guard global: exige un JWT válido salvo en rutas marcadas @Public. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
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
    req.user = payload;
    return true;
  }
}
