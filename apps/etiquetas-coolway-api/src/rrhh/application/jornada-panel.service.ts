import { Inject, Injectable } from '@nestjs/common';
import { PASSWORD_HASHER, PasswordHasher } from '../../auth/application/ports';
import { erroresHorarioHabitual, type DiaHabitual } from '../domain/horario-habitual';
import { aperturaDelDia, erroresHorarioSemanal, type Apertura, type FilaHorarioSemanal, type Tramo } from '../domain/horario-tienda';
import { duracionNetaTurno, evaluarTurno, LIMITES_GENERALES, resolverLimites, type LimitesConvenio, type Turno } from '../domain/limites-jornada';
import { esPinValido } from '../domain/pin';
import { gestionaPlantilla } from '../domain/rrhh-org';
import { claveDiaEn, esYmd, esZonaValida, instanteDe, lunesDe, sumarDias, ZONA_POR_DEFECTO } from '../domain/zona-horaria';
import { FichajeError } from './fichaje.service';
import { HorarioTiendaRow, JORNADA_ADMIN_REPOSITORY, JornadaAdminRepository } from './jornada-admin.port';
import { controlActivo, JORNADA_REPOSITORY, JornadaRepository, TurnoRow } from './jornada.port';
import { EmployeeRow } from './ports';
import { RRHH_ACTIVITY_RECORDER, RrhhActivityRecorder } from './rrhh-activity.port';
import { RrhhService } from './rrhh.service';
import { ZONA_RESOLVER, ZonaResolver, zonaVigente } from './zona.port';

export interface PersonaCuadrante {
  empleado: EmployeeRow;
  minutosSemanaCorresponden: number;
  turnos: TurnoRow[];
  excepciones: { fecha: string; motivo: string }[];
  controlJornada: boolean | null;
  controlEfectivo: boolean;
  tienePin: boolean;
  /** AUTO-49 · Días de la semana cubiertos por su horario habitual. */
  habitual: TurnoRow[];
}

export type ResultadoTurno = { ok: true; turno: TurnoRow | null } | { ok: false; motivos: string[] };

const MIN_DIA = 1440;

/** AUTO-49 · Lee los días del horario habitual que manda el panel (números enteros; lo demás lo valida el dominio). */
function leerDiasHabitual(entrada: unknown): DiaHabitual[] {
  const dias = (entrada as { dias?: unknown })?.dias;
  if (!Array.isArray(dias)) throw new FichajeError('Falta el horario habitual (los días).');
  return dias.map((d) => {
    const o = (d ?? {}) as Record<string, unknown>;
    const n = (k: string) => (typeof o[k] === 'number' ? (o[k] as number) : Number.NaN);
    return { diaSemana: n('diaSemana'), entradaDesde: n('entradaDesde'), entradaHasta: n('entradaHasta'), netoMin: n('netoMin'), descansoMin: o.descansoMin == null ? 0 : n('descansoMin') };
  });
}

/** Tramos de la UI (por día) → filas del horario semanal. */
function aFilas(semanal: { diaSemana: number; tramos: Tramo[] }[]): FilaHorarioSemanal[] {
  return (semanal ?? []).flatMap((d) => (d.tramos ?? []).map((t) => ({ diaSemana: Number(d.diaSemana), abre: Number(t.abre), cierra: Number(t.cierra) })));
}

function validarLimite(nombre: string, v: unknown, max: number): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > max) throw new FichajeError(`${nombre}: valor no válido.`);
  return n;
}

/**
 * AUTO-46 · Pantallas del panel para el control de jornada: horario y zona de cada tienda, límites del convenio,
 * cuadrante semanal, excepciones del encargado, activar el control y PIN. Todo cambio queda en la actividad de RRHH.
 *
 * Permisos: RRHH/Admin todo; el encargado (MANAGER) el cuadrante y las excepciones de las personas que dependen de él
 * y las excepciones de apertura de su propia tienda; el trabajador solo ve su semana (desde la app).
 */
