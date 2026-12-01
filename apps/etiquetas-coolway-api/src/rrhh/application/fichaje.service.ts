import { Inject, Injectable, Optional } from '@nestjs/common';
import { MARCAJE_LABELS, type Marcaje } from '@yorga/contracts';
import { TIME_ENTRY_REPOSITORY, TimeEntryRepository, TimeEntryRow } from './ports';
import { RrhhError } from './rrhh.service';
import { RRHH_ACTIVITY_RECORDER, RrhhActivityRecorder } from './rrhh-activity.port';
import { PrismaService } from '../../infrastructure/db/prisma.service';
import {
  esMarcaje,
  estaAnulado,
  estadoActual,
  fichajesEfectivos,
  instanteCierrePorMinutos,
  jornadaSinCerrar,
  marcajesPosibles,
  minutosTrabajados,
  siguienteEstado,
  VOID,
  type EstadoJornada,
  type Fichaje,
  type FichajeCrudo,
} from '../domain/fichaje';
import { jornadaDiariaMin, minutosExtra } from '../domain/horario';
import { claveDiaEn, desfaseMin, esYmd, horaTexto, instanteDe, rangoDiaEn, sumarDias, ZONA_POR_DEFECTO } from '../domain/zona-horaria';
import { ZONA_FIJA, ZONA_RESOLVER, ZonaResolver } from './zona.port';
import { controlActivo, JORNADA_REPOSITORY, JornadaRepository } from './jornada.port';
import { construirContexto } from './jornada-contexto';
import { evaluarMarcaje, resolverLimites, type CodigoRechazo } from '../domain/limites-jornada';

/** Error de fichaje (transición imposible). Extiende RrhhError → el controller lo traduce a 400. */
export class FichajeError extends RrhhError {}

/**
 * AUTO-46 · Fichaje NO permitido por el control de jornada (sin turno, fuera de horario, horas cumplidas…). El
 * controller lo traduce a 409 con `{ codigo, motivo, desde }` para que la app lo enseñe tal cual. No se registra nada.
 */
export class FichajeBloqueadoError extends FichajeError {
  constructor(
    readonly codigo: CodigoRechazo,
    motivo: string,
    readonly desde?: Date,
  ) {
    super(motivo);
  }
}

/** Días hacia atrás que el propio empleado puede autocorregir sus marcajes (más antiguo → lo corrige RRHH). */
export const DIAS_AUTOEDICION = 14;

const ESTADO_HUMANO: Record<EstadoJornada, string> = {
  FUERA: 'fuera de jornada',
  TRABAJANDO: 'trabajando',
  EN_PAUSA: 'en pausa',
};

/** "Mi jornada de hoy": estado + marcajes posibles + fichajes del día + minutos trabajados. */
export interface Jornada {
  /** Fecha local (YYYY-MM-DD) en la zona del trabajador. */
  fecha: string;
  /** Zona IANA del trabajador con la que se ha calculado «hoy». */
  zona: string;
  estado: EstadoJornada;
  posibles: Marcaje[];
  minutosTrabajados: number;
  fichajes: TimeEntryRow[];
}

/** Empleado (id + nombre) para acotar el cuadro de mando a la rama visible. */
export interface EmpleadoBasico {
  id: number;
  fullName: string;
}

export interface Panel {
  ahora: { employeeId: number; fullName: string; estado: EstadoJornada; minutosTrabajados: number }[];
  incidencias: { employeeId: number; fullName: string; fecha: string; tipo?: 'SIN_CERRAR' | 'PASADO_TURNO'; detalle?: string }[];
}

export interface DiaJornada {
  fecha: string;
  minutosTrabajados: number;
  minutosExtra: number;
  /** La jornada de ese día quedó sin cerrar (entró y no salió). */
  abierta: boolean;
  fichajes: TimeEntryRow[];
}

/** Detalle de un día para la revisión de RRHH: cada marcaje con si está anulado, + minutos efectivos. */
export interface DiaDetalle {
  fecha: string;
  zona: string;
  minutosTrabajados: number;
  entradas: { row: TimeEntryRow; anulado: boolean }[];
}

