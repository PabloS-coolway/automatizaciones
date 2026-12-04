import { convenioEfectivo } from '../domain/convenio-efectivo';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/db/prisma.service';
import { ConfigJornada, DatosPin, EntradaApertura, JornadaRepository, TurnoRow } from '../application/jornada.port';
import type { Tramo } from '../domain/horario-tienda';
import { fechaBdDeYmd, ymdDeFechaBd } from '../domain/zona-horaria';

/** Tramos de una excepción de apertura guardada en columnas (abre1/cierra1, abre2/cierra2). */
export function tramosDeExcepcion(e: { abre1: number | null; cierra1: number | null; abre2: number | null; cierra2: number | null }): Tramo[] {
  const t: Tramo[] = [];
  if (e.abre1 != null && e.cierra1 != null) t.push({ abre: e.abre1, cierra: e.cierra1 });
  if (e.abre2 != null && e.cierra2 != null) t.push({ abre: e.abre2, cierra: e.cierra2 });
  return t;
}

/** AUTO-46 · Adapter Prisma del control de jornada. */
@Injectable()
export class PrismaJornadaRepository implements JornadaRepository {
  constructor(private readonly prisma: PrismaService) {}

  async config(employeeId: number): Promise<ConfigJornada | null> {
    const e = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        weeklyMinutes: true,
        centerId: true,
        controlJornada: true,
        center: { select: { controlJornada: true, zone: { select: { convenio: true } } } },
        convenio: true, // AUTO-50 · convenio propio (manda sobre el de la zona)
      },
    });
    if (!e) return null;
    const conv = convenioEfectivo(e.convenio, e.center?.zone?.convenio).convenio;
    return {
      employeeId: e.id,
      weeklyMinutes: e.weeklyMinutes,
      centerId: e.centerId,
      controlEmpleado: e.controlJornada,
      controlCentro: e.center?.controlJornada ?? false,
      convenio: conv
        ? { maxMinDia: conv.maxMinDia, maxMinSemana: conv.maxMinSemana, descansoMinEntreJornadas: conv.descansoMinEntreJornadas, margenMinEntrada: conv.margenMinEntrada }
        : null,
    };
  }

  async turnos(employeeId: number, desde: string, hasta: string): Promise<TurnoRow[]> {
    const filas = await this.prisma.turno.findMany({
      where: { employeeId, fecha: { gte: fechaBdDeYmd(desde), lte: fechaBdDeYmd(hasta) } },
      orderBy: { fecha: 'asc' },
    });
    return filas.map((t) => ({ employeeId: t.employeeId, fecha: ymdDeFechaBd(t.fecha), inicio: t.inicio, fin: t.fin, descansoMin: t.descansoMin }));
  }

  async excepcion(employeeId: number, fecha: string): Promise<{ motivo: string } | null> {
    const e = await this.prisma.excepcionJornada.findUnique({ where: { employeeId_fecha: { employeeId, fecha: fechaBdDeYmd(fecha) } } });
    return e ? { motivo: e.motivo } : null;
  }

  async apertura(centerId: number, fecha: string): Promise<EntradaApertura> {
    const dia = fechaBdDeYmd(fecha);
    const [semanal, excepcion, festivo] = await Promise.all([
      this.prisma.centerHorario.findMany({ where: { centerId } }),
      this.prisma.centerExcepcion.findUnique({ where: { centerId_fecha: { centerId, fecha: dia } } }),
      // Festivo de la tienda o general (centerId null).
      this.prisma.holiday.findFirst({ where: { date: dia, OR: [{ centerId }, { centerId: null }] } }),
    ]);
    return {
      semanal: semanal.map((h) => ({ diaSemana: h.diaSemana, abre: h.abre, cierra: h.cierra })),
      excepcion: excepcion ? { cerrado: excepcion.cerrado, tramos: tramosDeExcepcion(excepcion) } : null,
      festivo: festivo?.name ?? null,
    };
  }

  async bloquear(employeeId: number, tx: Prisma.TransactionClient): Promise<void> {
    await tx.$queryRaw`SELECT id FROM hr_employee WHERE id = ${employeeId} FOR UPDATE`;
  }

  async datosPin(employeeId: number): Promise<DatosPin | null> {
    const e = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { pinHash: true, pinIntentos: true, pinBloqueadoHasta: true } });
    return e ? { pinHash: e.pinHash, intentos: e.pinIntentos, bloqueadoHasta: e.pinBloqueadoHasta } : null;
  }

  async guardarPin(employeeId: number, pinHash: string | null): Promise<void> {
    await this.prisma.employee.update({ where: { id: employeeId }, data: { pinHash, pinIntentos: 0, pinBloqueadoHasta: null } });
  }

  async registrarIntentosPin(employeeId: number, intentos: number, bloqueadoHasta: Date | null): Promise<void> {
    await this.prisma.employee.update({ where: { id: employeeId }, data: { pinIntentos: intentos, pinBloqueadoHasta: bloqueadoHasta } });
  }
}

