import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, Param, Patch, Post, Put, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import {
  CondicionDto,
  CenterDto,
  CreateCenterDto,
  CreateDepartmentDto,
  AbsenceDto,
  AbsenceTypeDto,
  CalendarioAusenciasDto,
  CorreccionFichajeDto,
  CreateAbsenceTypeDto,
  CreateEmployeeDto,
  CreateHolidayDto,
  CreateHolidaysBulkDto,
  CumpleDto,
  DecidirAusenciaDto,
  DepartmentDto,
  HolidayDto,
  HolidaysBulkResultDto,
  DiaDetalleFichajeDto,
  EmployeeDto,
  FicharDto,
  HistoricoFichajeDto,
  JornadaHoyDto,
  NotificacionDto,
  OrgEmployeeDto,
  PanelFichajeDto,
  ResumenMesDto,
  RrhhActivityListDto,
  RrhhMeDto,
  SaldoVacacionesDto,
  UsuarioSinFichaDto,
  RrhhCatalogosDto,
  SolicitarAusenciaDto,
  TimeEntryDto,
  UpdateAbsenceTypeDto,
  UpdateCenterDto,
  UpdateDepartmentDto,
  UpdateEmployeeDto,
  CompanyDto,
  ZoneDto,
  ConvenioDto,
  CategoriaDto,
  ContractTypeDto,
  SeccionDto,
  CreateCompanyDto,
  UpdateCompanyDto,
  CreateZoneDto,
  UpdateZoneDto,
  CreateConvenioDto,
  UpdateConvenioDto,
  CreateCategoriaDto,
  UpdateCategoriaDto,
  CreateContractTypeDto,
  UpdateContractTypeDto,
  CreateSeccionDto,
  UpdateSeccionDto,
  ConvenioPermisoDto,
  SetConvenioPermisosDto,
} from '@yorga/contracts';
import { CurrentUser } from '../../../auth/interface/http/decorators';
import { JwtPayload } from '../../../auth/application/auth.service';
import { CatalogoRow, CenterRow, CompanyRow, ConvenioPermisoRow, ConvenioRow, DepartmentRow, EmployeeRow, TimeEntryRow, ZoneRow } from '../../application/ports';
import { RrhhError, RrhhService } from '../../application/rrhh.service';
import { RrhhStructureService } from '../../application/rrhh-structure.service';
import { RrhhMaestrosService } from '../../application/rrhh-maestros.service';
import { DiaDetalle, DiaJornada, FichajeService, Jornada, Panel } from '../../application/fichaje.service';
import { AusenciaService } from '../../application/ausencia.service';
import { FestivoService } from '../../application/festivo.service';
import { NotificacionService } from '../../application/notificacion.service';
import { RrhhActivityQueryService } from '../../application/rrhh-activity-query.service';
import { AbsenceRow, AbsenceTypeRow, HolidayRow, NotificationRow } from '../../application/ports';
import { proximosCumpleanos } from '../../domain/cumpleanos';
import { diasDeRango, diasSolicitados } from '../../domain/ausencia';
import { esMarcaje } from '../../domain/fichaje';
import { jornadaDiariaMin } from '../../domain/horario';
import { resumenMensual, type TrabajoDia } from '../../domain/jornada-mes';
import { DIAS_AUTOEDICION, FichajeBloqueadoError, zonaDeFila } from '../../application/fichaje.service';
import { gestionaPlantilla } from '../../domain/rrhh-org';
import { RrhhActor, RrhhGuard } from './rrhh.guard';
import { claveDiaEn, desfaseMin, esYmd, sumarDias } from '../../domain/zona-horaria';

function toDto(e: EmployeeRow): EmployeeDto {
  return {
    id: e.id,
    fullName: e.fullName,
    email: e.email,
    position: e.position,
    rrhhRole: e.rrhhRole,
    managerId: e.managerId,
    active: e.active,
    department: e.department,
    departmentId: e.departmentId,
    center: e.center,
    centerId: e.centerId,
    brand: e.brand,
    weeklyMinutes: e.weeklyMinutes,
    annualLeaveDays: e.annualLeaveDays,
    birthDate: e.birthDate,
    hideBirthday: e.hideBirthday,
    fichajeDesde: e.fichajeDesde,
    company: e.company,
    companyId: e.companyId,
    employeeCode: e.employeeCode,
    dni: e.dni,
    categoria: e.categoria,
    categoriaId: e.categoriaId,
    contrato: e.contrato,
    contractTypeId: e.contractTypeId,
    seccion: e.seccion,
    seccionId: e.seccionId,
    fechaAntiguedad: e.fechaAntiguedad,
    convenio: e.convenio ?? null,
    convenioId: e.convenioId ?? null,
    jornadaPct: e.jornadaPct ?? null,
    situacion: e.situacion ?? null,
    fechaFinContrato: e.fechaFinContrato ?? null,
  };
}

