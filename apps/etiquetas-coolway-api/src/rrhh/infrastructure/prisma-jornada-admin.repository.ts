import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/db/prisma.service';
import { HorarioTiendaRow, JornadaAdminRepository } from '../application/jornada-admin.port';
import { TurnoRow } from '../application/jornada.port';
import type { FilaHorarioSemanal, Tramo } from '../domain/horario-tienda';
import type { LimitesConvenio, Turno } from '../domain/limites-jornada';
import { fechaBdDeYmd, ymdDeFechaBd } from '../domain/zona-horaria';
import { tramosDeExcepcion } from './prisma-jornada.repository';

const toTurno = (t: { employeeId: number; fecha: Date; inicio: number; fin: number; descansoMin: number }): TurnoRow => ({
  employeeId: t.employeeId,
  fecha: ymdDeFechaBd(t.fecha),
  inicio: t.inicio,
  fin: t.fin,
  descansoMin: t.descansoMin,
});

/** AUTO-46 · Adapter Prisma de las pantallas del panel del control de jornada. */
@Injectable()
export class PrismaJornadaAdminRepository implements JornadaAdminRepository {
  constructor(private readonly prisma: PrismaService) {}

  async horarioTienda(centerId: number, excepcionesDesde: string): Promise<HorarioTiendaRow | null> {
    const c = await this.prisma.center.findUnique({
      where: { id: centerId },
      include: {
        horarios: true,
        zonas: { orderBy: { desde: 'desc' } },
        excepciones: { where: { fecha: { gte: fechaBdDeYmd(excepcionesDesde) } }, orderBy: { fecha: 'asc' } },
      },
    });
    if (!c) return null;
    return {
      centerId: c.id,
      centro: c.name,
      zona: c.timeZone,
      controlJornada: c.controlJornada,
      zonas: c.zonas.map((z) => ({ timeZone: z.timeZone, desde: ymdDeFechaBd(z.desde), actorEmail: z.actorEmail })),
      semanal: c.horarios.map((h) => ({ diaSemana: h.diaSemana, abre: h.abre, cierra: h.cierra })),
      excepciones: c.excepciones.map((e) => ({ fecha: ymdDeFechaBd(e.fecha), cerrado: e.cerrado, tramos: tramosDeExcepcion(e), motivo: e.motivo })),
    };
  }

