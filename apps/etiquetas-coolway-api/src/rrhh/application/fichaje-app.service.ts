import { Inject, Injectable } from '@nestjs/common';
import { PASSWORD_HASHER, PasswordHasher } from '../../auth/application/ports';
import { fichajesEfectivos, minutosTrabajados, type Marcaje } from '../domain/fichaje';
import { textoApertura } from '../domain/horario-tienda';
import { proximoLimite, resolverLimites } from '../domain/limites-jornada';
import { esPinValido } from '../domain/pin';
import { claveDiaEn, lunesDe, rangoDiaEn, sumarDias, ZONA_POR_DEFECTO } from '../domain/zona-horaria';
import { FichajeError, FichajeService, Jornada } from './fichaje.service';
import { construirContexto } from './jornada-contexto';
import { controlActivo, JORNADA_REPOSITORY, JornadaRepository, TurnoRow } from './jornada.port';
import { EmployeeRow, TIME_ENTRY_REPOSITORY, TimeEntryRepository } from './ports';

/** Pantalla de hoy de la app, en tipos de dominio (el controller la pasa a DTO). */
export interface HoyApp {
  empleado: EmployeeRow;
  jornada: Jornada;
  turno: TurnoRow | null;
  aperturaHoy: string;
  minutosHoy: number;
  minutosSemana: number;
  minutosSemanaCorresponden: number;
  maxMinutosDia: number;
  control: boolean;
  excepcion: string | null;
  aviso: { at: Date; motivo: string } | null;
  tienePin: boolean;
}

export interface SemanaApp {
  lunes: string;
  zona: string;
  dias: { fecha: string; turno: TurnoRow | null; minutosTrabajados: number }[];
  minutosSemanaCorresponden: number;
}

/**
 * AUTO-46 · La app pequeña de fichaje: lo justo para la pantalla única (estado, turno, horas, aviso), fichar, ver la
 * semana y poner el PIN de la tablet. La regla de qué se puede fichar vive en `FichajeService` + `evaluarMarcaje`.
 */
@Injectable()
export class FichajeAppService {
  constructor(
    private readonly fichaje: FichajeService,
    @Inject(JORNADA_REPOSITORY) private readonly jornada: JornadaRepository,
    @Inject(TIME_ENTRY_REPOSITORY) private readonly fichajes: TimeEntryRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
  ) {}

  async hoy(empleado: EmployeeRow): Promise<HoyApp> {
    const ahora = new Date();
    const [jornada, cfg, pin] = await Promise.all([this.fichaje.jornadaHoy(empleado.id), this.jornada.config(empleado.id), this.jornada.datosPin(empleado.id)]);
    const base = { empleado, jornada, tienePin: Boolean(pin?.pinHash) };
    if (!cfg) {
      const l = resolverLimites(null, empleado.weeklyMinutes);
      return { ...base, turno: null, aperturaHoy: 'sin horario', minutosHoy: jornada.minutosTrabajados, minutosSemana: 0, minutosSemanaCorresponden: l.minSemana, maxMinutosDia: l.maxMinDia, control: false, excepcion: null, aviso: null };
    }
    const ctx = await construirContexto({ fichajes: this.fichajes, jornada: this.jornada }, cfg, jornada.zona, ahora);
    const control = controlActivo(cfg);
    const turnos = await this.jornada.turnos(empleado.id, ctx.fecha, ctx.fecha);
    return {
      ...base,
      turno: turnos[0] ?? null,
      aperturaHoy: textoApertura(ctx.apertura),
      minutosHoy: ctx.minutosHoy,
      minutosSemana: ctx.minutosSemana,
      minutosSemanaCorresponden: ctx.limites.minSemana,
      maxMinutosDia: ctx.limites.maxMinDia,
      control,
      excepcion: ctx.excepcion?.motivo ?? null,
      aviso: control && jornada.estado === 'TRABAJANDO' ? proximoLimite(ctx, ahora) : null,
    };
  }

  async marcar(empleado: EmployeeRow, marcaje: Marcaje, source: 'WEB' | 'MOBILE' | 'TABLET', geo?: { latitude?: number; longitude?: number; accuracy?: number }): Promise<HoyApp> {
    await this.fichaje.fichar(empleado.id, marcaje, source, geo);
    return this.hoy(empleado);
  }

  /** Semana (lunes a domingo) del trabajador: turnos del cuadrante y minutos trabajados de cada día. */
  async semana(empleado: EmployeeRow, lunesQuery?: string): Promise<SemanaApp> {
    const zona = await this.fichaje.zonaDe(empleado.id);
    const lunes = lunesDe(lunesQuery ?? claveDiaEn(new Date(), zona));
    const domingo = sumarDias(lunes, 6);
    const [turnos, cfg, filas] = await Promise.all([
      this.jornada.turnos(empleado.id, lunes, domingo),
      this.jornada.config(empleado.id),
      this.fichajes.listBetween(empleado.id, rangoDiaEn(sumarDias(lunes, -1), zona).desde, rangoDiaEn(sumarDias(domingo, 1), zona).hasta),
    ]);
    const ahora = new Date();
    const dias = Array.from({ length: 7 }, (_, i) => {
      const fecha = sumarDias(lunes, i);
      const delDia = filas.filter((r) => claveDiaEn(r.at, r.timeZone ?? ZONA_POR_DEFECTO) === fecha);
      const ef = fichajesEfectivos(delDia.map((e) => ({ id: e.id, kind: e.kind, at: e.at, correctsId: e.correctsId })));
      const hasta = ef.length ? (ef[ef.length - 1].kind === 'OUT' ? ef[ef.length - 1].at : ahora) : ahora;
      return { fecha, turno: turnos.find((t) => t.fecha === fecha) ?? null, minutosTrabajados: ef.length ? minutosTrabajados(ef, hasta) : 0 };
    });
    return { lunes, zona, dias, minutosSemanaCorresponden: resolverLimites(cfg?.convenio ?? null, empleado.weeklyMinutes).minSemana };
  }

  /** El propio trabajador pone (o cambia) su PIN de la tablet. Se guarda solo el hash. */
  async ponerPin(employeeId: number, pin: unknown): Promise<void> {
    if (!esPinValido(pin)) throw new FichajeError('El PIN tiene que tener entre 4 y 6 cifras.');
    await this.jornada.guardarPin(employeeId, await this.hasher.hash(pin));
  }
}
