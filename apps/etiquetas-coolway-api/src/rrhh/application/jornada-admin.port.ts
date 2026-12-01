import type { FilaHorarioSemanal, Tramo } from '../domain/horario-tienda';
import type { LimitesConvenio, Turno } from '../domain/limites-jornada';
import type { TurnoRow } from './jornada.port';

/** AUTO-46 · Puerto de ESCRITURA (y lecturas del panel) del control de jornada. */
export const JORNADA_ADMIN_REPOSITORY = Symbol('JORNADA_ADMIN_REPOSITORY');

export interface HorarioTiendaRow {
  centerId: number;
  centro: string;
  zona: string;
  controlJornada: boolean;
  zonas: { timeZone: string; desde: string; actorEmail: string | null }[];
  semanal: FilaHorarioSemanal[];
  excepciones: { fecha: string; cerrado: boolean; tramos: Tramo[]; motivo: string | null }[];
}

export interface JornadaAdminRepository {
  horarioTienda(centerId: number, excepcionesDesde: string): Promise<HorarioTiendaRow | null>;
  guardarHorarioSemanal(centerId: number, filas: FilaHorarioSemanal[]): Promise<void>;
  /** Alta (o sustitución, misma fecha) de una zona en el historial; actualiza la zona vigente cacheada. */
  guardarZona(centerId: number, timeZone: string, desde: string, actorEmail: string, zonaVigente: string): Promise<void>;
  /** Turnos ya puestos desde una fecha, de los trabajadores de una tienda (para avisar al cambiar la zona). */
  contarTurnosDesde(centerId: number, desde: string): Promise<number>;
  guardarExcepcionApertura(centerId: number, e: { fecha: string; cerrado: boolean; tramos: Tramo[]; motivo: string | null }, actorEmail: string): Promise<void>;
  borrarExcepcionApertura(centerId: number, fecha: string): Promise<boolean>;
  controlCentro(centerId: number, activo: boolean): Promise<void>;
  controlEmpleado(employeeId: number, activo: boolean | null): Promise<void>;
  limitesConvenio(convenioId: number): Promise<(LimitesConvenio & { nombre: string }) | null>;
  guardarLimitesConvenio(convenioId: number, l: LimitesConvenio): Promise<void>;
  /** Turnos de varios trabajadores entre dos fechas locales (incluidas). */
  turnosDe(employeeIds: number[], desde: string, hasta: string): Promise<TurnoRow[]>;
  guardarTurno(employeeId: number, fecha: string, turno: Turno, actorEmail: string): Promise<TurnoRow>;
  borrarTurno(employeeId: number, fecha: string): Promise<TurnoRow | null>;
  excepcionesJornadaDe(employeeIds: number[], desde: string, hasta: string): Promise<{ employeeId: number; fecha: string; motivo: string; actorEmail: string }[]>;
  guardarExcepcionJornada(employeeId: number, fecha: string, motivo: string, actorEmail: string): Promise<void>;
  centroExiste(centerId: number): Promise<{ id: number; nombre: string } | null>;
}
