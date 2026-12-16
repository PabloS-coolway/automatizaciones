import { convenioEfectivo } from '../domain/convenio-efectivo';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/db/prisma.service';
import { ConfigJornada, DatosPin, DuenoHorario, EntradaApertura, JornadaRepository, TurnoRow } from '../application/jornada.port';
import { completarConHabitual, type DiaHabitual } from '../domain/horario-habitual';
import type { Tramo } from '../domain/horario-tienda';
import { fechaBdDeYmd, sumarDias, ymdDeFechaBd } from '../domain/zona-horaria';

/** Tramos de una excepción de apertura guardada en columnas (abre1/cierra1, abre2/cierra2). */
export function tramosDeExcepcion(e: { abre1: number | null; cierra1: number | null; abre2: number | null; cierra2: number | null }): Tramo[] {
  const t: Tramo[] = [];
  if (e.abre1 != null && e.cierra1 != null) t.push({ abre: e.abre1, cierra: e.cierra1 });
  if (e.abre2 != null && e.cierra2 != null) t.push({ abre: e.abre2, cierra: e.cierra2 });
  return t;
}

const aDia = (h: { diaSemana: number; entradaDesde: number; entradaHasta: number; netoMin: number; descansoMin: number }): DiaHabitual => ({
  diaSemana: h.diaSemana,
  entradaDesde: h.entradaDesde,
  entradaHasta: h.entradaHasta,
  netoMin: h.netoMin,
  descansoMin: h.descansoMin,
});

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
    const gte = fechaBdDeYmd(desde);
    const lte = fechaBdDeYmd(hasta);
    const [filas, emp] = await Promise.all([
      this.prisma.turno.findMany({ where: { employeeId, fecha: { gte, lte } }, orderBy: { fecha: 'asc' } }),
      this.prisma.employee.findUnique({
        where: { id: employeeId },
        select: { centerId: true, horarioHabitual: true, department: { select: { horarioHabitual: true } } },
      }),
    ]);
    const cuadrante = filas.map((t) => ({ fecha: ymdDeFechaBd(t.fecha), inicio: t.inicio, fin: t.fin, descansoMin: t.descansoMin }));
    const persona = (emp?.horarioHabitual ?? []).map(aDia);
    const departamento = (emp?.department?.horarioHabitual ?? []).map(aDia);
    // AUTO-49 · Sin horario habitual no hace falta mirar festivos ni ausencias: solo el cuadrante.
    if (!persona.length && !departamento.length) return cuadrante.map((t) => ({ employeeId, ...t, origen: 'CUADRANTE' as const }));

    const [festivos, ausencias] = await Promise.all([
      this.prisma.holiday.findMany({ where: { date: { gte, lte }, OR: [{ centerId: null }, ...(emp?.centerId != null ? [{ centerId: emp.centerId }] : [])] }, select: { date: true } }),
      this.prisma.absence.findMany({ where: { employeeId, status: 'APPROVED', startDate: { lte }, endDate: { gte } }, select: { startDate: true, endDate: true, halfDay: true } }),
    ]);
    const diasAusencia = new Set<string>();
    for (const a of ausencias) {
      if (a.halfDay) continue; // medio día: el horario habitual sigue (se ficha la otra mitad)
      for (let d = ymdDeFechaBd(a.startDate), fin = ymdDeFechaBd(a.endDate); d <= fin; d = sumarDias(d, 1)) diasAusencia.add(d);
    }
    const fechas: string[] = [];
    for (let d = desde; d <= hasta; d = sumarDias(d, 1)) fechas.push(d);
    return completarConHabitual({
      fechas,
      cuadrante,
      persona,
      departamento,
      festivos: new Set(festivos.map((f) => ymdDeFechaBd(f.date))),
      ausencias: diasAusencia,
    }).map((t) => ({ employeeId, ...t }));
  }

  async horarioHabitual(dueno: DuenoHorario): Promise<DiaHabitual[]> {
    const filas = await this.prisma.horarioHabitual.findMany({ where: dueno, orderBy: { diaSemana: 'asc' } });
    return filas.map(aDia);
  }

  async guardarHorarioHabitual(dueno: DuenoHorario, dias: DiaHabitual[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.horarioHabitual.deleteMany({ where: dueno }),
      ...(dias.length ? [this.prisma.horarioHabitual.createMany({ data: dias.map((d) => ({ ...dueno, ...d })) })] : []),
    ]);
  }

  async tieneHorarioHabitual(employeeId: number): Promise<boolean> {
    const e = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { _count: { select: { horarioHabitual: true } }, department: { select: { _count: { select: { horarioHabitual: true } } } } },
    });
    return Boolean(e && (e._count.horarioHabitual > 0 || (e.department?._count.horarioHabitual ?? 0) > 0));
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

