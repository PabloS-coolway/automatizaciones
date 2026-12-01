import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/db/prisma.service';
import { EmpleadoTablet, TabletRepository, TabletRow } from '../application/tablet.port';

type Fila = { id: number; centerId: number; nombre: string; activa: boolean; ultimoUso: Date | null; createdAt: Date; center: { name: string } };
const toRow = (t: Fila): TabletRow => ({ id: t.id, centerId: t.centerId, centro: t.center.name, nombre: t.nombre, activa: t.activa, ultimoUso: t.ultimoUso, createdAt: t.createdAt });
const INCLUDE = { center: { select: { name: true } } } as const;

/** AUTO-46 · Adapter Prisma de las tablets de tienda. */
@Injectable()
export class PrismaTabletRepository implements TabletRepository {
  constructor(private readonly prisma: PrismaService) {}

  async crear(input: { centerId: number; nombre: string; tokenHash: string; actorEmail: string }): Promise<TabletRow> {
    return toRow(await this.prisma.tablet.create({ data: input, include: INCLUDE }));
  }

  async listar(centerIds?: number[]): Promise<TabletRow[]> {
    const filas = await this.prisma.tablet.findMany({ where: centerIds ? { centerId: { in: centerIds } } : {}, include: INCLUDE, orderBy: [{ activa: 'desc' }, { createdAt: 'desc' }] });
    return filas.map(toRow);
  }

  async porId(id: number): Promise<TabletRow | null> {
    const t = await this.prisma.tablet.findUnique({ where: { id }, include: INCLUDE });
    return t ? toRow(t) : null;
  }

  async porHash(tokenHash: string): Promise<TabletRow | null> {
    const t = await this.prisma.tablet.findUnique({ where: { tokenHash }, include: INCLUDE });
    return t ? toRow(t) : null;
  }

  async desactivar(id: number): Promise<TabletRow> {
    return toRow(await this.prisma.tablet.update({ where: { id }, data: { activa: false }, include: INCLUDE }));
  }

  async marcarUso(id: number, cuando: Date): Promise<void> {
    await this.prisma.tablet.update({ where: { id }, data: { ultimoUso: cuando } });
  }

  async empleadosPorCodigo(codigo: string): Promise<EmpleadoTablet[]> {
    const filas = await this.prisma.employee.findMany({
      where: { employeeCode: codigo, active: true },
      select: { id: true, userId: true, fullName: true, companyId: true, centerId: true, active: true },
    });
    return filas;
  }
}
