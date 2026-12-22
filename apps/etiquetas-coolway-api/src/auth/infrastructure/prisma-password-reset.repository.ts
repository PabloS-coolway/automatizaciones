import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/db/prisma.service';
import { PasswordResetRepository } from '../application/recuperar.port';

/** AUTO-86 · Enlaces de «he olvidado mi contraseña» en Postgres. */
@Injectable()
export class PrismaPasswordResetRepository implements PasswordResetRepository {
  constructor(private readonly prisma: PrismaService) {}

  async reemplazar(userId: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.passwordReset.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.passwordReset.create({ data: { userId, tokenHash, expiresAt } }),
    ]);
  }

  buscar(tokenHash: string) {
    return this.prisma.passwordReset.findUnique({ where: { tokenHash }, select: { id: true, userId: true, expiresAt: true, usedAt: true } });
  }

  async marcarUsado(id: number, tx?: Prisma.TransactionClient): Promise<boolean> {
    const r = await (tx ?? this.prisma).passwordReset.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
    return r.count === 1;
  }
}
