import { Injectable } from '@nestjs/common';
import { Marca } from '@yorga/contracts';
import { MasterReference } from '../../domain/model/reference';
import { PrismaService } from './prisma.service';

/** Lee el maestro desde Postgres (tabla `reference`). */
@Injectable()
export class DbMasterReader {
  constructor(private readonly prisma: PrismaService) {}

  /** AUTO-45 · Con `marca`, solo las filas de esa marca (un pedido de Ulanka no ve los códigos de Coolway). */
  async readAll(marca?: Marca): Promise<MasterReference[]> {
    const rows = await this.prisma.reference.findMany(marca ? { where: { marca } } : undefined);
    return rows.map((r) => ({
      style: r.style,
      color: r.color,
      ref: r.ref,
      size: r.size,
      tallaSap: r.tallaSap ?? undefined,
      tallaTiendas: r.tallaTiendas ?? undefined,
      sku: r.sku,
      ean13: r.ean13 ?? undefined,
      upc: r.upc ?? undefined,
      colorNameWeb: r.colorNameWeb ?? undefined,
    }));
  }
}