const toCenterDto = (c: CenterRow): CenterDto => ({ id: c.id, name: c.name, brand: c.brand, employees: c.employees });
const toDeptDto = (d: DepartmentRow): DepartmentDto => ({ id: d.id, name: d.name, employees: d.employees });
// REQ-012 · Bloque 3 · Gestión maestra.
const toCompanyDto = (c: CompanyRow): CompanyDto => ({ id: c.id, code: c.code, name: c.name, cif: c.cif, registraHorario: c.registraHorario, employees: c.employees });
const toZoneDto = (z: ZoneRow): ZoneDto => ({ id: z.id, name: z.name, convenioId: z.convenioId, convenioName: z.convenioName, centers: z.centers });
const toConvenioDto = (c: ConvenioRow): ConvenioDto => ({ id: c.id, code: c.code, name: c.name, zonas: c.zonas });
const toCategoriaDto = (c: CatalogoRow): CategoriaDto => ({ id: c.id, code: c.code, name: c.name ?? '', employees: c.employees });
const toContractTypeDto = (c: CatalogoRow): ContractTypeDto => ({ id: c.id, code: c.code ?? '', name: c.name, employees: c.employees });
const toSeccionDto = (c: CatalogoRow): SeccionDto => ({ id: c.id, code: c.code ?? '', name: c.name, employees: c.employees });
const toConvenioPermisoDto = (p: ConvenioPermisoRow): ConvenioPermisoDto => ({ absenceTypeId: p.absenceTypeId, name: p.name, diasMax: p.diasMax, remunerado: p.remunerado });
/** Zona y desfase con los que se registró un fichaje (los anteriores a AUTO-46: Europe/Madrid, desfase de su instante). */
const zonaDto = (e: TimeEntryRow) => {
  const timeZone = zonaDeFila(e);
  return { timeZone, utcOffsetMin: e.utcOffsetMin ?? desfaseMin(e.at, timeZone) };
};
const toEntryDto = (e: TimeEntryRow): TimeEntryDto => ({ id: e.id, kind: e.kind as TimeEntryDto['kind'], at: e.at.toISOString(), source: e.source, note: e.note, ...zonaDto(e) });
const toJornadaDto = (j: Jornada, jornadaTeoricaMin: number): JornadaHoyDto => ({
  fecha: j.fecha,
  estado: j.estado,
  posibles: j.posibles,
  minutosTrabajados: j.minutosTrabajados,
  jornadaTeoricaMin,
  fichajes: j.fichajes.map(toEntryDto),
});
const toPanelDto = (p: Panel): PanelFichajeDto => ({ ahora: p.ahora, incidencias: p.incidencias });
const toHistoricoDto = (desde: string, hasta: string, dias: DiaJornada[]): HistoricoFichajeDto => ({
  desde,
  hasta,
  dias: dias.map((d) => ({ fecha: d.fecha, minutosTrabajados: d.minutosTrabajados, minutosExtra: d.minutosExtra, fichajes: d.fichajes.map(toEntryDto) })),
  totalMinutos: dias.reduce((s, d) => s + d.minutosTrabajados, 0),
  totalExtra: dias.reduce((s, d) => s + d.minutosExtra, 0),
});
const toDiaDetalleDto = (d: DiaDetalle): DiaDetalleFichajeDto => ({
  fecha: d.fecha,
  zona: d.zona,
  minutosTrabajados: d.minutosTrabajados,
  entradas: d.entradas.map(({ row, anulado }) => ({
    id: row.id,
    kind: row.kind,
    at: row.at.toISOString(),
    source: row.source,
    note: row.note,
    actorEmail: row.actorEmail,
    anulado,
    latitude: row.latitude,
    longitude: row.longitude,
    accuracy: row.accuracy,
    ...zonaDto(row),
  })),
});

const diaISO = (d: Date): string => d.toISOString().slice(0, 10);

const toHolidayDto = (h: HolidayRow): HolidayDto => ({ id: h.id, date: diaISO(h.date), name: h.name, centerId: h.centerId, centerName: h.centerName });
const toTipoAusenciaDto = (t: AbsenceTypeRow): AbsenceTypeDto => ({
  id: t.id,
  name: t.name,
  computesBalance: t.computesBalance,
  requiresApproval: t.requiresApproval,
  requiresAttachment: t.requiresAttachment,
  active: t.active,
  usos: t.usos,
});
const toAusenciaDto = (a: AbsenceRow): AbsenceDto => ({
  id: a.id,
  employeeId: a.employeeId,
  employeeName: a.employeeName,
  department: a.department,
  typeId: a.typeId,
  typeName: a.typeName,
  startDate: diaISO(a.startDate),
  endDate: diaISO(a.endDate),
  halfDay: a.halfDay,
  halfDayPart: (a.halfDayPart as AbsenceDto['halfDayPart']) ?? null,
  dias: diasSolicitados({ start: a.startDate, end: a.endDate }, a.halfDay),
  reason: a.reason,
  status: a.status as AbsenceDto['status'],
  decidedByEmail: a.decidedByEmail,
  decidedAt: a.decidedAt ? a.decidedAt.toISOString() : null,
  decisionNote: a.decisionNote,
  attachmentName: a.attachmentName,
  createdAt: a.createdAt.toISOString(),
});

/**
 * Rango `[desde, hasta)` de fechas locales (YYYY-MM-DD) a partir de la query; por defecto, los últimos 30 días hasta
 * mañana. `hoy` es la fecha local del trabajador en su zona (AUTO-46), no la del servidor.
 */
function rangoDesdeQuery(hoy: string, desde?: string, hasta?: string): { desde: string; hasta: string } {
  const h = hasta ?? sumarDias(hoy, 1);
  const d = desde ?? sumarDias(h, -31);
  if (!esYmd(d) || !esYmd(h)) throw new BadRequestException('Fechas inválidas (usa YYYY-MM-DD).');
  return { desde: d, hasta: h };
}

/** Rango `[desde, hasta)` para el calendario de AUSENCIAS (columnas DATE, no instantes): igual que antes de AUTO-46. */
function rangoAusenciasDesdeQuery(desde?: string, hasta?: string): { desde: Date; hasta: Date } {
  const hoy = new Date();
  const finPorDefecto = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1);
  const iniPorDefecto = new Date(finPorDefecto);
  iniPorDefecto.setDate(iniPorDefecto.getDate() - 31);
  const d = desde ? new Date(`${desde}T00:00:00`) : iniPorDefecto;
  const h = hasta ? new Date(`${hasta}T00:00:00`) : finPorDefecto;
  if (Number.isNaN(d.getTime()) || Number.isNaN(h.getTime())) throw new BadRequestException('Fechas inválidas (usa YYYY-MM-DD).');
  return { desde: d, hasta: h };
}

/** Fecha local (YYYY-MM-DD) de la query, o la de hoy del trabajador. */
function fechaDeQuery(hoy: string, fecha?: string): string {
  const ymd = fecha ?? hoy;
  if (!esYmd(ymd)) throw new BadRequestException('Fecha inválida (usa YYYY-MM-DD).');
  return ymd;
}

/** Sólo RRHH/Admin gestionan la plantilla. */
function exigeGestion(actor: EmployeeRow): void {
  if (!gestionaPlantilla(actor.rrhhRole)) throw new ForbiddenException('Sólo RRHH o Admin pueden gestionar la plantilla.');
}

