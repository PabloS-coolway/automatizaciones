import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from '../src/auth/interface/http/jwt-auth.guard';
import { PERMITE_TOKEN_FICHAJE } from '../src/auth/interface/http/decorators';

/** Contexto HTTP mínimo con la cabecera Authorization y metadatos de ruta controlados por el test. */
function contexto(token: string, permiteFichaje: boolean) {
  const req: Record<string, unknown> = { headers: { authorization: `Bearer ${token}` } };
  const handler = () => undefined;
  if (permiteFichaje) Reflect.defineMetadata(PERMITE_TOKEN_FICHAJE, true, handler);
  return {
    req,
    ctx: { switchToHttp: () => ({ getRequest: () => req }), getHandler: () => handler, getClass: () => class {} } as never,
  };
}

describe('AUTO-46 · token largo de la app de fichaje (scope fichaje)', () => {
  const jwt = new JwtService({ secret: 'test' });
  const activo = { id: 1, email: 'a@b.c', name: 'A', passwordHash: 'x', role: 'admin', active: true };
  const guard = new JwtAuthGuard(new Reflector(), jwt, { findById: async () => activo });

  it('un token de fichaje NO abre una ruta del panel', async () => {
    const t = await jwt.signAsync({ sub: 1, email: 'a@b.c', name: 'A', role: 'admin', scope: 'fichaje' });
    await expect(guard.canActivate(contexto(t, false).ctx)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('un token de fichaje SÍ abre las rutas marcadas para fichar', async () => {
    const t = await jwt.signAsync({ sub: 1, email: 'a@b.c', name: 'A', role: 'admin', scope: 'fichaje' });
    const { ctx, req } = contexto(t, true);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect((req.user as { scope: string }).scope).toBe('fichaje');
  });

  it('un token normal del panel sigue abriendo todo', async () => {
    const t = await jwt.signAsync({ sub: 1, email: 'a@b.c', name: 'A', role: 'admin' });
    await expect(guard.canActivate(contexto(t, false).ctx)).resolves.toBe(true);
    await expect(guard.canActivate(contexto(t, true).ctx)).resolves.toBe(true);
  });
});
