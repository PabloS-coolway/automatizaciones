import { Injectable } from '@nestjs/common';
import { convenioEfectivo } from '../domain/convenio-efectivo';
import { PrismaService } from '../../infrastructure/db/prisma.service';
import { AbsenceTypeInput, ConvenioPermisoInput } from '../domain/convenio-permisos';
import { ConvenioPermisosRepository, EmpleadoConvenioChain } from '../application/convenio-permisos.port';

/**
 * REQ-012 · Adapter Prisma del resolver de permisos. La cadena convenio se deriva por
 * `employee.center.zone.convenio` (la zona vive en el centro, decisión de diseño); desde AUTO-50 manda el convenio
 * propio de la persona si lo tiene. Se verifica contra Postgres.
 */
@Injectable()
export class PrismaConvenioPermisosRepository implements ConvenioPermisosRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findEmployeeChain(employeeId: number): Promise<EmpleadoConvenioChain | null> {
    const emp = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        convenio: { select: { id: true, name: true } }, // AUTO-50 · convenio propio
        center: {
          select: {
            zone: {
              select: { id: true, name: true, convenio: { select: { id: true, name: true } } },
            },
          },
        },
      },
    });
    if (!emp) return null;

    const zone = emp.center?.zone ?? null;
    // AUTO-50 · Manda el convenio propio de la persona (listado de nóminas); si no tiene, el de la zona de su centro.
    const conv = convenioEfectivo(emp.convenio, zone?.convenio).convenio;
    return {
      employeeId: emp.id,
      zona: zone ? { id: zone.id, name: zone.name } : null,
      convenio: conv ? { id: conv.id, name: conv.name } : null,
    };
  }

  async listConvenioPermisos(convenioId: number): Promise<ConvenioPermisoInput[]> {
    const rows = await this.prisma.convenioPermiso.findMany({
      where: { convenioId },
      orderBy: { absenceType: { name: 'asc' } },
      select: {
        diasMax: true,
        remunerado: true,
        absenceType: {
          select: { id: true, name: true, computesBalance: true, requiresApproval: true, requiresAttachment: true },
        },
      },
    });
    return rows.map((r) => ({
      absenceType: r.absenceType,
      diasMax: r.diasMax,
      remunerado: r.remunerado,
    }));
  }

  async listGlobalAbsenceTypes(): Promise<AbsenceTypeInput[]> {
    return this.prisma.absenceType.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, computesBalance: true, requiresApproval: true, requiresAttachment: true },
    });
  }
}
