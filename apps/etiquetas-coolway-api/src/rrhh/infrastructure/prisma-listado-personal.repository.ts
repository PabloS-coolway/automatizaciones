import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/db/prisma.service';
import { CambioCondicion, pctTexto } from '../domain/listado-personal';
import type { SociedadCif } from '../domain/sociedad';
import {
  CentroCodigo,
  ConvenioCatalogo,
  ConvenioImport,
  FichaActual,
  FichaListadoData,
  ListadoPersonalRepository,
  MetaHistorial,
} from '../application/listado-personal.port';

/** AUTO-50 · Adapter Prisma del import del listado de personal y del catálogo de convenios. */
@Injectable()
export class PrismaListadoPersonalRepository implements ListadoPersonalRepository {
  constructor(private readonly prisma: PrismaService) {}

  listSociedades(): Promise<SociedadCif[]> {
    return this.prisma.sociedad.findMany({ orderBy: { id: 'asc' } });
  }

  upsertCompany(code: string, name: string, sociedadId?: number): Promise<{ id: number }> {
    return this.prisma.company.upsert({ where: { code }, update: { name, sociedadId }, create: { code, name, sociedadId }, select: { id: true } });
  }

  async existeFicha(companyCode: string, employeeCode: string): Promise<boolean> {
    return (await this.prisma.employee.count({ where: { employeeCode, company: { code: companyCode } } })) > 0;
  }

  upsertCategoria(name: string): Promise<{ id: number }> {
    return this.prisma.categoria.upsert({ where: { name }, update: {}, create: { name }, select: { id: true } });
  }

  upsertContractType(code: string): Promise<{ id: number }> {
    return this.prisma.contractType.upsert({ where: { code }, update: {}, create: { code }, select: { id: true } });
  }

  listCentros(): Promise<CentroCodigo[]> {
    return this.prisma.center.findMany({ select: { id: true, name: true, code: true }, orderBy: { id: 'asc' } });
  }

  listConvenios(): Promise<ConvenioCatalogo[]> {
    return this.prisma.convenio.findMany({ select: { id: true, code: true, name: true, maxMinSemana: true }, orderBy: { id: 'asc' } });
  }

  async findFicha(companyId: number, employeeCode: string): Promise<FichaActual | null> {
    const e = await this.prisma.employee.findUnique({
      where: { companyId_employeeCode: { companyId, employeeCode } },
      select: {
        id: true,
        active: true,
        jornadaPct: true,
        situacion: true,
        categoria: { select: { name: true } },
        contractTypeRef: { select: { code: true } },
        center: { select: { name: true } },
        convenio: { select: { name: true } },
      },
    });
    if (!e) return null;
    return {
      id: e.id,
      active: e.active,
      condiciones: {
        CATEGORIA: e.categoria?.name ?? null,
        JORNADA_PCT: pctTexto(e.jornadaPct),
        CONTRATO: e.contractTypeRef?.code ?? null,
        CENTRO: e.center?.name ?? null,
        CONVENIO: e.convenio?.name ?? null,
        SITUACION: e.situacion ?? null,
      },
    };
  }

  async findUserByEmail(email: string): Promise<{ id: number; hasEmployee: boolean } | null> {
    const u = await this.prisma.user.findUnique({ where: { email }, select: { id: true, employee: { select: { id: true } } } });
    return u ? { id: u.id, hasEmployee: u.employee != null } : null;
  }

  createUser(data: { email: string; name: string; passwordHash: string; role: string }): Promise<{ id: number }> {
    return this.prisma.user.create({ data, select: { id: true } });
  }

  async crearFicha(userId: number, data: FichaListadoData, cambios: CambioCondicion[], meta: MetaHistorial): Promise<{ id: number }> {
    return this.prisma.$transaction(async (tx) => {
      const e = await tx.employee.create({ data: { userId, ...this.mapear(data) }, select: { id: true } });
      await this.historial(tx, e.id, cambios, meta);
      return e;
    });
  }

  async actualizarFicha(id: number, data: FichaListadoData, cambios: CambioCondicion[], meta: MetaHistorial): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.employee.update({ where: { id }, data: this.mapear(data) });
      await this.historial(tx, id, cambios, meta);
    });
  }

  async upsertConvenio(c: ConvenioImport): Promise<'CREADO' | 'ACTUALIZADO'> {
    const data = { name: c.nombre, regconCode: c.regcon, vigencia: c.vigencia };
    const porCodigo = await this.prisma.convenio.findFirst({ where: { code: c.codigo }, select: { id: true } });
    if (porCodigo) {
      await this.prisma.convenio.update({ where: { id: porCodigo.id }, data });
      return 'ACTUALIZADO';
    }
    // Un convenio creado a mano antes (sin código) con el mismo nombre se completa en vez de duplicarse.
    const porNombre = await this.prisma.convenio.findUnique({ where: { name: c.nombre }, select: { id: true, code: true } });
    if (porNombre && !porNombre.code) {
      await this.prisma.convenio.update({ where: { id: porNombre.id }, data: { ...data, code: c.codigo } });
      return 'ACTUALIZADO';
    }
    await this.prisma.convenio.create({ data: { ...data, code: c.codigo } });
    return 'CREADO';
  }

  private async historial(tx: Prisma.TransactionClient, employeeId: number, cambios: CambioCondicion[], meta: MetaHistorial): Promise<void> {
    if (!cambios.length) return;
    await tx.employeeCondicion.createMany({
      data: cambios.map((c) => ({
        employeeId,
        campo: c.campo,
        valorAnterior: c.valorAnterior,
        valorNuevo: c.valorNuevo,
        fechaEfecto: meta.fechaEfecto,
        origen: meta.origen,
        actorEmail: meta.actorEmail,
      })),
    });
  }

  private mapear(d: FichaListadoData) {
    return {
      fullName: d.fullName,
      dni: d.dni,
      companyId: d.companyId,
      employeeCode: d.employeeCode,
      // Vacío en nóminas = no tocar (no borra lo que RRHH haya puesto a mano).
      ...(d.categoriaId != null ? { categoriaId: d.categoriaId } : {}),
      ...(d.contractTypeId != null ? { contractTypeId: d.contractTypeId } : {}),
      hiredAt: d.hiredAt,
      fechaAntiguedad: d.fechaAntiguedad,
      birthDate: d.birthDate,
      fechaFinContrato: d.fechaFinContrato,
      // Sin porcentaje en nóminas no se borra la jornada que RRHH haya puesto a mano.
      ...(d.jornadaPct != null ? { jornadaPct: d.jornadaPct, weeklyMinutes: d.weeklyMinutes } : {}),
      ...(d.centerId !== undefined ? { centerId: d.centerId } : {}),
      ...(d.convenioId !== undefined ? { convenioId: d.convenioId } : {}),
      ...(d.situacion !== undefined ? { situacion: d.situacion } : {}),
      ...(d.baja ? { active: false, terminatedAt: d.baja } : {}),
    };
  }
}
