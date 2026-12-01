import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PASSWORD_HASHER, PasswordHasher } from '../../auth/application/ports';
import { esMarcaje, marcajesPosibles, type EstadoJornada, type Marcaje } from '../domain/fichaje';
import { pinBloqueado, PIN_BLOQUEO_MIN, trasIntento } from '../domain/pin';
import { gestionaPlantilla } from '../domain/rrhh-org';
import { horaLocalTexto } from '../domain/zona-horaria';
import { FichajeError, FichajeService } from './fichaje.service';
import { JORNADA_REPOSITORY, JornadaRepository } from './jornada.port';
import { EmployeeRow } from './ports';
import { RRHH_ACTIVITY_RECORDER, RrhhActivityRecorder } from './rrhh-activity.port';
import { EmpleadoTablet, TABLET_REPOSITORY, TabletRepository, TabletRow } from './tablet.port';
import { ZONA_RESOLVER, ZonaResolver } from './zona.port';

/** Error de la tablet que NO es un bloqueo de jornada (tablet inválida, número de otra tienda, PIN…). → 400/401. */
export class TabletError extends FichajeError {
  constructor(
    message: string,
    readonly tipo: 'TABLET_NO_VALIDA' | 'OTRA_TIENDA' | 'PIN' | 'PIN_BLOQUEADO' | 'SIN_PIN' | 'ELIGE_EMPRESA',
  ) {
    super(message);
  }
}

/** Hash del secreto de la tablet: SHA-256 (el secreto es aleatorio de 32 bytes, no hace falta bcrypt y así se busca por él). */
export const hashSecretoTablet = (secreto: string): string => createHash('sha256').update(secreto).digest('hex');

/**
 * AUTO-46 · Tablet de fichaje de una tienda. El encargado (o RRHH) la activa con un enlace que lleva un secreto que
 * solo se enseña una vez; en BD solo queda su hash. En la tablet nadie inicia sesión: cada trabajador de ESA tienda
 * ficha con su número de empleado y su PIN.
 */
@Injectable()
export class TabletService {
  constructor(
    @Inject(TABLET_REPOSITORY) private readonly tablets: TabletRepository,
    @Inject(JORNADA_REPOSITORY) private readonly jornada: JornadaRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(RRHH_ACTIVITY_RECORDER) private readonly actividad: RrhhActivityRecorder,
    private readonly fichaje: FichajeService,
    @Inject(ZONA_RESOLVER) private readonly zonas: ZonaResolver,
  ) {}

  /** RRHH/Admin gestionan todas; un encargado (MANAGER), solo las de su propia tienda. */
  puedeGestionar(actor: EmployeeRow, centerId: number): boolean {
    return gestionaPlantilla(actor.rrhhRole) || (actor.rrhhRole === 'MANAGER' && actor.centerId === centerId);
  }

  async crear(actor: EmployeeRow, centerId: number, nombre: string): Promise<{ tablet: TabletRow; secreto: string }> {
    if (!this.puedeGestionar(actor, centerId)) throw new FichajeError('Solo RRHH o el encargado de esa tienda pueden activar tablets.');
    const limpio = (nombre ?? '').trim() || 'Tablet';
    const secreto = randomBytes(32).toString('base64url');
    const tablet = await this.tablets.crear({ centerId, nombre: limpio.slice(0, 80), tokenHash: hashSecretoTablet(secreto), actorEmail: actor.email });
    await this.actividad.record({ actorEmail: actor.email, action: 'CREATE', entity: 'TABLET', entityId: String(tablet.id), after: tablet, summary: `Activó la tablet «${tablet.nombre}» de ${tablet.centro}` });
    return { tablet, secreto };
  }

  async listar(actor: EmployeeRow): Promise<TabletRow[]> {
    if (gestionaPlantilla(actor.rrhhRole)) return this.tablets.listar();
    if (actor.rrhhRole === 'MANAGER' && actor.centerId != null) return this.tablets.listar([actor.centerId]);
    return [];
  }

  async desactivar(actor: EmployeeRow, id: number): Promise<TabletRow> {
    const t = await this.tablets.porId(id);
    if (!t) throw new FichajeError('Esa tablet no existe.');
    if (!this.puedeGestionar(actor, t.centerId)) throw new FichajeError('Solo RRHH o el encargado de esa tienda pueden desactivarla.');
    const hecha = await this.tablets.desactivar(id);
    await this.actividad.record({ actorEmail: actor.email, action: 'UPDATE', entity: 'TABLET', entityId: String(id), before: t, after: hecha, summary: `Desactivó la tablet «${t.nombre}» de ${t.centro}` });
    return hecha;
  }