@Injectable()
export class JornadaPanelService {
  constructor(
    @Inject(JORNADA_ADMIN_REPOSITORY) private readonly admin: JornadaAdminRepository,
    @Inject(JORNADA_REPOSITORY) private readonly jornada: JornadaRepository,
    @Inject(ZONA_RESOLVER) private readonly zonas: ZonaResolver,
    @Inject(RRHH_ACTIVITY_RECORDER) private readonly actividad: RrhhActivityRecorder,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    private readonly rrhh: RrhhService,
  ) {}

  // ---------------------------------------------------------------------------------------------------------------
  // Permisos
  // ---------------------------------------------------------------------------------------------------------------

  private exigeGestion(actor: EmployeeRow): void {
    if (!gestionaPlantilla(actor.rrhhRole)) throw new FichajeError('Solo RRHH o Admin pueden hacer esto.');
  }

  private esEncargadoDe(actor: EmployeeRow, centerId: number): boolean {
    return gestionaPlantilla(actor.rrhhRole) || (actor.rrhhRole === 'MANAGER' && actor.centerId === centerId);
  }

  /** Personas cuyo cuadrante puede EDITAR: RRHH/Admin toda su rama; un encargado, quienes dependen de él (no él mismo). */
  private async editables(actor: EmployeeRow): Promise<EmployeeRow[]> {
    if (!gestionaPlantilla(actor.rrhhRole) && actor.rrhhRole !== 'MANAGER') return [];
    const visibles = (await this.rrhh.listVisible(actor)).filter((e) => e.active);
    return gestionaPlantilla(actor.rrhhRole) ? visibles : visibles.filter((e) => e.id !== actor.id);
  }

