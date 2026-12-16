import { Prisma } from '@prisma/client';
import type { DiaHabitual, OrigenTurno } from '../domain/horario-habitual';
import type { ExcepcionApertura, FilaHorarioSemanal } from '../domain/horario-tienda';
import type { LimitesConvenio, Turno } from '../domain/limites-jornada';

/**
 * AUTO-46 · Puerto: lo que el control de jornada necesita leer de BD (configuración del trabajador, turno del día,
 * excepciones, apertura de su tienda) y el bloqueo por empleado para fichar sin carreras.
 */
export const JORNADA_REPOSITORY = Symbol('JORNADA_REPOSITORY');

export interface ConfigJornada {
  employeeId: number;
  weeklyMinutes: number | null;
  centerId: number | null;
  /** Control propio del trabajador (`null` = hereda del centro). */
  controlEmpleado: boolean | null;
  controlCentro: boolean;
  convenio: LimitesConvenio | null;
}

export interface EntradaApertura {
  semanal: FilaHorarioSemanal[];
  excepcion: ExcepcionApertura | null;
  festivo: string | null;
}

export interface TurnoRow extends Turno {
  employeeId: number;
  /** Fecha local YYYY-MM-DD. */
  fecha: string;
  /** AUTO-49 · De dónde sale: del cuadrante o del horario habitual (persona o departamento). */
  origen?: OrigenTurno;
}

/** AUTO-49 · Dueño de un horario habitual: una persona o un departamento. */
export type DuenoHorario = { employeeId: number } | { departmentId: number };

export interface JornadaRepository {
  config(employeeId: number): Promise<ConfigJornada | null>;
  /**
   * Turnos EFECTIVOS de un trabajador entre dos fechas locales (ambas incluidas): los del cuadrante y, en los días sin
   * turno, su horario habitual (AUTO-49), salvo festivos y ausencias aprobadas.
   */
  turnos(employeeId: number, desde: string, hasta: string): Promise<TurnoRow[]>;
  /** AUTO-49 · Horario habitual de una persona o departamento (vacío si no tiene). */
  horarioHabitual(dueno: DuenoHorario): Promise<DiaHabitual[]>;
  /** AUTO-49 · Sustituye la semana entera del horario habitual (lista vacía = quitarlo). */
  guardarHorarioHabitual(dueno: DuenoHorario, dias: DiaHabitual[]): Promise<void>;
  /** AUTO-49 · ¿Tiene horario habitual (propio o de su departamento)? */
  tieneHorarioHabitual(employeeId: number): Promise<boolean>;
  excepcion(employeeId: number, fecha: string): Promise<{ motivo: string } | null>;
  apertura(centerId: number, fecha: string): Promise<EntradaApertura>;
  /** Bloquea la fila del empleado hasta el fin de la transacción (dos toques a la vez no se pisan). */
  bloquear(employeeId: number, tx: Prisma.TransactionClient): Promise<void>;

  // PIN de la tablet (hash; nunca en claro) y su bloqueo por intentos.
  datosPin(employeeId: number): Promise<DatosPin | null>;
  guardarPin(employeeId: number, pinHash: string | null): Promise<void>;
  registrarIntentosPin(employeeId: number, intentos: number, bloqueadoHasta: Date | null): Promise<void>;
}

export interface DatosPin {
  pinHash: string | null;
  intentos: number;
  bloqueadoHasta: Date | null;
}

/** ¿Tiene activado el control de jornada? El del trabajador manda; si no lo tiene, el de su centro. */
export function controlActivo(c: ConfigJornada | null): boolean {
  if (!c) return false;
  return c.controlEmpleado ?? c.controlCentro;
}