  /** Tablet activa a partir de su secreto, o error 401. */
  async tabletDe(secreto: string | undefined): Promise<TabletRow> {
    if (!secreto) throw new TabletError('Esta tablet no está activada.', 'TABLET_NO_VALIDA');
    const t = await this.tablets.porHash(hashSecretoTablet(secreto));
    if (!t || !t.activa) throw new TabletError('Esta tablet no está activada o la han desactivado.', 'TABLET_NO_VALIDA');
    return t;
  }

  async estado(secreto: string | undefined): Promise<{ tablet: TabletRow; zona: string }> {
    const tablet = await this.tabletDe(secreto);
    return { tablet, zona: await this.zonaDeCentro(tablet) };
  }

  /** Comprueba número + PIN en la tablet: trabajador activo de ESA tienda, PIN correcto y no bloqueado. */
  async identificar(secreto: string | undefined, codigo: string, pin: string, companyId?: number): Promise<{ tablet: TabletRow; empleado: EmpleadoTablet; estado: EstadoJornada; posibles: Marcaje[] }> {
    const tablet = await this.tabletDe(secreto);
    const cod = String(codigo ?? '').trim();
    const todos = await this.tablets.empleadosPorCodigo(cod);
    let deAqui = todos.filter((e) => e.centerId === tablet.centerId);
    if (companyId != null) deAqui = deAqui.filter((e) => e.companyId === companyId);
    if (deAqui.length === 0) throw new TabletError('Ese número no es de esta tienda.', 'OTRA_TIENDA');
    if (deAqui.length > 1) throw new TabletError('Hay dos trabajadores con ese número en esta tienda: elige tu empresa.', 'ELIGE_EMPRESA');
    const empleado = deAqui[0];

    const ahora = new Date();
    const datos = await this.jornada.datosPin(empleado.id);
    if (datos && pinBloqueado(datos.bloqueadoHasta, ahora)) {
      throw new TabletError(`Este número está bloqueado ${PIN_BLOQUEO_MIN} minutos por PIN erróneos; espera o habla con tu encargado.`, 'PIN_BLOQUEADO');
    }
    if (!datos?.pinHash) throw new TabletError('No tienes PIN: ponlo desde la app del móvil o pídeselo a RRHH.', 'SIN_PIN');
    const ok = await this.hasher.compare(String(pin ?? ''), datos.pinHash);
    const siguiente = trasIntento(datos.intentos, ok, ahora);
    if (!ok || datos.intentos !== 0) await this.jornada.registrarIntentosPin(empleado.id, siguiente.intentos, siguiente.bloqueadoHasta);
    if (!ok) {
      if (siguiente.bloqueadoHasta) throw new TabletError(`PIN incorrecto. Este número queda bloqueado ${PIN_BLOQUEO_MIN} minutos; espera o habla con tu encargado.`, 'PIN_BLOQUEADO');
      throw new TabletError('PIN incorrecto.', 'PIN');
    }
    const jornada = await this.fichaje.jornadaHoy(empleado.id);
    return { tablet, empleado, estado: jornada.estado, posibles: marcajesPosibles(jornada.estado) };
  }

  /** Ficha en la tablet: identifica (número + PIN) y aplica la misma regla que el móvil. `source = TABLET`. */
  async fichar(secreto: string | undefined, codigo: string, pin: string, marcaje: string, companyId?: number): Promise<{ nombre: string; marcaje: Marcaje; hora: string; estado: EstadoJornada }> {
    if (!esMarcaje(marcaje)) throw new FichajeError(`Marcaje no válido: "${marcaje}".`);
    const { tablet, empleado } = await this.identificar(secreto, codigo, pin, companyId);
    const jornada = await this.fichaje.fichar(empleado.id, marcaje, 'TABLET');
    const ahora = new Date();
    await this.tablets.marcarUso(tablet.id, ahora);
    return { nombre: empleado.fullName, marcaje, hora: horaLocalTexto(ahora, jornada.zona), estado: jornada.estado };
  }

  private zonaDeCentro(tablet: TabletRow): Promise<string> {
    return this.zonas.zonaDeCentro(tablet.centerId, new Date());
  }
}