  private async exigeEditable(actor: EmployeeRow, employeeId: number): Promise<EmployeeRow> {
    const e = (await this.editables(actor)).find((x) => x.id === employeeId);
    if (!e) throw new FichajeError('No puedes cambiar el cuadrante de esa persona.');
    return e;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Horario, zona y control de la tienda
  // ---------------------------------------------------------------------------------------------------------------

  async horarioTienda(actor: EmployeeRow, centerId: number): Promise<HorarioTiendaRow> {
    if (!this.esEncargadoDe(actor, centerId)) throw new FichajeError('Solo RRHH o el encargado de esa tienda pueden verlo.');
    const hoy = claveDiaEn(new Date(), await this.zonas.zonaDeCentro(centerId, new Date()));
    const h = await this.admin.horarioTienda(centerId, sumarDias(hoy, -30));
    if (!h) throw new FichajeError('Esa tienda no existe.');
    return h;
  }

  async guardarHorarioSemanal(actor: EmployeeRow, centerId: number, semanal: { diaSemana: number; tramos: Tramo[] }[]): Promise<HorarioTiendaRow> {
    this.exigeGestion(actor);
    const antes = await this.horarioTienda(actor, centerId);
    const filas = aFilas(semanal);
    const errores = erroresHorarioSemanal(filas);
    if (errores.length) throw new FichajeError(errores.join(' '));
    await this.admin.guardarHorarioSemanal(centerId, filas);
    await this.actividad.record({ actorEmail: actor.email, action: 'UPDATE', entity: 'HORARIO_TIENDA', entityId: String(centerId), before: antes.semanal, after: filas, summary: `Cambió el horario de apertura de ${antes.centro}` });
    return this.horarioTienda(actor, centerId);
  }

  /**
   * Cambia la zona horaria de una tienda CON FECHA DE EFECTO: se añade al historial (no se sobrescribe), los fichajes
   * ya hechos conservan la suya y los turnos desde esa fecha mantienen su hora local en la zona nueva.
   */
  async cambiarZona(actor: EmployeeRow, centerId: number, timeZone: string, desde: string): Promise<{ zona: string; desde: string; turnosAfectados: number }> {
    this.exigeGestion(actor);
    if (!esZonaValida(timeZone)) throw new FichajeError(`«${timeZone}» no es una zona horaria con nombre (p. ej. Europe/Madrid, Atlantic/Canary). No valen desfases fijos como UTC+1.`);
    if (!esYmd(desde)) throw new FichajeError('Falta la fecha desde la que vale (YYYY-MM-DD).');
    const antes = await this.horarioTienda(actor, centerId);
    const historial = [...antes.zonas.filter((z) => z.desde !== desde), { timeZone, desde, actorEmail: actor.email }];
    const vigente = zonaVigente(historial, new Date(), claveDiaEn);
    const turnosAfectados = await this.admin.contarTurnosDesde(centerId, desde);
    await this.admin.guardarZona(centerId, timeZone, desde, actor.email, vigente);
    await this.actividad.record({
      actorEmail: actor.email,
      action: 'UPDATE',
      entity: 'HORARIO_TIENDA',
      entityId: String(centerId),
      before: antes.zonas,
      after: historial,
      summary: `Cambió la zona horaria de ${antes.centro} a ${timeZone} desde el ${desde}`,
    });
    return { zona: vigente, desde, turnosAfectados };
  }

  async guardarExcepcionApertura(actor: EmployeeRow, centerId: number, e: { fecha: string; cerrado: boolean; tramos: Tramo[]; motivo?: string | null }): Promise<HorarioTiendaRow> {
    if (!this.esEncargadoDe(actor, centerId)) throw new FichajeError('Solo RRHH o el encargado de esa tienda pueden cambiar su apertura.');
    if (!esYmd(e?.fecha)) throw new FichajeError('Falta la fecha (YYYY-MM-DD).');
    const tramos = e.cerrado ? [] : (e.tramos ?? []).map((t) => ({ abre: Number(t.abre), cierra: Number(t.cierra) }));
    if (!e.cerrado) {
      if (tramos.length === 0) throw new FichajeError('Pon al menos un tramo de apertura, o márcala como cerrada.');
      const errores = erroresHorarioSemanal(tramos.map((t) => ({ diaSemana: 1, ...t })));
      if (errores.length) throw new FichajeError(errores.join(' ').replace(/El lunes/g, 'Ese día'));
    }
    const centro = await this.admin.centroExiste(centerId);
    if (!centro) throw new FichajeError('Esa tienda no existe.');
    await this.admin.guardarExcepcionApertura(centerId, { fecha: e.fecha, cerrado: Boolean(e.cerrado), tramos, motivo: e.motivo?.trim() || null }, actor.email);
    await this.actividad.record({ actorEmail: actor.email, action: 'UPDATE', entity: 'HORARIO_TIENDA', entityId: String(centerId), after: { ...e, tramos }, summary: `Puso una excepción de apertura en ${centro.nombre} el ${e.fecha}` });
    return this.horarioTienda(actor, centerId);
  }

  async borrarExcepcionApertura(actor: EmployeeRow, centerId: number, fecha: string): Promise<HorarioTiendaRow> {
    if (!this.esEncargadoDe(actor, centerId)) throw new FichajeError('Solo RRHH o el encargado de esa tienda pueden cambiar su apertura.');
    if (await this.admin.borrarExcepcionApertura(centerId, fecha)) {
      await this.actividad.record({ actorEmail: actor.email, action: 'DELETE', entity: 'HORARIO_TIENDA', entityId: String(centerId), summary: `Quitó la excepción de apertura del ${fecha}` });
    }
    return this.horarioTienda(actor, centerId);
  }

  /** Activa/desactiva el control de jornada de una tienda. Devuelve quién no tiene turnos esta semana (para avisar). */
  async controlCentro(actor: EmployeeRow, centerId: number, activo: boolean): Promise<{ sinTurnosEstaSemana: string[] }> {
    this.exigeGestion(actor);
    const centro = await this.admin.centroExiste(centerId);
    if (!centro) throw new FichajeError('Esa tienda no existe.');
    await this.admin.controlCentro(centerId, Boolean(activo));
    await this.actividad.record({ actorEmail: actor.email, action: 'UPDATE', entity: 'CENTRO', entityId: String(centerId), after: { controlJornada: activo }, summary: `${activo ? 'Activó' : 'Desactivó'} el control de jornada en ${centro.nombre}` });
    const plantilla = (await this.rrhh.listVisible(actor)).filter((e) => e.active && e.centerId === centerId);
    return { sinTurnosEstaSemana: activo ? await this.sinTurnosEstaSemana(plantilla) : [] };
  }

  async controlEmpleado(actor: EmployeeRow, employeeId: number, activo: boolean | null): Promise<{ sinTurnosEstaSemana: string[] }> {
    this.exigeGestion(actor);
    const e = (await this.rrhh.listVisible(actor)).find((x) => x.id === employeeId);
    if (!e) throw new FichajeError('Ese empleado no existe.');
    await this.admin.controlEmpleado(employeeId, activo);
    const texto = activo === null ? 'Dejó heredar del centro' : activo ? 'Activó' : 'Desactivó';
    await this.actividad.record({ actorEmail: actor.email, action: 'UPDATE', entity: 'EMPLEADO', entityId: String(employeeId), after: { controlJornada: activo }, summary: `${texto} el control de jornada de ${e.fullName}` });
    return { sinTurnosEstaSemana: activo ? await this.sinTurnosEstaSemana([e]) : [] };
  }

  private async sinTurnosEstaSemana(personas: EmployeeRow[]): Promise<string[]> {
    if (personas.length === 0) return [];
    const lunes = lunesDe(claveDiaEn(new Date(), ZONA_POR_DEFECTO));
    const turnos = await this.admin.turnosDe(personas.map((p) => p.id), lunes, sumarDias(lunes, 6));
    const con = new Set(turnos.map((t) => t.employeeId));
    // AUTO-49 · Quien tiene horario habitual (propio o de su departamento) no está «sin turnos».
    const habitual = await Promise.all(personas.map((p) => (con.has(p.id) ? true : this.jornada.tieneHorarioHabitual(p.id))));
    return personas.filter((p, i) => !con.has(p.id) && !habitual[i]).map((p) => p.fullName);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Límites del convenio
  // ---------------------------------------------------------------------------------------------------------------

  async limitesConvenio(actor: EmployeeRow, convenioId: number): Promise<LimitesConvenio & { nombre: string }> {
    this.exigeGestion(actor);
    const l = await this.admin.limitesConvenio(convenioId);
    if (!l) throw new FichajeError('Ese convenio no existe.');
    return l;
  }

  async guardarLimitesConvenio(actor: EmployeeRow, convenioId: number, dto: LimitesConvenio): Promise<LimitesConvenio & { nombre: string }> {
    const antes = await this.limitesConvenio(actor, convenioId);
    const l: LimitesConvenio = {
      maxMinDia: validarLimite('Máximo diario', dto?.maxMinDia, MIN_DIA),
      maxMinSemana: validarLimite('Máximo semanal', dto?.maxMinSemana, 7 * MIN_DIA),
      descansoMinEntreJornadas: validarLimite('Descanso entre jornadas', dto?.descansoMinEntreJornadas, 2 * MIN_DIA),
      margenMinEntrada: validarLimite('Margen para fichar antes', dto?.margenMinEntrada, 120),
    };
    await this.admin.guardarLimitesConvenio(convenioId, l);
    await this.actividad.record({ actorEmail: actor.email, action: 'UPDATE', entity: 'CONVENIO', entityId: String(convenioId), before: antes, after: l, summary: `Cambió los límites de jornada del convenio ${antes.nombre}` });
    return this.limitesConvenio(actor, convenioId);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Cuadrante
  // ---------------------------------------------------------------------------------------------------------------

  async cuadrante(actor: EmployeeRow, lunesQuery?: string, centerId?: number): Promise<{ lunes: string; personas: PersonaCuadrante[] }> {
    const lunes = lunesDe(lunesQuery && esYmd(lunesQuery) ? lunesQuery : claveDiaEn(new Date(), ZONA_POR_DEFECTO));
    let personas = gestionaPlantilla(actor.rrhhRole) || actor.rrhhRole === 'MANAGER' ? (await this.rrhh.listVisible(actor)).filter((e) => e.active) : [actor];
    if (centerId != null) personas = personas.filter((p) => p.centerId === centerId);
    const ids = personas.map((p) => p.id);
    const domingo = sumarDias(lunes, 6);
    const [turnos, excepciones, configs, pins, efectivos] = await Promise.all([
      this.admin.turnosDe(ids, lunes, domingo),
      this.admin.excepcionesJornadaDe(ids, lunes, domingo),
      Promise.all(ids.map((id) => this.jornada.config(id))),
      Promise.all(ids.map((id) => this.jornada.datosPin(id))),
      Promise.all(ids.map((id) => this.jornada.turnos(id, lunes, domingo))),
    ]);
    return {
      lunes,
      personas: personas.map((p, i) => ({
        empleado: p,
        minutosSemanaCorresponden: resolverLimites(configs[i]?.convenio ?? null, p.weeklyMinutes).minSemana,
        turnos: turnos.filter((t) => t.employeeId === p.id),
        excepciones: excepciones.filter((e) => e.employeeId === p.id).map(({ fecha, motivo }) => ({ fecha, motivo })),
        controlJornada: configs[i]?.controlEmpleado ?? null,
        controlEfectivo: controlActivo(configs[i] ?? null),
        tienePin: Boolean(pins[i]?.pinHash),
        habitual: efectivos[i].filter((t) => t.origen === 'HABITUAL'),
      })),
    };
  }

  /** Comprueba un turno contra apertura, contrato, convenio y descanso (lee de BD el resto de la semana). */
  async evaluarTurnoDe(employeeId: number, fecha: string, turno: Turno): Promise<{ ok: true; netoMin: number } | { ok: false; motivos: string[] }> {
    const cfg = await this.jornada.config(employeeId);
    if (!cfg) return { ok: false, motivos: ['Ese empleado no existe.'] };
    const zonaHoy = cfg.centerId != null ? await this.zonas.zonaDeCentro(cfg.centerId, new Date()) : ZONA_POR_DEFECTO;
    // La zona que vale es la de la tienda en ESA fecha (puede haber un cambio de zona programado).
    const zona = cfg.centerId != null ? await this.zonas.zonaDeCentro(cfg.centerId, instanteDe(fecha, 12 * 60, zonaHoy) ?? new Date()) : ZONA_POR_DEFECTO;
    const apertura: Apertura = cfg.centerId != null ? aperturaDelDia({ fecha, ...(await this.jornada.apertura(cfg.centerId, fecha)) }) : { limitada: false };
    const lunes = lunesDe(fecha);
    const [semana, alrededor] = await Promise.all([
      this.admin.turnosDe([employeeId], lunes, sumarDias(lunes, 6)),
      this.admin.turnosDe([employeeId], sumarDias(fecha, -2), sumarDias(fecha, 2)),
    ]);
    const otros = semana.filter((t) => t.fecha !== fecha).reduce((s, t) => s + (duracionNetaTurno(t, t.fecha, zona) ?? 0), 0);
    const anterior = alrededor.filter((t) => t.fecha < fecha).pop();
    const siguiente = alrededor.find((t) => t.fecha > fecha);
    return evaluarTurno({
      fecha,
      zona,
      turno,
      apertura,
      limites: resolverLimites(cfg.convenio, cfg.weeklyMinutes),
      minutosOtrosTurnosSemana: otros,
      finTurnoAnterior: anterior ? instanteDe(anterior.fecha, anterior.fin, zona) : null,
      inicioTurnoSiguiente: siguiente ? instanteDe(siguiente.fecha, siguiente.inicio, zona) : null,
    });
  }

  private async hoyDe(employeeId: number): Promise<string> {
    return claveDiaEn(new Date(), await this.zonas.zonaDe(employeeId, new Date()));
  }

  async guardarTurno(actor: EmployeeRow, employeeId: number, fecha: string, turno: Turno | null): Promise<ResultadoTurno> {
    const e = await this.exigeEditable(actor, employeeId);
    if (!esYmd(fecha)) throw new FichajeError('Fecha inválida (usa YYYY-MM-DD).');
    if (fecha < (await this.hoyDe(employeeId))) {
      throw new FichajeError('No se puede cambiar el turno de un día pasado: las correcciones de días pasados las hace RRHH sobre los fichajes.');
    }
    if (turno === null) {
      const borrado = await this.admin.borrarTurno(employeeId, fecha);
      if (borrado) await this.actividad.record({ actorEmail: actor.email, action: 'DELETE', entity: 'TURNO', entityId: `${employeeId}:${fecha}`, before: borrado, summary: `Dejó libre a ${e.fullName} el ${fecha}` });
      return { ok: true, turno: null };
    }
    const t: Turno = { inicio: Number(turno.inicio), fin: Number(turno.fin), descansoMin: Number(turno.descansoMin ?? 0) };
    const ev = await this.evaluarTurnoDe(employeeId, fecha, t);
    if (!ev.ok) return ev;
    const guardado = await this.admin.guardarTurno(employeeId, fecha, t, actor.email);
    await this.actividad.record({ actorEmail: actor.email, action: 'UPDATE', entity: 'TURNO', entityId: `${employeeId}:${fecha}`, after: guardado, summary: `Puso el turno de ${e.fullName} el ${fecha}` });
    return { ok: true, turno: guardado };
  }

  /** Copia los turnos de una semana a la siguiente (con las mismas comprobaciones); avisa de lo que no se copia. */
  // ---------------------------------------------------------------------------------------------------------------
  // AUTO-49 · Horario habitual (persona o departamento)
  // ---------------------------------------------------------------------------------------------------------------

  /** Horario habitual de una persona y, si no tiene propio, el de su departamento (que es el que se le aplica). */
  async horarioHabitualPersona(actor: EmployeeRow, employeeId: number): Promise<{ dias: DiaHabitual[]; heredado: { departamento: string; dias: DiaHabitual[] } | null; maxMinDia: number }> {
    const e = await this.exigeEditable(actor, employeeId);
    const [dias, cfg] = await Promise.all([this.jornada.horarioHabitual({ employeeId }), this.jornada.config(employeeId)]);
    const delDepto = !dias.length && e.departmentId != null ? await this.jornada.horarioHabitual({ departmentId: e.departmentId }) : [];
    return {
      dias,
      heredado: delDepto.length ? { departamento: e.department ?? 'su departamento', dias: delDepto } : null,
      maxMinDia: resolverLimites(cfg?.convenio ?? null, e.weeklyMinutes).maxMinDia,
    };
  }

  async guardarHorarioHabitualPersona(actor: EmployeeRow, employeeId: number, entrada: unknown): Promise<{ dias: DiaHabitual[]; heredado: { departamento: string; dias: DiaHabitual[] } | null; maxMinDia: number }> {
    const antes = await this.horarioHabitualPersona(actor, employeeId);
    const dias = leerDiasHabitual(entrada);
    const errores = erroresHorarioHabitual(dias, antes.maxMinDia);
    if (errores.length) throw new FichajeError(errores.join(' '));
    await this.jornada.guardarHorarioHabitual({ employeeId }, dias);
    await this.actividad.record({ actorEmail: actor.email, action: 'UPDATE', entity: 'EMPLEADO', entityId: String(employeeId), before: { horarioHabitual: antes.dias }, after: { horarioHabitual: dias }, summary: dias.length ? 'Cambió el horario habitual' : 'Quitó el horario habitual' });
    return this.horarioHabitualPersona(actor, employeeId);
  }

  /** Horario habitual de un departamento (solo RRHH/Admin). Se valida con el máximo diario general. */
  async horarioHabitualDepartamento(actor: EmployeeRow, departmentId: number): Promise<{ dias: DiaHabitual[]; heredado: null; maxMinDia: number }> {
    this.exigeGestion(actor);
    return { dias: await this.jornada.horarioHabitual({ departmentId }), heredado: null, maxMinDia: LIMITES_GENERALES.maxMinDia };
  }

  async guardarHorarioHabitualDepartamento(actor: EmployeeRow, departmentId: number, entrada: unknown): Promise<{ dias: DiaHabitual[]; heredado: null; maxMinDia: number }> {
    const antes = await this.horarioHabitualDepartamento(actor, departmentId);
    const dias = leerDiasHabitual(entrada);
    const errores = erroresHorarioHabitual(dias, antes.maxMinDia);
    if (errores.length) throw new FichajeError(errores.join(' '));
    await this.jornada.guardarHorarioHabitual({ departmentId }, dias);
    await this.actividad.record({ actorEmail: actor.email, action: 'UPDATE', entity: 'DEPARTAMENTO', entityId: String(departmentId), before: { horarioHabitual: antes.dias }, after: { horarioHabitual: dias }, summary: dias.length ? 'Cambió el horario habitual del departamento' : 'Quitó el horario habitual del departamento' });
    return this.horarioHabitualDepartamento(actor, departmentId);
  }

  async copiarSemana(actor: EmployeeRow, lunesOrigen: string, employeeIds?: number[]): Promise<{ copiados: number; noCopiados: { employeeId: number; nombre: string; fecha: string; motivos: string[] }[] }> {
    if (!esYmd(lunesOrigen)) throw new FichajeError('Fecha inválida (usa YYYY-MM-DD).');
    const lunes = lunesDe(lunesOrigen);
    let personas = await this.editables(actor);
    if (employeeIds?.length) personas = personas.filter((p) => employeeIds.includes(p.id));
    if (personas.length === 0) throw new FichajeError('No hay nadie cuyo cuadrante puedas copiar.');
    const ids = personas.map((p) => p.id);
    const [origen, destino] = await Promise.all([this.admin.turnosDe(ids, lunes, sumarDias(lunes, 6)), this.admin.turnosDe(ids, sumarDias(lunes, 7), sumarDias(lunes, 13))]);
    const yaPuestos = new Set(destino.map((t) => `${t.employeeId}:${t.fecha}`));
    let copiados = 0;
    const noCopiados: { employeeId: number; nombre: string; fecha: string; motivos: string[] }[] = [];
    for (const t of origen) {
      const p = personas.find((x) => x.id === t.employeeId)!;
      const fecha = sumarDias(t.fecha, 7);
      if (yaPuestos.has(`${t.employeeId}:${fecha}`)) {
        noCopiados.push({ employeeId: p.id, nombre: p.fullName, fecha, motivos: ['Ya tenía turno ese día.'] });
        continue;
      }
      const r = await this.guardarTurno(actor, t.employeeId, fecha, { inicio: t.inicio, fin: t.fin, descansoMin: t.descansoMin }).catch((e: Error) => ({ ok: false as const, motivos: [e.message] }));
      if (r.ok) copiados++;
      else noCopiados.push({ employeeId: p.id, nombre: p.fullName, fecha, motivos: r.motivos });
    }
    return { copiados, noCopiados };
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Excepciones del encargado y PIN
  // ---------------------------------------------------------------------------------------------------------------

  async abrirExcepcion(actor: EmployeeRow, employeeId: number, fecha: string, motivo: string): Promise<void> {
    const e = await this.exigeEditable(actor, employeeId);
    if (!esYmd(fecha)) throw new FichajeError('Fecha inválida (usa YYYY-MM-DD).');
    const texto = String(motivo ?? '').trim();
    if (!texto) throw new FichajeError('El motivo de la excepción es obligatorio.');
    if (fecha < (await this.hoyDe(employeeId))) throw new FichajeError('No se puede abrir una excepción para un día pasado.');
    await this.admin.guardarExcepcionJornada(employeeId, fecha, texto.slice(0, 200), actor.email);
    await this.actividad.record({ actorEmail: actor.email, action: 'CREATE', entity: 'EXCEPCION_JORNADA', entityId: `${employeeId}:${fecha}`, after: { fecha, motivo: texto }, summary: `Abrió una excepción de jornada para ${e.fullName} el ${fecha}: ${texto}` });
  }

  /** RRHH asigna (o cambia) el PIN de la tablet de un trabajador. Nunca se guarda ni se registra el PIN en claro. */
  async asignarPin(actor: EmployeeRow, employeeId: number, pin: unknown): Promise<void> {
    this.exigeGestion(actor);
    const e = (await this.rrhh.listVisible(actor)).find((x) => x.id === employeeId);
    if (!e) throw new FichajeError('Ese empleado no existe.');
    if (!esPinValido(pin)) throw new FichajeError('El PIN tiene que tener entre 4 y 6 cifras.');
    await this.jornada.guardarPin(employeeId, await this.hasher.hash(pin));
    await this.actividad.record({ actorEmail: actor.email, action: 'UPDATE', entity: 'EMPLEADO', entityId: String(employeeId), summary: `Asignó un PIN de fichaje a ${e.fullName}` });
  }
}
