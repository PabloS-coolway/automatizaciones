import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import type {
  AbrirExcepcionJornadaDto,
  AsignarPinDto,
  CambiarZonaTiendaDto,
  CambioZonaResultadoDto,
  ControlJornadaDto,
  CopiarSemanaDto,
  CopiarSemanaResultadoDto,
  CuadranteDto,
  ExcepcionAperturaDto,
  GuardarHorarioTiendaDto,
  GuardarTurnoDto,
  GuardarTurnoResultadoDto,
  HorarioTiendaDto,
  LimitesConvenioDto,
  TabletCreadaDto,
  TabletDto,
  TurnoDto,
  GuardarHorarioHabitualDto,
  HorarioHabitualDto,
} from '@yorga/contracts';
import { HorarioTiendaRow } from '../../application/jornada-admin.port';
import { JornadaPanelService } from '../../application/jornada-panel.service';
import { TurnoRow } from '../../application/jornada.port';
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

const toTurnoDto = (t: TurnoRow): TurnoDto => ({
  fecha: t.fecha,
  inicio: t.inicio,
  fin: t.fin,
  descansoMin: t.descansoMin,
  ...(t.entradaHasta != null ? { entradaHasta: t.entradaHasta } : {}),
  ...(t.origen ? { origen: t.origen } : {}),
});

const toHorarioDto = (h: HorarioTiendaRow): HorarioTiendaDto => ({
  centerId: h.centerId,
  centro: h.centro,
  zona: h.zona,
  zonas: h.zonas,
  controlJornada: h.controlJornada,
  semanal: [1, 2, 3, 4, 5, 6, 7].map((d) => ({
    diaSemana: d,
    tramos: h.semanal.filter((f) => f.diaSemana === d).sort((a, b) => a.abre - b.abre).map(({ abre, cierra }) => ({ abre, cierra })),
  })),
  excepciones: h.excepciones,
});

/**
 * AUTO-46 · Panel de RRHH del control de jornada: tablets de tienda, PIN, horarios y zona de tienda, límites de
 * convenio, cuadrante y excepciones. Mismo guard (ficha de empleado) y misma rama de organigrama que el resto de RRHH.
 */
@Controller('rrhh')
@UseGuards(RrhhGuard)
export class JornadaPanelController {
  constructor(
    private readonly tablets: TabletService,
    private readonly panel: JornadaPanelService,
  ) {}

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

  // ---- Horario, zona y control de cada tienda ----

  @Get('tiendas/:id/horario')
  async horario(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number): Promise<HorarioTiendaDto> {
    return toHorarioDto(await this.panel.horarioTienda(actor, id).catch(traducirFichaje));
  }

  @Put('tiendas/:id/horario')
  async guardarHorario(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number, @Body() dto: GuardarHorarioTiendaDto): Promise<HorarioTiendaDto> {
    return toHorarioDto(await this.panel.guardarHorarioSemanal(actor, id, dto?.semanal ?? []).catch(traducirFichaje));
  }

  @Post('tiendas/:id/zona')
  async cambiarZona(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number, @Body() dto: CambiarZonaTiendaDto): Promise<CambioZonaResultadoDto> {
    return this.panel.cambiarZona(actor, id, String(dto?.timeZone ?? ''), String(dto?.desde ?? '')).catch(traducirFichaje);
  }

  @Put('tiendas/:id/excepciones')
  async guardarExcepcion(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number, @Body() dto: ExcepcionAperturaDto): Promise<HorarioTiendaDto> {
    return toHorarioDto(await this.panel.guardarExcepcionApertura(actor, id, dto).catch(traducirFichaje));
  }

  @Delete('tiendas/:id/excepciones/:fecha')
  async borrarExcepcion(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number, @Param('fecha') fecha: string): Promise<HorarioTiendaDto> {
    return toHorarioDto(await this.panel.borrarExcepcionApertura(actor, id, fecha).catch(traducirFichaje));
  }

  @Put('tiendas/:id/control')
  async controlTienda(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number, @Body() dto: ControlJornadaDto): Promise<{ sinTurnosEstaSemana: string[] }> {
    if (typeof dto?.activo !== 'boolean') throw new BadRequestException('Indica si se activa (true) o no (false).');
    return this.panel.controlCentro(actor, id, dto.activo).catch(traducirFichaje);
  }

  // ---- Por persona: control y PIN ----

  @Put('empleados/:id/control')
  async controlPersona(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number, @Body() dto: ControlJornadaDto): Promise<{ sinTurnosEstaSemana: string[] }> {
    if (dto?.activo !== null && typeof dto?.activo !== 'boolean') throw new BadRequestException('Indica true, false o null (heredar del centro).');
    return this.panel.controlEmpleado(actor, id, dto.activo).catch(traducirFichaje);
  }

  @Put('empleados/:id/pin')
  @HttpCode(204)
  async asignarPin(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number, @Body() dto: AsignarPinDto): Promise<void> {
    await this.panel.asignarPin(actor, id, dto?.pin).catch(traducirFichaje);
  }