/** Parámetros de una corrección: añadir un marcaje que faltó, o anular uno erróneo. */
export interface Correccion {
  action: 'ADD' | 'VOID';
  kind?: string;
  at?: Date;
  targetId?: number;
  note?: string;
}

const toCrudo = (e: TimeEntryRow): FichajeCrudo => ({ id: e.id, kind: e.kind, at: e.at, correctsId: e.correctsId });

/** Último instante de una lista de fichajes efectivos (para computar un día ya cerrado), o `porDefecto`. */
function ultimoInstante(efectivos: Fichaje[], porDefecto: Date): Date {
  return efectivos.reduce((max, f) => (f.at > max ? f.at : max), porDefecto);
}

/** Zona con la que se registró un fichaje (los anteriores a AUTO-46 no la guardan: Europe/Madrid). */
export const zonaDeFila = (r: { timeZone?: string | null }): string => r.timeZone ?? ZONA_POR_DEFECTO;

/** Fecha local (YYYY-MM-DD) de un fichaje, en la zona con la que se registró. */
export const fechaDeFila = (r: { at: Date; timeZone?: string | null }): string => claveDiaEn(r.at, zonaDeFila(r));

/** Fecha local de un `Date` o texto YYYY-MM-DD en `tz` (los `Date` sueltos se interpretan en esa zona). */
function aYmd(d: Date | string, tz: string): string {
  if (typeof d === 'string') {
    if (!esYmd(d)) throw new FichajeError('Fecha inválida (usa YYYY-MM-DD).');
    return d;
  }
  return claveDiaEn(d, tz);
}

/** Agrupa filas por fecha local de registro, conservando el orden por hora. */
function agruparFilasPorDia(rows: TimeEntryRow[]): Map<string, TimeEntryRow[]> {
  const porDia = new Map<string, TimeEntryRow[]>();
  for (const r of [...rows].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const k = fechaDeFila(r);
    const arr = porDia.get(k) ?? [];
    arr.push(r);
    porDia.set(k, arr);
  }
  return porDia;
}

/**
 * REQ-008 Fase 2 (Slice 1) · Fichaje de jornada. La hora la pone el SERVIDOR. Antes de registrar, valida contra
 * el estado actual (reconstruido de los fichajes del día): no se puede entrar dos veces ni salir sin haber
 * entrado — así el registro no miente. Solo-añadir: nada se edita ni se borra.
 */
@Injectable()
export class FichajeService {
  constructor(
    @Inject(TIME_ENTRY_REPOSITORY) private readonly repo: TimeEntryRepository,
    @Inject(RRHH_ACTIVITY_RECORDER) private readonly actividad: RrhhActivityRecorder,
    private readonly prisma: PrismaService,
    @Optional() @Inject(ZONA_RESOLVER) private readonly zonas: ZonaResolver = ZONA_FIJA,
    /** AUTO-46 · Sin repositorio de jornada (tests antiguos) no hay control: se ficha como antes. */
    @Optional() @Inject(JORNADA_REPOSITORY) private readonly jornada?: JornadaRepository,
  ) {
    this.zonas = zonas ?? ZONA_FIJA;
  }

  /** ¿Aplica el control de jornada a este trabajador? (del trabajador o, si no lo tiene, de su centro). */
  async conControl(employeeId: number): Promise<boolean> {
    return this.jornada ? controlActivo(await this.jornada.config(employeeId)) : false;
  }

  /** Zona IANA del trabajador ahora (la de su tienda vigente; sin tienda, Europe/Madrid). */
  zonaDe(employeeId: number, en: Date = new Date()): Promise<string> {
    return this.zonas.zonaDe(employeeId, en);
  }

  /** Rango [00:00, 24:00) de HOY del trabajador, en su zona. */
  private async hoyDe(employeeId: number, ahora: Date): Promise<{ zona: string; fecha: string; desde: Date; hasta: Date }> {
    const zona = await this.zonas.zonaDe(employeeId, ahora);
    const fecha = claveDiaEn(ahora, zona);
    return { zona, fecha, ...rangoDiaEn(fecha, zona) };
  }