/** Un dato inválido es culpa de quien lo manda (400), no un fallo del servidor: se dice qué pasa. */
function traducir(e: unknown): never {
  // AUTO-46 · Bloqueo del control de jornada: 409 con el motivo (y desde cuándo se podrá), para enseñarlo tal cual.
  if (e instanceof FichajeBloqueadoError) throw new ConflictException({ statusCode: 409, codigo: e.codigo, message: e.message, desde: e.desde?.toISOString() ?? null });
  if (e instanceof RrhhError) throw new BadRequestException(e.message);
  throw e;
}

/**
 * REQ-008 · Puerta del módulo RRHH. `me` sirve a cualquier usuario autenticado; el resto exige ficha de
 * empleado (`RrhhGuard`) y, para gestionar la plantilla (alta/edición/baja/reactivación), rol RRHH/Admin.
 */
@Controller('rrhh')
export class RrhhController {
  constructor(
    private readonly service: RrhhService,
    private readonly estructura: RrhhStructureService,
    private readonly maestros: RrhhMaestrosService,
    private readonly fichaje: FichajeService,
    private readonly ausencias: AusenciaService,
    private readonly festivos: FestivoService,
    private readonly notificaciones: NotificacionService,
    private readonly actividad: RrhhActivityQueryService,
  ) {}

  /** Fecha local de hoy (YYYY-MM-DD) del trabajador, en su zona (AUTO-46). */
  private async hoyDe(employeeId: number): Promise<string> {
    const ahora = new Date();
    return claveDiaEn(ahora, await this.fichaje.zonaDe(employeeId, ahora));
  }

  @Get('me')
  async me(@CurrentUser() u: JwtPayload): Promise<RrhhMeDto> {
    const e = await this.service.me(u.sub);
    return { employee: e ? toDto(e) : null };
  }

  @Get('empleados')
  @UseGuards(RrhhGuard)
  async empleados(@RrhhActor() actor: EmployeeRow): Promise<EmployeeDto[]> {
    return (await this.service.listVisible(actor)).map(toDto);
  }

  @Get('usuarios-sin-ficha')
  @UseGuards(RrhhGuard)
  async usuariosSinFicha(@RrhhActor() actor: EmployeeRow): Promise<UsuarioSinFichaDto[]> {
    exigeGestion(actor);
    return this.service.usuariosSinFicha();
  }

  // REQ-012 · Catálogos maestros (empresas, categorías, contratos, secciones) para poblar los selects de la ficha.
  @Get('catalogos')
  @UseGuards(RrhhGuard)
  async catalogos(@RrhhActor() actor: EmployeeRow): Promise<RrhhCatalogosDto> {
    exigeGestion(actor);
    return this.service.catalogos();
  }

  @Get('cumpleanos')
  @UseGuards(RrhhGuard)
  async cumpleanos(@Query('dias') dias?: string): Promise<CumpleDto[]> {
    const ventana = Math.min(Math.max(Number(dias) || 30, 1), 366);
    const plantilla = await this.service.plantillaParaCumples();
    return proximosCumpleanos(plantilla, new Date(), ventana);
  }

  @Get('organigrama')
  @UseGuards(RrhhGuard)
  async organigrama(): Promise<OrgEmployeeDto[]> {
    // Organigrama público: cualquier empleado ve la estructura completa (sin datos sensibles).
    return (await this.service.organigrama()).map((e) => ({
      id: e.id,
      fullName: e.fullName,
      position: e.position,
      rrhhRole: e.rrhhRole,
      managerId: e.managerId,
      active: e.active,
      center: e.center,
      brand: e.brand,
    }));
  }

  @Post('empleados')
  @UseGuards(RrhhGuard)
  async crear(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateEmployeeDto): Promise<EmployeeDto> {
    exigeGestion(actor);
    return toDto(await this.service.crear(dto, { email: actor.email }).catch(traducir));
  }

  @Patch('empleados/:id')
  @UseGuards(RrhhGuard)
  async editar(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: UpdateEmployeeDto): Promise<EmployeeDto> {
    exigeGestion(actor);
    return toDto(await this.service.editar(Number(id), dto, { email: actor.email }).catch(traducir));
  }

