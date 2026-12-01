import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import type { TabletEstadoDto, TabletFichadoDto, TabletFicharDto, TabletIdentificadoDto } from '@yorga/contracts';
import { Public } from '../../../auth/interface/http/decorators';
import { TabletError, TabletService } from '../../application/tablet.service';
import { traducirFichaje } from './fichaje-app.controller';

/** Errores de la tablet: tablet no válida → 401; número de otra tienda, PIN… → 400; bloqueo de jornada → 409. */
function traducirTablet(e: unknown): never {
  if (e instanceof TabletError) {
    if (e.tipo === 'TABLET_NO_VALIDA') throw new UnauthorizedException(e.message);
    throw new BadRequestException({ statusCode: 400, tipo: e.tipo, message: e.message });
  }
  return traducirFichaje(e);
}

/**
 * AUTO-46 · Fichadero de tienda. Sin login de usuario (`@Public`): la tablet se identifica con su secreto en la
 * cabecera `X-Tablet-Token` y cada trabajador, con su número de empleado y su PIN en cada fichaje.
 */
@Controller('fichaje/tablet')
@Public()
export class TabletController {
  constructor(private readonly tablets: TabletService) {}

  @Get('estado')
  async estado(@Headers('x-tablet-token') secreto?: string): Promise<TabletEstadoDto> {
    const { tablet, zona } = await this.tablets.estado(secreto).catch(traducirTablet);
    return { centro: tablet.centro, nombre: tablet.nombre, zona };
  }

  @Post('identificar')
  @HttpCode(200)
  async identificar(@Headers('x-tablet-token') secreto: string | undefined, @Body() dto: Omit<TabletFicharDto, 'marcaje'>): Promise<TabletIdentificadoDto> {
    const r = await this.tablets.identificar(secreto, String(dto?.codigoEmpleado ?? ''), String(dto?.pin ?? ''), dto?.companyId).catch(traducirTablet);
    return { nombre: r.empleado.fullName, estado: r.estado, posibles: r.posibles };
  }

  @Post('fichar')
  @HttpCode(200)
  async fichar(@Headers('x-tablet-token') secreto: string | undefined, @Body() dto: TabletFicharDto): Promise<TabletFichadoDto> {
    return this.tablets.fichar(secreto, String(dto?.codigoEmpleado ?? ''), String(dto?.pin ?? ''), String(dto?.marcaje ?? ''), dto?.companyId).catch(traducirTablet);
  }
}