  async fichar(employeeId: number, kind: Marcaje, source: 'WEB' | 'MOBILE' | 'TABLET' = 'WEB', geo?: { latitude?: number; longitude?: number; accuracy?: number }): Promise<Jornada> {
    const { zona, desde, hasta } = await this.hoyDe(employeeId, new Date());
    const cfg = this.jornada ? await this.jornada.config(employeeId) : null;
    const control = controlActivo(cfg);

    // Todo en una transacción con la fila del empleado bloqueada: dos toques seguidos (o móvil y tablet a la vez)
    // no pueden leer el mismo estado y registrar dos entradas.
    await this.prisma.$transaction(async (tx) => {
      if (this.jornada) await this.jornada.bloquear(employeeId, tx);
      const ahora = new Date(); // la hora la pone el servidor, ya con el bloqueo
      const hoy = await this.repo.listBetween(employeeId, desde, hasta, tx);
      const estado = estadoActual(fichajesEfectivos(hoy.map(toCrudo)));
      if (!siguienteEstado(estado, kind)) {
        throw new FichajeError(`No puedes «${MARCAJE_LABELS[kind]}» ahora mismo: estás ${ESTADO_HUMANO[estado]}.`);
      }
      if (control && cfg && this.jornada) {
        const ctx = await construirContexto({ fichajes: this.repo, jornada: this.jornada }, cfg, zona, ahora, tx);
        const ev = evaluarMarcaje(ctx, kind, ahora);
        if (!ev.permitido) throw new FichajeBloqueadoError(ev.codigo, ev.motivo, ev.desde);
      }
      // Se congela con su zona y su desfase con UTC.
      await this.repo.add(
        { employeeId, kind, source, at: ahora, timeZone: zona, utcOffsetMin: desfaseMin(ahora, zona), latitude: geo?.latitude, longitude: geo?.longitude, accuracy: geo?.accuracy },
        tx,
      );
    });
    return this.jornadaHoy(employeeId);
  }

  /**
   * Cierra la jornada de hoy registrando un OUT en el instante que hace que el día sume **la jornada teórica**
   * (p.ej. 8 h), en vez del tiempo real. Es la red de seguridad para el fichaje olvidado (se dejó abierto de un
   * día para otro): así no queda un día de 20 h. Sólo aplica con la jornada abierta (TRABAJANDO).
   */
  async cerrarConJornada(employeeId: number, weeklyMinutes: number | null): Promise<Jornada> {
    const { zona, desde, hasta } = await this.hoyDe(employeeId, new Date());
    const hoy = await this.repo.listBetween(employeeId, desde, hasta);
    const efectivos = fichajesEfectivos(hoy.map(toCrudo));
    if (estadoActual(efectivos) !== 'TRABAJANDO') {
      throw new FichajeError('Sólo se puede cerrar con la jornada teórica mientras estás trabajando.');
    }
    const at = instanteCierrePorMinutos(efectivos, jornadaDiariaMin(weeklyMinutes));
    if (!at) throw new FichajeError('No hay una jornada abierta que cerrar.');
    await this.repo.add({ employeeId, kind: 'OUT', source: 'WEB', at, note: 'Cierre con jornada teórica', timeZone: zona, utcOffsetMin: desfaseMin(at, zona) });
    return this.jornadaHoy(employeeId);
  }

  async jornadaHoy(employeeId: number): Promise<Jornada> {
    const ahora = new Date();
    const { zona, fecha, desde, hasta } = await this.hoyDe(employeeId, ahora);
    const fichajes = await this.repo.listBetween(employeeId, desde, hasta);
    const efectivos = fichajesEfectivos(fichajes.map(toCrudo));
    const estado = estadoActual(efectivos);
    return {
      fecha,
      zona,
      estado,
      posibles: marcajesPosibles(estado),
      minutosTrabajados: minutosTrabajados(efectivos, ahora),
      fichajes,
    };
  }