  async guardarHorarioSemanal(centerId: number, filas: FilaHorarioSemanal[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.centerHorario.deleteMany({ where: { centerId } }),
      this.prisma.centerHorario.createMany({ data: filas.map((f) => ({ centerId, diaSemana: f.diaSemana, abre: f.abre, cierra: f.cierra })) }),
    ]);
  }

  async guardarZona(centerId: number, timeZone: string, desde: string, actorEmail: string, zonaVigente: string): Promise<void> {
    const fecha = fechaBdDeYmd(desde);
    await this.prisma.$transaction([
      this.prisma.centerZona.upsert({
        where: { centerId_desde: { centerId, desde: fecha } },
        create: { centerId, timeZone, desde: fecha, actorEmail },
        update: { timeZone, actorEmail },
      }),
      this.prisma.center.update({ where: { id: centerId }, data: { timeZone: zonaVigente } }),
    ]);
  }

  async contarTurnosDesde(centerId: number, desde: string): Promise<number> {
    return this.prisma.turno.count({ where: { fecha: { gte: fechaBdDeYmd(desde) }, employee: { centerId } } });
  }

  async guardarExcepcionApertura(centerId: number, e: { fecha: string; cerrado: boolean; tramos: Tramo[]; motivo: string | null }, actorEmail: string): Promise<void> {
    const [t1, t2] = e.cerrado ? [] : e.tramos;
    const datos = { cerrado: e.cerrado, abre1: t1?.abre ?? null, cierra1: t1?.cierra ?? null, abre2: t2?.abre ?? null, cierra2: t2?.cierra ?? null, motivo: e.motivo, actorEmail };
    const fecha = fechaBdDeYmd(e.fecha);
    await this.prisma.centerExcepcion.upsert({ where: { centerId_fecha: { centerId, fecha } }, create: { centerId, fecha, ...datos }, update: datos });
  }

  async borrarExcepcionApertura(centerId: number, fecha: string): Promise<boolean> {
    const r = await this.prisma.centerExcepcion.deleteMany({ where: { centerId, fecha: fechaBdDeYmd(fecha) } });
    return r.count > 0;
  }

  async controlCentro(centerId: number, activo: boolean): Promise<void> {
    await this.prisma.center.update({ where: { id: centerId }, data: { controlJornada: activo } });
  }

  async controlEmpleado(employeeId: number, activo: boolean | null): Promise<void> {
    await this.prisma.employee.update({ where: { id: employeeId }, data: { controlJornada: activo } });
  }

  async limitesConvenio(convenioId: number): Promise<(LimitesConvenio & { nombre: string }) | null> {
    const c = await this.prisma.convenio.findUnique({ where: { id: convenioId } });
    return c ? { nombre: c.name, maxMinDia: c.maxMinDia, maxMinSemana: c.maxMinSemana, descansoMinEntreJornadas: c.descansoMinEntreJornadas, margenMinEntrada: c.margenMinEntrada } : null;
  }

  async guardarLimitesConvenio(convenioId: number, l: LimitesConvenio): Promise<void> {
    await this.prisma.convenio.update({
      where: { id: convenioId },
      data: { maxMinDia: l.maxMinDia ?? null, maxMinSemana: l.maxMinSemana ?? null, descansoMinEntreJornadas: l.descansoMinEntreJornadas ?? null, margenMinEntrada: l.margenMinEntrada ?? null },
    });
  }

  async turnosDe(employeeIds: number[], desde: string, hasta: string): Promise<TurnoRow[]> {
    if (employeeIds.length === 0) return [];
    const filas = await this.prisma.turno.findMany({
      where: { employeeId: { in: employeeIds }, fecha: { gte: fechaBdDeYmd(desde), lte: fechaBdDeYmd(hasta) } },
      orderBy: [{ employeeId: 'asc' }, { fecha: 'asc' }],
    });
    return filas.map(toTurno);
  }

  async guardarTurno(employeeId: number, fecha: string, turno: Turno, actorEmail: string): Promise<TurnoRow> {
    const f = fechaBdDeYmd(fecha);
    const datos = { inicio: turno.inicio, fin: turno.fin, descansoMin: turno.descansoMin, actorEmail };
    return toTurno(await this.prisma.turno.upsert({ where: { employeeId_fecha: { employeeId, fecha: f } }, create: { employeeId, fecha: f, ...datos }, update: datos }));
  }

  async borrarTurno(employeeId: number, fecha: string): Promise<TurnoRow | null> {
    const f = fechaBdDeYmd(fecha);
    const t = await this.prisma.turno.findUnique({ where: { employeeId_fecha: { employeeId, fecha: f } } });
    if (!t) return null;
    await this.prisma.turno.delete({ where: { id: t.id } });
    return toTurno(t);
  }

  async excepcionesJornadaDe(employeeIds: number[], desde: string, hasta: string): Promise<{ employeeId: number; fecha: string; motivo: string; actorEmail: string }[]> {
    if (employeeIds.length === 0) return [];
    const filas = await this.prisma.excepcionJornada.findMany({ where: { employeeId: { in: employeeIds }, fecha: { gte: fechaBdDeYmd(desde), lte: fechaBdDeYmd(hasta) } } });
    return filas.map((e) => ({ employeeId: e.employeeId, fecha: ymdDeFechaBd(e.fecha), motivo: e.motivo, actorEmail: e.actorEmail }));
  }

  async guardarExcepcionJornada(employeeId: number, fecha: string, motivo: string, actorEmail: string): Promise<void> {
    const f = fechaBdDeYmd(fecha);
    await this.prisma.excepcionJornada.upsert({ where: { employeeId_fecha: { employeeId, fecha: f } }, create: { employeeId, fecha: f, motivo, actorEmail }, update: { motivo, actorEmail } });
  }

  async centroExiste(centerId: number): Promise<{ id: number; nombre: string } | null> {
    const c = await this.prisma.center.findUnique({ where: { id: centerId }, select: { id: true, name: true } });
    return c ? { id: c.id, nombre: c.name } : null;
  }
}
