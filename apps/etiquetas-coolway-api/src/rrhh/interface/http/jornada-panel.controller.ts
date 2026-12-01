import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import type { TabletCreadaDto, TabletDto } from '@yorga/contracts';
import { EmployeeRow } from '../../application/ports';
import { TabletService } from '../../application/tablet.service';
import { TabletRow } from '../../application/tablet.port';
import { traducirFichaje } from './fichaje-app.controller';
import { RrhhActor, RrhhGuard } from './rrhh.guard';

const toTabletDto = (t: TabletRow): TabletDto => ({
  id: t.id,
  centerId: t.centerId,
  centro: t.centro,
  nombre: t.nombre,
  activa: t.activa,
  ultimoUso: t.ultimoUso?.toISOString() ?? null,
  createdAt: t.createdAt.toISOString(),
});

/**
 * AUTO-46 · Panel de RRHH del control de jornada: tablets de tienda, PIN, horarios de tienda, límites de convenio,
 * cuadrante y excepciones. Mismo guard (ficha de empleado) y misma rama de organigrama que el resto de RRHH.
 */
@Controller('rrhh')
@UseGuards(RrhhGuard)
export class JornadaPanelController {
  constructor(private readonly tablets: TabletService) {}

  // ---- Tablets de tienda ----

  @Get('tablets')
  async listarTablets(@RrhhActor() actor: EmployeeRow): Promise<TabletDto[]> {
    return (await this.tablets.listar(actor)).map(toTabletDto);
  }

  /** Activa una tablet para una tienda. El enlace (con el secreto) se devuelve UNA vez y no vuelve a enseñarse. */
  @Post('tablets')
  async crearTablet(@RrhhActor() actor: EmployeeRow, @Body() dto: { centerId: number; nombre?: string }): Promise<TabletCreadaDto> {
    if (!Number.isInteger(dto?.centerId)) throw new BadRequestException('Falta la tienda.');
    const { tablet, secreto } = await this.tablets.crear(actor, dto.centerId, dto.nombre ?? '').catch(traducirFichaje);
    return { ...toTabletDto(tablet), enlace: `/fichar/tablet#${secreto}` };
  }

  @Post('tablets/:id/desactivar')
  async desactivarTablet(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number): Promise<TabletDto> {
    return toTabletDto(await this.tablets.desactivar(actor, id).catch(traducirFichaje));
  }
}