  /**
   * Cuadro de mando acotado a `empleados` (la rama que ve quien pregunta): quién está fichado **ahora** (estado
   * ≠ FUERA hoy) y qué **jornadas de días anteriores quedaron sin cerrar** (últimos 7 días). Una sola consulta.
   */
  async panel(empleados: EmpleadoBasico[], diasConAusencia: Set<string> = new Set()): Promise<Panel> {
    const ahora = new Date();
    const ids = empleados.map((e) => e.id);
    const zonas = await this.zonas.zonasDe(ids, ahora);
    // Ventana común holgada (8 días + margen de zona); cada empleado se recorta luego a SU «hoy» en su zona.
    const desde = new Date(ahora.getTime() - 9 * 24 * 3600 * 1000);
    const hasta = new Date(ahora.getTime() + 24 * 3600 * 1000);
    const rows = await this.repo.listBetweenMany(ids, desde, hasta);
    const porEmp = new Map<number, TimeEntryRow[]>();
    for (const r of rows) {
      const arr = porEmp.get(r.employeeId) ?? [];
      arr.push(r);
      porEmp.set(r.employeeId, arr);
    }

    const panel: Panel = { ahora: [], incidencias: [] };
    for (const e of empleados) {
      const zona = zonas.get(e.id) ?? ZONA_POR_DEFECTO;
      const hoyYmd = claveDiaEn(ahora, zona);
      const limite7 = sumarDias(hoyYmd, -7);
      const porDia = agruparFilasPorDia(porEmp.get(e.id) ?? []);
      const hoy = fichajesEfectivos((porDia.get(hoyYmd) ?? []).map(toCrudo));
      const estado = estadoActual(hoy);
      if (estado !== 'FUERA') {
        panel.ahora.push({ employeeId: e.id, fullName: e.fullName, estado, minutosTrabajados: minutosTrabajados(hoy, ahora) });
        // AUTO-46 · Con control de jornada: sigue fichado pasado el fin de su turno + margen → incidencia (la jornada
        // NO se cierra sola; el registro tiene que decir la hora real a la que se va).
        const pasado = await this.pasadoDeTurno(e.id, zona, hoyYmd, ahora);
        if (pasado) panel.incidencias.push({ employeeId: e.id, fullName: e.fullName, fecha: hoyYmd, tipo: 'PASADO_TURNO', detalle: pasado });
      }
      // Días anteriores (últimos 7): los que no cerraron. Un día cubierto por una ausencia APROBADA no es
      // incidencia (coordinación con el fichaje).
      for (const [fecha, filas] of [...porDia].sort(([a], [b]) => a.localeCompare(b))) {
        if (fecha >= hoyYmd || fecha < limite7) continue;
        if (jornadaSinCerrar(fichajesEfectivos(filas.map(toCrudo))) && !diasConAusencia.has(`${e.id}:${fecha}`)) {
          panel.incidencias.push({ employeeId: e.id, fullName: e.fullName, fecha, tipo: 'SIN_CERRAR' });
        }
      }
    }
    return panel;
  }

  /** Si sigue trabajando pasado su turno de hoy (+ margen) y tiene el control activado, el texto de la incidencia. */
  private async pasadoDeTurno(employeeId: number, zona: string, hoy: string, ahora: Date): Promise<string | null> {
    if (!this.jornada) return null;
    const cfg = await this.jornada.config(employeeId);
    if (!controlActivo(cfg)) return null;
    const [turno] = await this.jornada.turnos(employeeId, hoy, hoy);
    if (!turno) return null;
    const margen = resolverLimites(cfg!.convenio, cfg!.weeklyMinutes).margenMin;
    const limite = instanteDe(hoy, turno.fin + margen, zona);
    return limite && ahora > limite ? `sigue trabajando pasado su turno (acababa a las ${horaTexto(turno.fin)})` : null;
  }

