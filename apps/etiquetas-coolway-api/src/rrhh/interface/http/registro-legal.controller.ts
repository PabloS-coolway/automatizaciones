import { BadRequestException, Controller, ForbiddenException, Get, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { EmployeeRow } from '../../application/ports';
import { RegistroLegalService, RegistroPermisoError } from '../../application/registro-legal.service';
import { RrhhError } from '../../application/rrhh.service';
import { RrhhActor, RrhhGuard } from './rrhh.guard';

/**
 * AUTO-51 · Descarga del registro horario legal en CSV. `GET /rrhh/registro/export?desde&hasta&ambito&id` (o `&cif` con ambito=sociedad)
 * (fechas inclusive; ámbito `empleado` —por defecto, uno mismo—, `centro` o `empresa`).
 */
@Controller('rrhh/registro')
export class RegistroLegalController {
  constructor(private readonly registro: RegistroLegalService) {}

  @Get('export')
  @UseGuards(RrhhGuard)
  async exportar(@RrhhActor() actor: EmployeeRow, @Query() q: Record<string, string | undefined>, @Res() res: Response): Promise<void> {
    const id = q.id != null && q.id !== '' ? Number(q.id) : undefined;
    const r = await this.registro.exportar(actor, { desde: q.desde ?? '', hasta: q.hasta ?? '', ambito: q.ambito, id, cif: q.cif }).catch((e: unknown) => {
      if (e instanceof RegistroPermisoError) throw new ForbiddenException(e.message);
      if (e instanceof RrhhError) throw new BadRequestException(e.message);
      throw e;
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${r.nombreFichero}"`);
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    res.setHeader('Cache-Control', 'no-store');
    res.send(r.csv);
  }
}