  /** AUTO-50 · Historial de condiciones (categoría, % de jornada, convenio, centro, situación, contrato). Solo RRHH/Admin. */
  @Get('empleados/:id/condiciones')
  @UseGuards(RrhhGuard)
  async condiciones(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<CondicionDto[]> {
    exigeGestion(actor);
    const filas = await this.service.condiciones(Number(id));
    return filas.map((f) => ({ ...f, campo: f.campo as CondicionDto['campo'], origen: f.origen as CondicionDto['origen'], createdAt: f.createdAt.toISOString() }));
  }

  @Post('empleados/:id/baja')
  @UseGuards(RrhhGuard)
  async baja(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<EmployeeDto> {
    exigeGestion(actor);
    return toDto(await this.service.darDeBaja(Number(id), { email: actor.email }).catch(traducir));
  }

  @Post('empleados/:id/reactivar')
  @UseGuards(RrhhGuard)
  async reactivar(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<EmployeeDto> {
    exigeGestion(actor);
    return toDto(await this.service.reactivar(Number(id), { email: actor.email }).catch(traducir));
  }

  // ---- Fichajes: cada empleado ficha por sí mismo (no requiere rol de gestión). ----

  @Get('fichajes/hoy')
  @UseGuards(RrhhGuard)
  async miJornada(@RrhhActor() actor: EmployeeRow): Promise<JornadaHoyDto> {
    return toJornadaDto(await this.fichaje.jornadaHoy(actor.id), jornadaDiariaMin(actor.weeklyMinutes));
  }

  @Post('fichajes')
  @UseGuards(RrhhGuard)
  async fichar(@RrhhActor() actor: EmployeeRow, @Body() dto: FicharDto): Promise<JornadaHoyDto> {
    if (!esMarcaje(String(dto.kind))) throw new BadRequestException(`Marcaje no válido: "${dto.kind}".`);
    const source = dto.source === 'MOBILE' ? 'MOBILE' : 'WEB';
    // Geolocalización opcional: sólo números válidos (si el navegador no la dio, se ficha igual sin coords).
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
    const geo = { latitude: num(dto.latitude), longitude: num(dto.longitude), accuracy: num(dto.accuracy) };
    return toJornadaDto(await this.fichaje.fichar(actor.id, dto.kind, source, geo).catch(traducir), jornadaDiariaMin(actor.weeklyMinutes));
  }

  /** Cierra la jornada de hoy con la jornada teórica (red de seguridad para el fichaje olvidado). */
  @Post('fichajes/cerrar-jornada')
  @UseGuards(RrhhGuard)
  async cerrarJornada(@RrhhActor() actor: EmployeeRow): Promise<JornadaHoyDto> {
    return toJornadaDto(await this.fichaje.cerrarConJornada(actor.id, actor.weeklyMinutes).catch(traducir), jornadaDiariaMin(actor.weeklyMinutes));
  }

  @Get('fichajes/historico')
  @UseGuards(RrhhGuard)
  async miHistorico(@RrhhActor() actor: EmployeeRow, @Query('desde') desde?: string, @Query('hasta') hasta?: string): Promise<HistoricoFichajeDto> {
    const r = rangoDesdeQuery(await this.hoyDe(actor.id), desde, hasta);
    return toHistoricoDto(r.desde, r.hasta, await this.fichaje.historico(actor.id, r.desde, r.hasta, actor.weeklyMinutes));
  }

  /** Resumen del mes del propio empleado: estado de cada día (incluye los FALTA de fichar) + totales. */
  @Get('fichajes/resumen-mes')
  @UseGuards(RrhhGuard)
  async resumenMes(@RrhhActor() actor: EmployeeRow, @Query('year') year?: string, @Query('month') month?: string): Promise<ResumenMesDto> {
    const hoyISO = await this.hoyDe(actor.id); // fecha local del trabajador en su zona (AUTO-46)
    const y = year ? Number(year) : Number(hoyISO.slice(0, 4));
    const m = month ? Number(month) : Number(hoyISO.slice(5, 7)); // 1-12
    if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) throw new BadRequestException('Año o mes inválido.');

    const inicio = new Date(y, m - 1, 1);
    const finInclusivo = new Date(y, m, 0);

    const [dias, festivos, ausencias] = await Promise.all([
      this.fichaje.historico(actor.id, `${y}-${String(m).padStart(2, '0')}-01`, m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`, actor.weeklyMinutes),
      this.festivos.listBetween(inicio, finInclusivo, actor.centerId),
      this.ausencias.diasConAusenciaAprobada([actor.id], inicio, finInclusivo),
    ]);

    const trabajado = new Map<string, TrabajoDia>(dias.map((d) => [d.fecha, { minutos: d.minutosTrabajados, extra: d.minutosExtra, abierta: d.abierta }]));
    const mapaFestivos = new Map(festivos.map((f) => [diaISO(f.date), f.name]));
    const mapaAusencias = new Map<string, string>();
    for (const a of ausencias) for (const d of diasDeRango({ start: a.startDate, end: a.endDate })) mapaAusencias.set(d, a.typeName);

    const resumen = resumenMensual({ year: y, month: m, hoyISO, trabajado, festivos: mapaFestivos, ausencias: mapaAusencias, fichajeDesdeISO: actor.fichajeDesde });

    return {
      year: y,
      month: m,
      dias: resumen,
      totalMinutos: resumen.reduce((s, d) => s + d.minutosTrabajados, 0),
      totalExtra: resumen.reduce((s, d) => s + d.minutosExtra, 0),
      faltan: resumen.filter((d) => d.estado === 'FALTA').length,
      diasAutoedicion: DIAS_AUTOEDICION,
    };
  }

  /** Detalle de un día del PROPIO empleado (para revisarlo/corregirlo él mismo). */
  @Get('fichajes/mi-dia')
  @UseGuards(RrhhGuard)
  async miDia(@RrhhActor() actor: EmployeeRow, @Query('fecha') fecha?: string): Promise<DiaDetalleFichajeDto> {
    const dia = fechaDeQuery(await this.hoyDe(actor.id), fecha);
    return toDiaDetalleDto(await this.fichaje.diaDetalle(actor.id, dia));
  }

  /** Auto-corrección de los propios marcajes (últimos días). Queda auditada como cualquier corrección. */
  @Post('fichajes/mi-correccion')
  @UseGuards(RrhhGuard)
  async miCorreccion(@RrhhActor() actor: EmployeeRow, @Body() dto: CorreccionFichajeDto): Promise<DiaDetalleFichajeDto> {
    if (dto.action !== 'ADD' && dto.action !== 'VOID') throw new BadRequestException('Acción de corrección no válida (ADD | VOID).');
    const at = dto.at ? new Date(dto.at) : undefined;
    const detalle = await this.fichaje
      .corregirPropio(actor.id, { action: dto.action, kind: dto.kind, at, targetId: dto.targetId, note: dto.note }, { email: actor.email })
      .catch(traducir);
    return toDiaDetalleDto(detalle);
  }

  @Get('fichajes/panel')
  @UseGuards(RrhhGuard)
  async panel(@RrhhActor() actor: EmployeeRow): Promise<PanelFichajeDto> {
    const visibles = await this.service.listVisible(actor);
    const ids = visibles.map((e) => e.id);
    // Coordinación con ausencias: un día cubierto por una ausencia aprobada no es incidencia.
    const desde = new Date();
    desde.setDate(desde.getDate() - 8);
    const aprobadas = await this.ausencias.diasConAusenciaAprobada(ids, desde, new Date());
    const diasConAusencia = new Set<string>();
    for (const a of aprobadas) for (const d of diasDeRango({ start: a.startDate, end: a.endDate })) diasConAusencia.add(`${a.employeeId}:${d}`);
    return toPanelDto(await this.fichaje.panel(visibles.map((e) => ({ id: e.id, fullName: e.fullName })), diasConAusencia));
  }

  @Get('empleados/:id/fichajes')
  @UseGuards(RrhhGuard)
  async historicoEmpleado(
    @RrhhActor() actor: EmployeeRow,
    @Param('id') id: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ): Promise<HistoricoFichajeDto> {
    const objetivo = await this.exigeVisible(actor, Number(id));
    const r = rangoDesdeQuery(await this.hoyDe(objetivo.id), desde, hasta);
    return toHistoricoDto(r.desde, r.hasta, await this.fichaje.historico(objetivo.id, r.desde, r.hasta, objetivo.weeklyMinutes));
  }

  @Get('empleados/:id/fichajes/dia')
  @UseGuards(RrhhGuard)
  async diaEmpleado(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Query('fecha') fecha?: string): Promise<DiaDetalleFichajeDto> {
    exigeGestion(actor);
    const objetivo = await this.exigeVisible(actor, Number(id));
    const dia = fechaDeQuery(await this.hoyDe(objetivo.id), fecha);
    return toDiaDetalleDto(await this.fichaje.diaDetalle(objetivo.id, dia));
  }

  @Post('empleados/:id/fichajes/correccion')
  @UseGuards(RrhhGuard)
  async corregirFichaje(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: CorreccionFichajeDto): Promise<DiaDetalleFichajeDto> {
    exigeGestion(actor);
    const objetivo = await this.exigeVisible(actor, Number(id));
    if (dto.action !== 'ADD' && dto.action !== 'VOID') throw new BadRequestException('Acción de corrección no válida (ADD | VOID).');
    const at = dto.at ? new Date(dto.at) : undefined;
    const detalle = await this.fichaje
      .corregir(objetivo.id, { action: dto.action, kind: dto.kind, at, targetId: dto.targetId, note: dto.note }, { email: actor.email })
      .catch(traducir);
    return toDiaDetalleDto(detalle);
  }

  // ---- Ausencias: catálogo de tipos (gestión) + solicitudes (empleado) + aprobación (responsable/RRHH). ----

  @Get('ausencias/tipos')
  @UseGuards(RrhhGuard)
  async tiposAusencia(@RrhhActor() actor: EmployeeRow): Promise<AbsenceTypeDto[]> {
    // El empleado sólo ve los activos (para pedir); quien gestiona ve todos (para administrar).
    return (await this.ausencias.listTipos(!gestionaPlantilla(actor.rrhhRole))).map(toTipoAusenciaDto);
  }

  @Post('ausencias/tipos')
  @UseGuards(RrhhGuard)
  async crearTipoAusencia(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateAbsenceTypeDto): Promise<AbsenceTypeDto> {
    exigeGestion(actor);
    return toTipoAusenciaDto(await this.ausencias.crearTipo(dto, { email: actor.email }).catch(traducir));
  }

  @Patch('ausencias/tipos/:id')
  @UseGuards(RrhhGuard)
  async editarTipoAusencia(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: UpdateAbsenceTypeDto): Promise<AbsenceTypeDto> {
    exigeGestion(actor);
    return toTipoAusenciaDto(await this.ausencias.editarTipo(Number(id), dto, { email: actor.email }).catch(traducir));
  }

  @Delete('ausencias/tipos/:id')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async borrarTipoAusencia(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    exigeGestion(actor);
    await this.ausencias.borrarTipo(Number(id), { email: actor.email }).catch(traducir);
  }

  @Get('ausencias/mias')
  @UseGuards(RrhhGuard)
  async misAusencias(@RrhhActor() actor: EmployeeRow): Promise<AbsenceDto[]> {
    return (await this.ausencias.misAusencias(actor.id)).map(toAusenciaDto);
  }

  @Get('ausencias/saldo')
  @UseGuards(RrhhGuard)
  async miSaldo(@RrhhActor() actor: EmployeeRow, @Query('year') year?: string): Promise<SaldoVacacionesDto> {
    const y = year ? Number(year) : new Date().getFullYear();
    if (!Number.isInteger(y)) throw new BadRequestException('Año inválido.');
    const s = await this.ausencias.saldo(actor.id, actor.annualLeaveDays, y);
    return { year: y, ...s };
  }

  @Get('ausencias/calendario')
  @UseGuards(RrhhGuard)
  async calendario(@RrhhActor() actor: EmployeeRow, @Query('desde') desde?: string, @Query('hasta') hasta?: string): Promise<CalendarioAusenciasDto> {
    const r = rangoAusenciasDesdeQuery(desde, hasta);
    const ids = (await this.service.listVisible(actor)).map((e) => e.id);
    const aus = await this.ausencias.calendario(ids, r.desde, r.hasta);
    return { desde: r.desde.toISOString().slice(0, 10), hasta: r.hasta.toISOString().slice(0, 10), ausencias: aus.map(toAusenciaDto) };
  }

  @Post('ausencias')
  @UseGuards(RrhhGuard)
  async solicitarAusencia(@RrhhActor() actor: EmployeeRow, @Body() dto: SolicitarAusenciaDto): Promise<AbsenceDto> {
    return toAusenciaDto(await this.ausencias.solicitar(actor.id, dto, { email: actor.email }).catch(traducir));
  }

  @Get('ausencias/pendientes')
  @UseGuards(RrhhGuard)
  async ausenciasPendientes(@RrhhActor() actor: EmployeeRow): Promise<AbsenceDto[]> {
    if (actor.rrhhRole === 'EMPLEADO') throw new ForbiddenException('No apruebas ausencias.');
    const visibles = (await this.service.listVisible(actor)).filter((e) => e.id !== actor.id); // no te apruebas a ti mismo
    return (await this.ausencias.pendientesDe(visibles.map((e) => e.id))).map(toAusenciaDto);
  }

  @Post('ausencias/:id/anular')
  @UseGuards(RrhhGuard)
  async anularAusencia(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<AbsenceDto> {
    const solicitud = await this.ausencias.buscar(Number(id));
    if (!solicitud) throw new BadRequestException(`No existe la solicitud #${id}.`);
    const esGestion = gestionaPlantilla(actor.rrhhRole); // RRHH/Admin
    const esDueno = solicitud.employeeId === actor.id;
    // Pendiente: la puede cancelar el propio empleado o RRHH/Admin. Aprobada: sólo RRHH/Admin (borrado lógico).
    if (solicitud.status === 'PENDING') {
      if (!esDueno && !esGestion) throw new ForbiddenException('No puedes cancelar esa solicitud.');
    } else if (solicitud.status === 'APPROVED') {
      if (!esGestion) throw new ForbiddenException('Una ausencia aprobada solo la puede cancelar RRHH/Admin.');
    } else {
      throw new BadRequestException('Esa solicitud ya no está activa.');
    }
    const avisar = !esDueno; // si la cancela otro (un admin), se avisa al empleado
    return toAusenciaDto(await this.ausencias.anular(Number(id), { email: actor.email }, avisar).catch(traducir));
  }

  @Post('ausencias/:id/aprobar')
  @UseGuards(RrhhGuard)
  async aprobarAusencia(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: DecidirAusenciaDto): Promise<AbsenceDto> {
    return toAusenciaDto(await this.decidirAusencia(actor, Number(id), true, dto.note));
  }

  @Post('ausencias/:id/rechazar')
  @UseGuards(RrhhGuard)
  async rechazarAusencia(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: DecidirAusenciaDto): Promise<AbsenceDto> {
    return toAusenciaDto(await this.decidirAusencia(actor, Number(id), false, dto.note));
  }

  @Post('ausencias/:id/justificante')
  @UseGuards(RrhhGuard)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 11 * 1024 * 1024 } }))
  async subirJustificante(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @UploadedFile() file?: Express.Multer.File): Promise<AbsenceDto> {
    if (!file) throw new BadRequestException('Falta el fichero (campo "file").');
    await this.exigeAccesoAusencia(actor, Number(id));
    const subida = { buffer: file.buffer, originalname: file.originalname, mimetype: file.mimetype, size: file.size };
    return toAusenciaDto(await this.ausencias.adjuntar(Number(id), subida, { email: actor.email }).catch(traducir));
  }

  @Get('ausencias/:id/justificante')
  @UseGuards(RrhhGuard)
  async bajarJustificante(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Res() res: Response): Promise<void> {
    await this.exigeAccesoAusencia(actor, Number(id));
    const { buffer, nombre } = await this.ausencias.descargarJustificante(Number(id)).catch(traducir);
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.send(buffer);
  }

  /** Acceso a una ausencia (y su justificante): el propio empleado, o quien la vea (responsable/RRHH). */
  private async exigeAccesoAusencia(actor: EmployeeRow, id: number): Promise<void> {
    const ausencia = await this.ausencias.buscar(id);
    if (!ausencia) throw new BadRequestException(`No existe la solicitud #${id}.`);
    if (ausencia.employeeId === actor.id) return; // el dueño siempre
    const visibles = await this.service.listVisible(actor);
    if (!visibles.some((e) => e.id === ausencia.employeeId)) throw new ForbiddenException('No puedes acceder a esa solicitud.');
  }

  /** Decide una ausencia validando que el actor puede aprobar a ese empleado (responsable/RRHH, no a sí mismo). */
  private async decidirAusencia(actor: EmployeeRow, id: number, aprobar: boolean, nota?: string): Promise<AbsenceRow> {
    if (actor.rrhhRole === 'EMPLEADO') throw new ForbiddenException('No apruebas ausencias.');
    const solicitud = await this.ausencias.buscar(id);
    if (!solicitud) throw new BadRequestException(`No existe la solicitud #${id}.`);
    if (solicitud.employeeId === actor.id) throw new ForbiddenException('No puedes decidir tu propia ausencia.');
    const visibles = await this.service.listVisible(actor);
    if (!visibles.some((e) => e.id === solicitud.employeeId)) throw new ForbiddenException('Esa persona no está en tu equipo.');
    return this.ausencias.decidir(id, aprobar, { email: actor.email }, nota).catch(traducir);
  }

  // ---- Festivos (por centro o globales). Los ve cualquier empleado (para su calendario); los gestiona RRHH. ----

  @Get('festivos')
  @UseGuards(RrhhGuard)
  async festivosLista(@RrhhActor() actor: EmployeeRow, @Query('year') year?: string, @Query('centerId') centerId?: string): Promise<HolidayDto[]> {
    const y = year ? Number(year) : new Date().getFullYear();
    if (!Number.isInteger(y)) throw new BadRequestException('Año inválido.');
    // Quien gestiona puede pedir un centro concreto (o todos si no lo indica). El resto ve los suyos:
    // los globales + los de su propio centro.
    let filtro: number | null | undefined;
    if (gestionaPlantilla(actor.rrhhRole)) {
      filtro = centerId != null && centerId !== '' ? Number(centerId) : undefined;
    } else {
      filtro = actor.centerId ?? null; // globales (+ el propio centro si lo tiene)
    }
    return (await this.festivos.listAnio(y, filtro)).map(toHolidayDto);
  }

  @Post('festivos')
  @UseGuards(RrhhGuard)
  async festivoCrear(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateHolidayDto): Promise<HolidayDto> {
    exigeGestion(actor);
    return toHolidayDto(await this.festivos.crear(dto, { email: actor.email }).catch(traducir));
  }

  @Post('festivos/bulk')
  @UseGuards(RrhhGuard)
  async festivosBulk(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateHolidaysBulkDto): Promise<HolidaysBulkResultDto> {
    exigeGestion(actor);
    return this.festivos.crearBulk(dto, { email: actor.email }).catch(traducir);
  }

  @Delete('festivos/:id')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async festivoBorrar(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    exigeGestion(actor);
    await this.festivos.borrar(Number(id), { email: actor.email }).catch(traducir);
  }

  // ---- Panel de actividad RRHH (auditoría, sólo RRHH/Admin). ----

  @Get('actividad')
  @UseGuards(RrhhGuard)
  async actividadRrhh(
    @RrhhActor() actor: EmployeeRow,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('entity') entity?: string,
    @Query('actor') actorFiltro?: string,
  ): Promise<RrhhActivityListDto> {
    exigeGestion(actor);
    return this.actividad.list(Number(page) || 0, Number(pageSize) || 50, entity, actorFiltro);
  }

  // ---- Avisos in-app (cada empleado los suyos). ----

  @Get('notificaciones')
  @UseGuards(RrhhGuard)
  async notificaciones_(@RrhhActor() actor: EmployeeRow): Promise<NotificacionDto[]> {
    return (await this.notificaciones.listar(actor.id)).map((n: NotificationRow) => ({ id: n.id, message: n.message, link: n.link, read: n.read, createdAt: n.createdAt.toISOString() }));
  }

  @Get('notificaciones/no-leidas')
  @UseGuards(RrhhGuard)
  async noLeidas(@RrhhActor() actor: EmployeeRow): Promise<{ count: number }> {
    return { count: await this.notificaciones.noLeidas(actor.id) };
  }

  @Post('notificaciones/:id/leer')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async leerNotificacion(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    await this.notificaciones.marcarLeida(Number(id), actor.id);
  }

  @Post('notificaciones/leer-todas')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async leerTodas(@RrhhActor() actor: EmployeeRow): Promise<void> {
    await this.notificaciones.marcarTodas(actor.id);
  }

  /** Exige que `objetivo` esté en la rama visible del actor (si no, 403). Devuelve la ficha visible. */
  private async exigeVisible(actor: EmployeeRow, objetivo: number): Promise<EmployeeRow> {
    const visibles = await this.service.listVisible(actor);
    const fila = visibles.find((e) => e.id === objetivo);
    if (!fila) throw new ForbiddenException('No puedes ver los fichajes de ese empleado.');
    return fila;
  }

  // ---- Estructura organizativa: centros (multimarca) y departamentos. Sólo RRHH/Admin. ----

  @Get('centros')
  @UseGuards(RrhhGuard)
  async centros(@RrhhActor() actor: EmployeeRow): Promise<CenterDto[]> {
    exigeGestion(actor);
    return (await this.estructura.listCenters()).map(toCenterDto);
  }

  @Post('centros')
  @UseGuards(RrhhGuard)
  async crearCentro(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateCenterDto): Promise<CenterDto> {
    exigeGestion(actor);
    return toCenterDto(await this.estructura.crearCentro(dto, { email: actor.email }).catch(traducir));
  }

  @Patch('centros/:id')
  @UseGuards(RrhhGuard)
  async editarCentro(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: UpdateCenterDto): Promise<CenterDto> {
    exigeGestion(actor);
    return toCenterDto(await this.estructura.editarCentro(Number(id), dto, { email: actor.email }).catch(traducir));
  }

  @Delete('centros/:id')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async borrarCentro(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    exigeGestion(actor);
    await this.estructura.borrarCentro(Number(id), { email: actor.email }).catch(traducir);
  }

  @Get('departamentos')
  @UseGuards(RrhhGuard)
  async departamentos(@RrhhActor() actor: EmployeeRow): Promise<DepartmentDto[]> {
    exigeGestion(actor);
    return (await this.estructura.listDepartments()).map(toDeptDto);
  }

  @Post('departamentos')
  @UseGuards(RrhhGuard)
  async crearDepartamento(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateDepartmentDto): Promise<DepartmentDto> {
    exigeGestion(actor);
    return toDeptDto(await this.estructura.crearDepartamento(dto, { email: actor.email }).catch(traducir));
  }

  @Patch('departamentos/:id')
  @UseGuards(RrhhGuard)
  async editarDepartamento(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: UpdateDepartmentDto): Promise<DepartmentDto> {
    exigeGestion(actor);
    return toDeptDto(await this.estructura.editarDepartamento(Number(id), dto, { email: actor.email }).catch(traducir));
  }

  @Delete('departamentos/:id')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async borrarDepartamento(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    exigeGestion(actor);
    await this.estructura.borrarDepartamento(Number(id), { email: actor.email }).catch(traducir);
  }

  // ==================== REQ-012 · Bloque 3 · Gestión maestra (sólo RRHH/Admin) ====================
  // CRUD de la capa organizativa que hoy sólo nacía por el importador: empresas, zonas (con convenio),
  // convenios (con su editor de permisos) y los catálogos (categoría / tipo de contrato / sección).

  // ---- Empresas ----

  @Get('maestros/empresas')
  @UseGuards(RrhhGuard)
  async empresas(@RrhhActor() actor: EmployeeRow): Promise<CompanyDto[]> {
    exigeGestion(actor);
    return (await this.maestros.listEmpresas()).map(toCompanyDto);
  }

  @Post('maestros/empresas')
  @UseGuards(RrhhGuard)
  async crearEmpresa(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateCompanyDto): Promise<CompanyDto> {
    exigeGestion(actor);
    return toCompanyDto(await this.maestros.crearEmpresa(dto, { email: actor.email }).catch(traducir));
  }

  @Patch('maestros/empresas/:id')
  @UseGuards(RrhhGuard)
  async editarEmpresa(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: UpdateCompanyDto): Promise<CompanyDto> {
    exigeGestion(actor);
    return toCompanyDto(await this.maestros.editarEmpresa(Number(id), dto, { email: actor.email }).catch(traducir));
  }

  @Delete('maestros/empresas/:id')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async borrarEmpresa(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    exigeGestion(actor);
    await this.maestros.borrarEmpresa(Number(id), { email: actor.email }).catch(traducir);
  }

  // ---- Zonas ----

  @Get('maestros/zonas')
  @UseGuards(RrhhGuard)
  async zonas(@RrhhActor() actor: EmployeeRow): Promise<ZoneDto[]> {
    exigeGestion(actor);
    return (await this.maestros.listZonas()).map(toZoneDto);
  }

  @Post('maestros/zonas')
  @UseGuards(RrhhGuard)
  async crearZona(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateZoneDto): Promise<ZoneDto> {
    exigeGestion(actor);
    return toZoneDto(await this.maestros.crearZona(dto, { email: actor.email }).catch(traducir));
  }

  @Patch('maestros/zonas/:id')
  @UseGuards(RrhhGuard)
  async editarZona(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: UpdateZoneDto): Promise<ZoneDto> {
    exigeGestion(actor);
    return toZoneDto(await this.maestros.editarZona(Number(id), dto, { email: actor.email }).catch(traducir));
  }

  @Delete('maestros/zonas/:id')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async borrarZona(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    exigeGestion(actor);
    await this.maestros.borrarZona(Number(id), { email: actor.email }).catch(traducir);
  }

  // ---- Convenios ----

  @Get('maestros/convenios')
  @UseGuards(RrhhGuard)
  async convenios(@RrhhActor() actor: EmployeeRow): Promise<ConvenioDto[]> {
    exigeGestion(actor);
    return (await this.maestros.listConvenios()).map(toConvenioDto);
  }

  @Post('maestros/convenios')
  @UseGuards(RrhhGuard)
  async crearConvenio(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateConvenioDto): Promise<ConvenioDto> {
    exigeGestion(actor);
    return toConvenioDto(await this.maestros.crearConvenio(dto, { email: actor.email }).catch(traducir));
  }

  @Patch('maestros/convenios/:id')
  @UseGuards(RrhhGuard)
  async editarConvenio(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: UpdateConvenioDto): Promise<ConvenioDto> {
    exigeGestion(actor);
    return toConvenioDto(await this.maestros.editarConvenio(Number(id), dto, { email: actor.email }).catch(traducir));
  }

  @Delete('maestros/convenios/:id')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async borrarConvenio(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    exigeGestion(actor);
    await this.maestros.borrarConvenio(Number(id), { email: actor.email }).catch(traducir);
  }

  // ---- Permisos de un convenio (el editor convenio→permisos) ----

  @Get('maestros/convenios/:id/permisos')
  @UseGuards(RrhhGuard)
  async permisosConvenio(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<ConvenioPermisoDto[]> {
    exigeGestion(actor);
    return (await this.maestros.permisosDeConvenio(Number(id)).catch(traducir)).map(toConvenioPermisoDto);
  }

  @Put('maestros/convenios/:id/permisos')
  @UseGuards(RrhhGuard)
  async setPermisosConvenio(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: SetConvenioPermisosDto): Promise<ConvenioPermisoDto[]> {
    exigeGestion(actor);
    return (await this.maestros.setPermisosDeConvenio(Number(id), dto, { email: actor.email }).catch(traducir)).map(toConvenioPermisoDto);
  }

  // ---- Tipos de ausencia (para poblar el editor de permisos) ----

  @Get('maestros/tipos-ausencia')
  @UseGuards(RrhhGuard)
  async tiposAusenciaMaestros(@RrhhActor() actor: EmployeeRow): Promise<AbsenceTypeDto[]> {
    exigeGestion(actor);
    // Todos los tipos (no sólo activos): el editor los ofrece para asignarlos a un convenio.
    return (await this.ausencias.listTipos(false)).map(toTipoAusenciaDto);
  }

  // ---- Catálogos: categorías ----

  @Get('maestros/categorias')
  @UseGuards(RrhhGuard)
  async categorias(@RrhhActor() actor: EmployeeRow): Promise<CategoriaDto[]> {
    exigeGestion(actor);
    return (await this.maestros.listCategorias()).map(toCategoriaDto);
  }

  @Post('maestros/categorias')
  @UseGuards(RrhhGuard)
  async crearCategoria(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateCategoriaDto): Promise<CategoriaDto> {
    exigeGestion(actor);
    return toCategoriaDto(await this.maestros.crearCategoria(dto, { email: actor.email }).catch(traducir));
  }

  @Patch('maestros/categorias/:id')
  @UseGuards(RrhhGuard)
  async editarCategoria(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: UpdateCategoriaDto): Promise<CategoriaDto> {
    exigeGestion(actor);
    return toCategoriaDto(await this.maestros.editarCategoria(Number(id), dto, { email: actor.email }).catch(traducir));
  }

  @Delete('maestros/categorias/:id')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async borrarCategoria(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    exigeGestion(actor);
    await this.maestros.borrarCategoria(Number(id), { email: actor.email }).catch(traducir);
  }

  // ---- Catálogos: tipos de contrato ----

  @Get('maestros/contratos')
  @UseGuards(RrhhGuard)
  async contratos(@RrhhActor() actor: EmployeeRow): Promise<ContractTypeDto[]> {
    exigeGestion(actor);
    return (await this.maestros.listContratos()).map(toContractTypeDto);
  }

  @Post('maestros/contratos')
  @UseGuards(RrhhGuard)
  async crearContrato(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateContractTypeDto): Promise<ContractTypeDto> {
    exigeGestion(actor);
    return toContractTypeDto(await this.maestros.crearContrato(dto, { email: actor.email }).catch(traducir));
  }

  @Patch('maestros/contratos/:id')
  @UseGuards(RrhhGuard)
  async editarContrato(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: UpdateContractTypeDto): Promise<ContractTypeDto> {
    exigeGestion(actor);
    return toContractTypeDto(await this.maestros.editarContrato(Number(id), dto, { email: actor.email }).catch(traducir));
  }

  @Delete('maestros/contratos/:id')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async borrarContrato(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    exigeGestion(actor);
    await this.maestros.borrarContrato(Number(id), { email: actor.email }).catch(traducir);
  }

  // ---- Catálogos: secciones ----

  @Get('maestros/secciones')
  @UseGuards(RrhhGuard)
  async secciones(@RrhhActor() actor: EmployeeRow): Promise<SeccionDto[]> {
    exigeGestion(actor);
    return (await this.maestros.listSecciones()).map(toSeccionDto);
  }

  @Post('maestros/secciones')
  @UseGuards(RrhhGuard)
  async crearSeccion(@RrhhActor() actor: EmployeeRow, @Body() dto: CreateSeccionDto): Promise<SeccionDto> {
    exigeGestion(actor);
    return toSeccionDto(await this.maestros.crearSeccion(dto, { email: actor.email }).catch(traducir));
  }

  @Patch('maestros/secciones/:id')
  @UseGuards(RrhhGuard)
  async editarSeccion(@RrhhActor() actor: EmployeeRow, @Param('id') id: string, @Body() dto: UpdateSeccionDto): Promise<SeccionDto> {
    exigeGestion(actor);
    return toSeccionDto(await this.maestros.editarSeccion(Number(id), dto, { email: actor.email }).catch(traducir));
  }

  @Delete('maestros/secciones/:id')
  @HttpCode(204)
  @UseGuards(RrhhGuard)
  async borrarSeccion(@RrhhActor() actor: EmployeeRow, @Param('id') id: string): Promise<void> {
    exigeGestion(actor);
    await this.maestros.borrarSeccion(Number(id), { email: actor.email }).catch(traducir);
  }
}