  /**
   * Histórico personal en `[desde, hasta)`, agrupado por día (minutos trabajados + horas extra + marcajes),
   * más reciente primero. `weeklyMinutes` es la jornada teórica semanal del empleado (para las extras).
   */
  async historico(employeeId: number, desde: Date | string, hasta: Date | string, weeklyMinutes: number | null = null): Promise<DiaJornada[]> {
    const zona = await this.zonas.zonaDe(employeeId, new Date());
    const desdeYmd = aYmd(desde, zona);
    const hastaYmd = aYmd(hasta, zona);
    // Margen de un día a cada lado (las filas se agrupan por la zona con la que se ficharon) y luego se recorta.
    const rows = await this.repo.listBetween(employeeId, rangoDiaEn(sumarDias(desdeYmd, -1), zona).desde, rangoDiaEn(hastaYmd, zona).hasta);
    const porFila = new Map([...agruparFilasPorDia(rows)].filter(([k]) => k >= desdeYmd && k < hastaYmd));
    const dias: DiaJornada[] = [];
    for (const [fecha, filas] of porFila) {
      const efectivos = fichajesEfectivos(filas.map(toCrudo));
      // El día ya cerrado: se computa hasta su último marcaje EFECTIVO (no hasta "ahora").
      const ultimo = ultimoInstante(efectivos, filas[0].at);
      const trabajados = minutosTrabajados(efectivos, ultimo);
      dias.push({ fecha, minutosTrabajados: trabajados, minutosExtra: minutosExtra(trabajados, weeklyMinutes), abierta: jornadaSinCerrar(efectivos), fichajes: filas });
    }
    return dias.sort((a, b) => b.fecha.localeCompare(a.fecha));
  }

  /** Detalle de un día para revisión/corrección: cada marcaje (con si está anulado) + minutos efectivos. */
  async diaDetalle(employeeId: number, fecha: Date | string): Promise<DiaDetalle> {
    const zona = await this.zonas.zonaDe(employeeId, new Date());
    const ymd = aYmd(fecha, zona);
    const { desde, hasta } = rangoDiaEn(ymd, zona);
    const margen = 24 * 3600 * 1000;
    const rows = (await this.repo.listBetween(employeeId, new Date(desde.getTime() - margen), new Date(hasta.getTime() + margen))).filter((r) => fechaDeFila(r) === ymd);
    const crudos = rows.map(toCrudo);
    const efectivos = fichajesEfectivos(crudos);
    return {
      fecha: ymd,
      zona,
      minutosTrabajados: minutosTrabajados(efectivos, ultimoInstante(efectivos, desde)),
      entradas: rows.map((row) => ({ row, anulado: estaAnulado(row.id, crudos) })),
    };
  }

  /**
   * Auto-corrección del PROPIO empleado (estilo Factorial): puede añadir/anular sus marcajes de los últimos
   * `maxDias` días (por defecto 14). Todo queda auditado igual que una corrección de RRHH (el actor es él
   * mismo). El pasado más antiguo queda fuera: eso lo corrige RRHH. La fecha afectada se valida contra el rango.
   */
  async corregirPropio(employeeId: number, c: Correccion, actor: { email: string }, maxDias = DIAS_AUTOEDICION): Promise<DiaDetalle> {
    const zona = await this.zonas.zonaDe(employeeId, new Date());
    const hoyYmd = claveDiaEn(new Date(), zona);
    const limiteYmd = sumarDias(hoyYmd, -maxDias);

    // ¿Qué día toca esta corrección? ADD → el marcaje que se añade; VOID → el que se anula.
    let fechaAfectada: Date | undefined;
    if (c.action === 'ADD') {
      fechaAfectada = c.at;
    } else if (c.action === 'VOID' && c.targetId) {
      const target = await this.repo.findById(c.targetId);
      if (!target || target.employeeId !== employeeId) throw new FichajeError('Ese fichaje no existe o no es tuyo.');
      fechaAfectada = target.at;
    }
    if (!fechaAfectada || Number.isNaN(fechaAfectada.getTime())) throw new FichajeError('Falta la fecha del marcaje.');
    const fechaAfectadaYmd = claveDiaEn(fechaAfectada, zona);
    if (fechaAfectadaYmd < limiteYmd || fechaAfectadaYmd > hoyYmd) {
      throw new FichajeError(`Solo puedes corregir tus fichajes de los últimos ${maxDias} días. Para días más antiguos, pídelo a RRHH.`);
    }
    // AUTO-46 · Con control de jornada, añadir una entrada (o vuelta de pausa) pasa los mismos límites que un fichaje
    // en vivo, juzgados en la hora corregida. Las correcciones de RRHH (`corregir`) no.
    if (c.action === 'ADD' && (c.kind === 'IN' || c.kind === 'BREAK_END') && c.at && this.jornada) {
      const cfg = await this.jornada.config(employeeId);
      if (cfg && controlActivo(cfg)) {
        const zonaEn = await this.zonas.zonaDe(employeeId, c.at);
        const ctx = await construirContexto({ fichajes: this.repo, jornada: this.jornada }, cfg, zonaEn, c.at);
        const ev = evaluarMarcaje(ctx, c.kind, c.at);
        if (!ev.permitido) throw new FichajeBloqueadoError(ev.codigo, `${ev.motivo} Si de verdad fue así, pídeselo a RRHH.`);
      }
    }
    return this.corregir(employeeId, c, actor);
  }

