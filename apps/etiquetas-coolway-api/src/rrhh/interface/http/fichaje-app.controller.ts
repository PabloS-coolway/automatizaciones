import { BadRequestException, Body, CanActivate, ConflictException, Controller, ExecutionContext, ForbiddenException, Get, Inject, Injectable, Post, Query, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { FichajeHoyDto, MarcarDto, SemanaFichajeDto, SesionFichajeDto, TimeEntryDto, TurnoDto } from '@yorga/contracts';
import { JwtPayload } from '../../../auth/application/auth.service';
import { USER_REPOSITORY, UserRepository } from '../../../auth/application/ports';
import { CurrentUser, PermiteTokenFichaje } from '../../../auth/interface/http/decorators';
import { FichajeAppService, HoyApp, SemanaApp } from '../../application/fichaje-app.service';
import { FichajeBloqueadoError, zonaDeFila } from '../../application/fichaje.service';
import { TurnoRow } from '../../application/jornada.port';
import { EmployeeRow, TimeEntryRow } from '../../application/ports';
import { RrhhError, RrhhService } from '../../application/rrhh.service';
import { esMarcaje } from '../../domain/fichaje';
import { desfaseMin, esYmd } from '../../domain/zona-horaria';
import { RrhhActor } from './rrhh.guard';

/** Duración de la sesión de la app de fichaje (el panel sigue con su `JWT_EXPIRES_IN`). */
export const SESION_FICHAJE_DIAS = 30;

/**
 * AUTO-46 · Guard de la app de fichaje: el usuario tiene que estar activo y tener ficha de empleado ACTIVA. Se
 * comprueba en cada petición (no solo al entrar), porque la sesión de la app dura 30 días.
 */
@Injectable()
export class FichajeAppGuard implements CanActivate {
  constructor(
    private readonly rrhh: RrhhService,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const user = req.user as JwtPayload | undefined;
    if (!user) throw new ForbiddenException('No autenticado.');
    const u = await this.users.findById(user.sub);
    if (!u || !u.active) throw new ForbiddenException('Tu usuario está desactivado.');
    const empleado = await this.rrhh.me(user.sub);
    if (!empleado) throw new ForbiddenException('No tienes ficha de empleado en RRHH; habla con RRHH.');
    if (!empleado.active) throw new ForbiddenException('Tu ficha de empleado está dada de baja.');
    req.rrhhActor = empleado;
    return true;
  }
}

const toTurnoDto = (t: TurnoRow | null): TurnoDto | null =>
  t
    ? {
        fecha: t.fecha,
        inicio: t.inicio,
        fin: t.fin,
        descansoMin: t.descansoMin,
        // AUTO-49 · Franja flexible y origen (cuadrante u horario habitual), para que la app lo enseñe.
        ...(t.entradaHasta != null ? { entradaHasta: t.entradaHasta } : {}),
        ...(t.origen ? { origen: t.origen } : {}),
      }
    : null;

export const toEntryDto = (e: TimeEntryRow): TimeEntryDto => {
  const timeZone = zonaDeFila(e);
  return { id: e.id, kind: e.kind as TimeEntryDto['kind'], at: e.at.toISOString(), source: e.source, note: e.note, timeZone, utcOffsetMin: e.utcOffsetMin ?? desfaseMin(e.at, timeZone) };
};

export function toHoyDto(h: HoyApp): FichajeHoyDto {
  return {
    nombre: h.empleado.fullName,
    empresa: h.empleado.company,
    centro: h.empleado.center,
    fecha: h.jornada.fecha,
    zona: h.jornada.zona,
    estado: h.jornada.estado,
    posibles: h.jornada.posibles,
    turno: toTurnoDto(h.turno),
    aperturaHoy: h.aperturaHoy,
    minutosHoy: h.minutosHoy,
    minutosSemana: h.minutosSemana,
    minutosSemanaCorresponden: h.minutosSemanaCorresponden,
    maxMinutosDia: h.maxMinutosDia,
    control: h.control,
    excepcion: h.excepcion,
    aviso: h.aviso ? { at: h.aviso.at.toISOString(), motivo: h.aviso.motivo } : null,
    fichajes: h.jornada.fichajes.map(toEntryDto),
  };
}

const toSemanaDto = (s: SemanaApp): SemanaFichajeDto => ({
  lunes: s.lunes,
  zona: s.zona,
  dias: s.dias.map((d) => ({ fecha: d.fecha, turno: toTurnoDto(d.turno), minutosTrabajados: d.minutosTrabajados })),
  minutosSemanaCorresponden: s.minutosSemanaCorresponden,
});

/** Errores de dominio → HTTP: bloqueo del control de jornada = 409 con el motivo; el resto de errores de RRHH = 400. */
export function traducirFichaje(e: unknown): never {
  if (e instanceof FichajeBloqueadoError) throw new ConflictException({ statusCode: 409, codigo: e.codigo, message: e.message, desde: e.desde?.toISOString() ?? null });
  if (e instanceof RrhhError) throw new BadRequestException(e.message);
  throw e;
}

/**
 * AUTO-46 · API de la app de fichaje (`/fichar`). Acepta el token normal del panel y el token largo de la app
 * (`scope: 'fichaje'`), que solo abre estas rutas.
 */
@Controller('fichaje')
@PermiteTokenFichaje()
@UseGuards(FichajeAppGuard)
export class FichajeAppController {
  constructor(
    private readonly app: FichajeAppService,
    private readonly jwt: JwtService,
  ) {}

  /** Cambia el token del login (12 h) por una sesión de la app de 30 días que solo sirve para fichar. */
  @Post('sesion')
  async sesion(@CurrentUser() user: JwtPayload, @RrhhActor() empleado: EmployeeRow): Promise<SesionFichajeDto> {
    const payload: JwtPayload = { sub: user.sub, email: user.email, name: user.name, role: user.role, scope: 'fichaje' };
    const token = await this.jwt.signAsync(payload, { expiresIn: `${SESION_FICHAJE_DIAS}d` });
    return { token, caduca: new Date(Date.now() + SESION_FICHAJE_DIAS * 86400000).toISOString(), nombre: empleado.fullName };
  }

  @Get('hoy')
  async hoy(@RrhhActor() empleado: EmployeeRow): Promise<FichajeHoyDto> {
    return toHoyDto(await this.app.hoy(empleado));
  }

  @Post('marcar')
  async marcar(@RrhhActor() empleado: EmployeeRow, @Body() dto: MarcarDto): Promise<FichajeHoyDto> {
    if (!esMarcaje(String(dto?.marcaje))) throw new BadRequestException(`Marcaje no válido: "${dto?.marcaje}".`);
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
    const geo = { latitude: num(dto.latitude), longitude: num(dto.longitude), accuracy: num(dto.accuracy) };
    return toHoyDto(await this.app.marcar(empleado, dto.marcaje, 'MOBILE', geo).catch(traducirFichaje));
  }

  @Get('semana')
  async semana(@RrhhActor() empleado: EmployeeRow, @Query('lunes') lunes?: string): Promise<SemanaFichajeDto> {
    if (lunes !== undefined && !esYmd(lunes)) throw new BadRequestException('Fecha inválida (usa YYYY-MM-DD).');
    return toSemanaDto(await this.app.semana(empleado, lunes));
  }
}