  // ---- Límites del convenio ----

  @Get('convenios/:id/limites')
  async limites(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number): Promise<LimitesConvenioDto & { nombre: string }> {
    const l = await this.panel.limitesConvenio(actor, id).catch(traducirFichaje);
    return { nombre: l.nombre, maxMinDia: l.maxMinDia ?? null, maxMinSemana: l.maxMinSemana ?? null, descansoMinEntreJornadas: l.descansoMinEntreJornadas ?? null, margenMinEntrada: l.margenMinEntrada ?? null };
  }

  @Put('convenios/:id/limites')
  async guardarLimites(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number, @Body() dto: LimitesConvenioDto): Promise<LimitesConvenioDto & { nombre: string }> {
    const l = await this.panel.guardarLimitesConvenio(actor, id, dto).catch(traducirFichaje);
    return { nombre: l.nombre, maxMinDia: l.maxMinDia ?? null, maxMinSemana: l.maxMinSemana ?? null, descansoMinEntreJornadas: l.descansoMinEntreJornadas ?? null, margenMinEntrada: l.margenMinEntrada ?? null };
  }

  // ---- Cuadrante ----

  @Get('cuadrante')
  async cuadrante(@RrhhActor() actor: EmployeeRow, @Query('lunes') lunes?: string, @Query('centro') centro?: string): Promise<CuadranteDto> {
    const centerId = centro ? Number(centro) : undefined;
    if (centro && !Number.isInteger(centerId)) throw new BadRequestException('Tienda no válida.');
    const c = await this.panel.cuadrante(actor, lunes, centerId).catch(traducirFichaje);
    return {
      lunes: c.lunes,
      personas: c.personas.map((p) => ({
        employeeId: p.empleado.id,
        nombre: p.empleado.fullName,
        centro: p.empleado.center,
        minutosSemanaCorresponden: p.minutosSemanaCorresponden,
        turnos: p.turnos.map(toTurnoDto),
        excepciones: p.excepciones,
        controlJornada: p.controlJornada,
        controlEfectivo: p.controlEfectivo,
        tienePin: p.tienePin,
        habitual: p.habitual.map(toTurnoDto),
      })),
    };
  }

  // ---- AUTO-49 · Horario habitual ----

  @Get('empleados/:id/horario-habitual')
  async horarioHabitualPersona(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number): Promise<HorarioHabitualDto> {
    return this.panel.horarioHabitualPersona(actor, id).catch(traducirFichaje);
  }

  @Put('empleados/:id/horario-habitual')
  async guardarHorarioHabitualPersona(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number, @Body() dto: GuardarHorarioHabitualDto): Promise<HorarioHabitualDto> {
    return this.panel.guardarHorarioHabitualPersona(actor, id, dto).catch(traducirFichaje);
  }

  @Get('departamentos/:id/horario-habitual')
  async horarioHabitualDepartamento(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number): Promise<HorarioHabitualDto> {
    return this.panel.horarioHabitualDepartamento(actor, id).catch(traducirFichaje);
  }

  @Put('departamentos/:id/horario-habitual')
  async guardarHorarioHabitualDepartamento(@RrhhActor() actor: EmployeeRow, @Param('id', ParseIntPipe) id: number, @Body() dto: GuardarHorarioHabitualDto): Promise<HorarioHabitualDto> {
    return this.panel.guardarHorarioHabitualDepartamento(actor, id, dto).catch(traducirFichaje);
  }

  @Put('cuadrante/turno')
  async guardarTurno(@RrhhActor() actor: EmployeeRow, @Body() dto: GuardarTurnoDto): Promise<GuardarTurnoResultadoDto> {
    if (!Number.isInteger(dto?.employeeId)) throw new BadRequestException('Falta la persona.');
    const r = await this.panel.guardarTurno(actor, dto.employeeId, String(dto.fecha ?? ''), dto.turno ?? null).catch(traducirFichaje);
    return r.ok ? { ok: true, motivos: [], turno: r.turno ? toTurnoDto(r.turno) : null } : { ok: false, motivos: r.motivos, turno: null };
  }

  @Post('cuadrante/copiar')
  async copiar(@RrhhActor() actor: EmployeeRow, @Body() dto: CopiarSemanaDto): Promise<CopiarSemanaResultadoDto> {
    return this.panel.copiarSemana(actor, String(dto?.lunesOrigen ?? ''), dto?.employeeIds).catch(traducirFichaje);
  }

  // ---- Excepciones del encargado ----

  @Post('excepciones-jornada')
  @HttpCode(204)
  async abrirExcepcion(@RrhhActor() actor: EmployeeRow, @Body() dto: AbrirExcepcionJornadaDto): Promise<void> {
    if (!Number.isInteger(dto?.employeeId)) throw new BadRequestException('Falta la persona.');
    await this.panel.abrirExcepcion(actor, dto.employeeId, String(dto.fecha ?? ''), String(dto.motivo ?? '')).catch(traducirFichaje);
  }
}
