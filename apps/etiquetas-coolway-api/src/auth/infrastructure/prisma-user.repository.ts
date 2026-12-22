import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/db/prisma.service';
import { Role, User } from '../domain/user';
import { UserRepository } from '../application/ports';

/** AUTO-86 · Lo que se lee de la ficha para saber si está de baja en RRHH. */
const CON_FICHA = { employee: { select: { active: true } } } as const;

function aUsuario(u: Prisma.UserGetPayload<{ include: typeof CON_FICHA }>): User {
  const { employee, ...resto } = u;
  return { ...resto, bajaRrhh: employee ? !employee.active : false };
}

/** Adapter: usuarios en Postgres vía Prisma. */
@Injectable()
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<User | null> {
    const u = await this.prisma.user.findUnique({ where: { email }, include: CON_FICHA });
    return u && aUsuario(u);
  }

  async findById(id: number): Promise<User | null> {
    const u = await this.prisma.user.findUnique({ where: { id }, include: CON_FICHA });
    return u && aUsuario(u);
  }

  create(input: { email: string; name: string; passwordHash: string; role: Role }, tx?: Prisma.TransactionClient): Promise<User> {
    return (tx ?? this.prisma).user.create({ data: input });
  }

  update(id: number, data: { role?: Role; active?: boolean; passwordHash?: string }, tx?: Prisma.TransactionClient): Promise<User> {
    return (tx ?? this.prisma).user.update({ where: { id }, data });
  }

  async list(): Promise<User[]> {
    const us = await this.prisma.user.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }], include: CON_FICHA });
    return us.map(aUsuario);
  }

  count(): Promise<number> {
    return this.prisma.user.count();
  }
}