  /**
   * Corrección de fichajes **con traza** (solo RRHH). Append-only: no se edita ni se borra el original. **ADD**
   * inserta un marcaje que faltó; **VOID** inserta un asiento que ANULA uno erróneo (referenciándolo). Todo
   * queda en el log de RRHH, en la misma transacción. Devuelve el día afectado ya recomputado.
   */
  async corregir(employeeId: number, c: Correccion, actor: { email: string }): Promise<DiaDetalle> {
    if (c.action === 'ADD') {
      if (!c.kind || !esMarcaje(c.kind)) throw new FichajeError(`Marcaje no válido para la corrección: "${c.kind}".`);
      if (!c.at || Number.isNaN(c.at.getTime())) throw new FichajeError('Falta la hora del marcaje a añadir.');
      const at = c.at;
      const zona = await this.zonas.zonaDe(employeeId, at);
      await this.prisma.$transaction(async (tx) => {
        const creado = await this.repo.add(
          { employeeId, kind: c.kind!, source: 'CORRECTION', at, actorEmail: actor.email, note: c.note, timeZone: zona, utcOffsetMin: desfaseMin(at, zona) },
          tx,
        );
        await this.actividad.record(
          { actorEmail: actor.email, action: 'CREATE', entity: 'FICHAJE', entityId: String(creado.id), after: creado, summary: `Añadió el marcaje «${MARCAJE_LABELS[c.kind as Marcaje]}» del ${claveDiaEn(at, zona)}` },
          tx,
        );
      });
      return this.diaDetalle(employeeId, claveDiaEn(at, zona));
    }

    // VOID
    if (!c.targetId) throw new FichajeError('Falta el fichaje a anular.');
    const target = await this.repo.findById(c.targetId);
    if (!target || target.employeeId !== employeeId) throw new FichajeError('Ese fichaje no existe o no es de ese empleado.');
    if (target.kind === VOID) throw new FichajeError('No se puede anular un asiento de anulación.');
    await this.prisma.$transaction(async (tx) => {
      const anulacion = await this.repo.add(
        {
          employeeId,
          kind: VOID,
          source: 'CORRECTION',
          at: target.at,
          actorEmail: actor.email,
          note: c.note,
          correctsId: target.id,
          // La anulación hereda la zona del fichaje que anula: cae en el mismo día local.
          timeZone: target.timeZone ?? undefined,
          utcOffsetMin: target.utcOffsetMin ?? undefined,
        },
        tx,
      );
      await this.actividad.record(
        { actorEmail: actor.email, action: 'DELETE', entity: 'FICHAJE', entityId: String(target.id), before: target, after: anulacion, summary: `Anuló el marcaje «${MARCAJE_LABELS[target.kind as Marcaje] ?? target.kind}» del ${fechaDeFila(target)}` },
        tx,
      );
    });
    return this.diaDetalle(employeeId, fechaDeFila(target));
  }
}
