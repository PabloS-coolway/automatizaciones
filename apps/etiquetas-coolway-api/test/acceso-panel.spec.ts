import { HttpException, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from '../src/auth/interface/http/jwt-auth.guard';
import { AuthService } from '../src/auth/application/auth.service';
import { LimiteIntentos, POR_CORREO } from '../src/auth/application/limite-intentos';
import { RecuperarPasswordService, CADUCIDAD_ENLACE_MS } from '../src/auth/application/recuperar-password.service';
import { PasswordResetRepository, MailSender } from '../src/auth/application/recuperar.port';
import { User, puedeEntrar } from '../src/auth/domain/user';
import { RoleRepository } from '../src/auth/application/role.port';

const ana = (cambios: Partial<User> = {}): User => ({
  id: 1, email: 'ana@grupoyorga.com', name: 'Ana', passwordHash: 'H(buena123)', role: 'operador', active: true, bajaRrhh: false, ...cambios,
});
const hasher = { hash: async (p: string) => `H(${p})`, compare: async (p: string, h: string) => h === `H(${p})` };

describe('AUTO-86 · quién puede entrar', () => {
  it('activo y sin baja: sí', () => expect(puedeEntrar(ana())).toBe(true));
  it('de baja en RRHH: no, aunque el usuario siga activo', () => expect(puedeEntrar(ana({ bajaRrhh: true }))).toBe(false));
  it('usuario desactivado: no', () => expect(puedeEntrar(ana({ active: false }))).toBe(false));
  it('interno de la tablet de fichaje: no', () => expect(puedeEntrar(ana({ email: 'yorga-123@FICHAJE.invalid' }))).toBe(false));
});

describe('AUTO-86 · el guard mira el usuario en cada petición', () => {
  const jwt = new JwtService({ secret: 'test' });
  const ctx = (token: string) => {
    const req: Record<string, unknown> = { headers: { authorization: `Bearer ${token}` } };
    return { req, ctx: { switchToHttp: () => ({ getRequest: () => req }), getHandler: () => () => 0, getClass: () => class {} } as never };
  };
  const token = () => jwt.signAsync({ sub: 1, email: 'ana@grupoyorga.com', name: 'Ana', role: 'admin' });
  const guardCon = (u: User | null) => new JwtAuthGuard(new Reflector(), jwt, { findById: async () => u });

  it('con un token aún válido, una baja en RRHH saca al usuario', async () => {
    await expect(guardCon(ana({ bajaRrhh: true })).canActivate(ctx(await token()).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('con un token aún válido, un usuario desactivado queda fuera', async () => {
    await expect(guardCon(ana({ active: false })).canActivate(ctx(await token()).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('un usuario borrado queda fuera', async () => {
    await expect(guardCon(null).canActivate(ctx(await token()).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('aplica el rol ACTUAL, no el del token (el token dice admin, ahora es operador)', async () => {
    const { ctx: c, req } = ctx(await token());
    await expect(guardCon(ana()).canActivate(c)).resolves.toBe(true);
    expect((req.user as { role: string }).role).toBe('operador');
  });
});

describe('AUTO-86 · login', () => {
  const jwt = new JwtService({ secret: 'test' });
  const roles = { featuresOf: async () => [] } as unknown as RoleRepository;
  const svc = (u: User) =>
    new AuthService({ findByEmail: async () => u, findById: async () => u } as never, hasher, roles, jwt);

  it('quien está de baja en RRHH no entra ni con la contraseña buena', async () => {
    await expect(svc(ana({ bajaRrhh: true })).login('ana@grupoyorga.com', 'buena123')).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('quien está activo entra', async () => {
    await expect(svc(ana()).login('ana@grupoyorga.com', 'buena123')).resolves.toHaveProperty('token');
  });
});

describe('AUTO-86 · límite de intentos', () => {
  it('tras 5 fallos seguidos bloquea 15 minutos; después se puede volver a probar', () => {
    let t = 0;
    const l = new LimiteIntentos(() => t);
    for (let i = 0; i < 5; i++) { l.comprobar('correo:ana'); l.fallo('correo:ana', POR_CORREO); }
    expect(() => l.comprobar('correo:ana')).toThrow(HttpException);
    try { l.comprobar('correo:ana'); } catch (e) { expect((e as HttpException).getStatus()).toBe(429); expect((e as Error).message).toMatch(/15 minutos/); }
    t = 15 * 60_000 + 1;
    expect(() => l.comprobar('correo:ana')).not.toThrow();
  });
  it('4 fallos no bloquean, y un acierto pone el contador a cero', () => {
    const l = new LimiteIntentos(() => 0);
    for (let i = 0; i < 4; i++) l.fallo('correo:ana', POR_CORREO);
    expect(() => l.comprobar('correo:ana')).not.toThrow();
    l.acierto('correo:ana');
    for (let i = 0; i < 4; i++) l.fallo('correo:ana', POR_CORREO);
    expect(() => l.comprobar('correo:ana')).not.toThrow();
  });
  it('cada correo cuenta por su lado', () => {
    const l = new LimiteIntentos(() => 0);
    for (let i = 0; i < 5; i++) l.fallo('correo:ana', POR_CORREO);
    expect(() => l.comprobar('correo:luis')).not.toThrow();
  });
});

describe('AUTO-86 · recuperar la contraseña', () => {
  function montar(u: User | null = ana(), opciones: { correo?: boolean; appUrl?: string | null } = {}) {
    let t = 1_000_000;
    const enlaces: { id: number; userId: number; tokenHash: string; expiresAt: Date; usedAt: Date | null }[] = [];
    const repo: PasswordResetRepository = {
      reemplazar: async (userId, tokenHash, expiresAt) => {
        enlaces.filter((e) => e.userId === userId && !e.usedAt).forEach((e) => (e.usedAt = new Date(t)));
        enlaces.push({ id: enlaces.length + 1, userId, tokenHash, expiresAt, usedAt: null });
      },
      buscar: async (h) => enlaces.find((e) => e.tokenHash === h) ?? null,
      marcarUsado: async (id) => {
        const e = enlaces.find((x) => x.id === id);
        if (!e || e.usedAt) return false;
        e.usedAt = new Date(t);
        return true;
      },
    };
    const enviados: { para: string; texto: string; html: string }[] = [];
    const correo: MailSender = { configurado: () => opciones.correo ?? true, enviar: async (m) => void enviados.push(m) };
    const guardados: string[] = [];
    const users = {
      findByEmail: async (e: string) => (u && e === u.email ? u : null),
      findById: async () => u,
      update: async (_id: number, d: { passwordHash?: string }) => { if (d.passwordHash) guardados.push(d.passwordHash); return u!; },
    };
    const svc = new RecuperarPasswordService(users, repo, hasher, correo, opciones.appUrl === undefined ? 'https://inicio.grupoyorga.com/' : opciones.appUrl, () => new Date(t));
    const tokenDe = (i = enviados.length - 1) => new URL(enviados[i].texto.match(/https:\S+/)![0]).searchParams.get('token')!;
    return { svc, enviados, guardados, tokenDe, avanzar: (ms: number) => (t += ms) };
  }

  it('manda un enlace con APP_URL y el token deja poner contraseña una sola vez', async () => {
    const m = montar();
    await m.svc.pedir(' ANA@grupoyorga.com ');
    expect(m.enviados).toHaveLength(1);
    expect(m.enviados[0].texto).toContain('https://inicio.grupoyorga.com/restablecer?token=');
    await m.svc.restablecer(m.tokenDe(), 'nueva1234');
    expect(m.guardados).toEqual(['H(nueva1234)']);
    await expect(m.svc.restablecer(m.tokenDe(), 'otra12345')).rejects.toBeInstanceOf(BadRequestException);
  });
  it('el enlace caduca a la hora', async () => {
    const m = montar();
    await m.svc.pedir('ana@grupoyorga.com');
    m.avanzar(CADUCIDAD_ENLACE_MS);
    await expect(m.svc.restablecer(m.tokenDe(), 'nueva1234')).rejects.toBeInstanceOf(BadRequestException);
  });
  it('pedir otro anula el anterior', async () => {
    const m = montar();
    await m.svc.pedir('ana@grupoyorga.com');
    await m.svc.pedir('ana@grupoyorga.com');
    await expect(m.svc.restablecer(m.tokenDe(0), 'nueva1234')).rejects.toBeInstanceOf(BadRequestException);
    await expect(m.svc.restablecer(m.tokenDe(1), 'nueva1234')).resolves.toBeUndefined();
  });
  it('a un correo que no existe o de baja no le manda nada, y no lo dice', async () => {
    const m = montar(ana({ bajaRrhh: true }));
    await expect(m.svc.pedir('ana@grupoyorga.com')).resolves.toBeUndefined();
    await expect(m.svc.pedir('nadie@grupoyorga.com')).resolves.toBeUndefined();
    expect(m.enviados).toHaveLength(0);
  });
  it('sin correo o sin APP_URL no está disponible y no manda nada', async () => {
    for (const o of [{ correo: false }, { appUrl: null }]) {
      const m = montar(ana(), o);
      expect(m.svc.disponible()).toBe(false);
      await m.svc.pedir('ana@grupoyorga.com');
      expect(m.enviados).toHaveLength(0);
    }
  });
  it('rechaza contraseñas cortas y tokens inventados', async () => {
    const m = montar();
    await expect(m.svc.restablecer('inventado', 'nueva1234')).rejects.toBeInstanceOf(BadRequestException);
    await expect(m.svc.restablecer('x', '123')).rejects.toThrow(/al menos 6/);
  });
});
