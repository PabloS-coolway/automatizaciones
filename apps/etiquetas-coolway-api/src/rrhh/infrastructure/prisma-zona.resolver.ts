import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/db/prisma.service';
import { ZonaResolver, zonaVigente } from '../application/zona.port';
import { claveDiaEn, ymdDeFechaBd, ZONA_POR_DEFECTO } from '../domain/zona-horaria';

/**
 * AUTO-46 · Adapter: zona del trabajador = la de su tienda vigente en esa fecha según `hr_center_zona` (historial con
 * fecha de efecto). Sin tienda o sin historial: la zona actual de la tienda o Europe/Madrid.
 */
@Injectable()
export class PrismaZonaResolver implements ZonaResolver {
  constructor(private readonly prisma: PrismaService) {}

  async zonaDe(employeeId: number, en: Date): Promise<string> {
    return (await this.zonasDe([employeeId], en)).get(employeeId) ?? ZONA_POR_DEFECTO;
  }

  async zonasDe(employeeIds: number[], en: Date): Promise<Map<number, string>> {
    const out = new Map<number, string>();
    if (employeeIds.length === 0) return out;
    const empleados = await this.prisma.employee.findMany({
      where: { id: { in: employeeIds } },
      select: { id: true, center: { select: { timeZone: true, zonas: { select: { timeZone: true, desde: true } } } } },
    });
    for (const e of empleados) {
      if (!e.center) {
        out.set(e.id, ZONA_POR_DEFECTO);
        continue;
      }
      const historial = e.center.zonas.map((z) => ({ timeZone: z.timeZone, desde: ymdDeFechaBd(z.desde) }));
      out.set(e.id, historial.length ? zonaVigente(historial, en, claveDiaEn) : e.center.timeZone);
    }
    for (const id of employeeIds) if (!out.has(id)) out.set(id, ZONA_POR_DEFECTO);
    return out;
  }

  async zonaDeCentro(centerId: number, en: Date): Promise<string> {
    const c = await this.prisma.center.findUnique({ where: { id: centerId }, select: { timeZone: true, zonas: { select: { timeZone: true, desde: true } } } });
    if (!c) return ZONA_POR_DEFECTO;
    const historial = c.zonas.map((z) => ({ timeZone: z.timeZone, desde: ymdDeFechaBd(z.desde) }));
    return historial.length ? zonaVigente(historial, en, claveDiaEn) : c.timeZone;
  }
}
