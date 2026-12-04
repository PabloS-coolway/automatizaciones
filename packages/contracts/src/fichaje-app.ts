/**
 * AUTO-46 · Contratos de la app pequeña de fichaje (`/fichar`) y de la tablet de tienda, y de las pantallas nuevas
 * del panel (horario de tienda, límites de convenio, cuadrante, excepciones, tablets, PIN).
 */
import type { EstadoJornada, Marcaje, TimeEntryDto } from './rrhh';

/** Turno del cuadrante: minutos desde las 00:00 locales de su fecha (`fin` > 1440 si cruza la medianoche). */
export interface TurnoDto {
  fecha: string;
  inicio: number;
  fin: number;
  descansoMin: number;
  /** AUTO-49 · Franja de entrada flexible: se entra entre `inicio` y `entradaHasta` (si no, hora fija). */
  entradaHasta?: number;
  /** AUTO-49 · Del cuadrante o del horario habitual. */
  origen?: 'CUADRANTE' | 'HABITUAL';
}

/** AUTO-49 · Un día del horario habitual (minutos desde las 00:00 locales). `entradaHasta === entradaDesde` = hora fija. */
export interface DiaHabitualDto {
  /** 1 = lunes … 7 = domingo. */
  diaSemana: number;
  entradaDesde: number;
  entradaHasta: number;
  netoMin: number;
  descansoMin: number;
}

/** AUTO-49 · Horario habitual de una persona o departamento. */
export interface HorarioHabitualDto {
  dias: DiaHabitualDto[];
  /** Para una persona sin horario propio: el de su departamento, que es el que se le aplica. */
  heredado: { departamento: string; dias: DiaHabitualDto[] } | null;
  /** Máximo diario que se le aplica (para validar en el formulario). */
  maxMinDia: number;
}

export interface GuardarHorarioHabitualDto {
  dias: DiaHabitualDto[];
}

/** Sesión larga de la app (30 días), que solo sirve para las rutas de fichaje. */
export interface SesionFichajeDto {
  token: string;
  caduca: string;
  nombre: string;
}

/** Pantalla única de la app: todo lo que hay que pintar. */
export interface FichajeHoyDto {
  nombre: string;
  empresa: string | null;
  centro: string | null;
  /** Fecha local de hoy y zona del trabajador. */
  fecha: string;
  zona: string;
  estado: EstadoJornada;
  posibles: Marcaje[];
  turno: TurnoDto | null;
  /** Texto de la apertura de su tienda hoy («10:00–14:00 y 17:00–21:00», «cerrada», «sin horario»). */
  aperturaHoy: string;
  minutosHoy: number;
  minutosSemana: number;
  /** Horas de la semana que le corresponden y máximo diario. */
  minutosSemanaCorresponden: number;
  maxMinutosDia: number;
  /** ¿Tiene activado el control de jornada? (si no, la app no bloquea ni avisa). */
  control: boolean;
  /** Excepción abierta por el encargado para hoy, si la hay. */
  excepcion: string | null;
  /** Próximo límite mientras trabaja, para avisar 10 minutos antes. */
  aviso: { at: string; motivo: string } | null;
  fichajes: TimeEntryDto[];
}

export interface MarcarDto {
  marcaje: Marcaje;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
}

/** Respuesta 409 cuando el control de jornada no deja fichar. */
export interface RechazoFichajeDto {
  statusCode: 409;
  codigo: string;
  message: string;
  /** Desde cuándo se podrá (ISO), si se sabe. */
  desde: string | null;
}

export interface SemanaFichajeDto {
  lunes: string;
  zona: string;
  dias: { fecha: string; turno: TurnoDto | null; minutosTrabajados: number }[];
  minutosSemanaCorresponden: number;
}

// ---- Tablet de tienda ----

export interface TabletEstadoDto {
  centro: string;
  nombre: string;
  zona: string;
}

export interface TabletFicharDto {
  codigoEmpleado: string;
  pin: string;
  marcaje: Marcaje;
  /** Solo si dos trabajadores de la tienda comparten número en empresas distintas. */
  companyId?: number;
}

export interface TabletFichadoDto {
  nombre: string;
  marcaje: Marcaje;
  /** Hora local «HH:MM» en la zona de la tienda. */
  hora: string;
  estado: EstadoJornada;
}

/** Lo que la tablet enseña al teclear número + PIN, antes de elegir el marcaje. */
export interface TabletIdentificadoDto {
  nombre: string;
  estado: EstadoJornada;
  posibles: Marcaje[];
}

export interface TabletDto {
  id: number;
  centerId: number;
  centro: string;
  nombre: string;
  activa: boolean;
  ultimoUso: string | null;
  createdAt: string;
}

/** Alta de tablet: el secreto se enseña UNA vez (enlace para activarla). */
export interface TabletCreadaDto extends TabletDto {
  enlace: string;
}

// ---- Panel: horario de tienda, zona, límites, cuadrante, excepciones ----

export interface TramoDto {
  abre: number;
  cierra: number;
}

export interface HorarioTiendaDto {
  centerId: number;
  centro: string;
  zona: string;
  /** Historial de zonas (fecha de efecto), del más reciente al más antiguo. */
  zonas: { timeZone: string; desde: string; actorEmail: string | null }[];
  controlJornada: boolean;
  /** 7 días (1 = lunes … 7 = domingo), cada uno con 0, 1 o 2 tramos. */
  semanal: { diaSemana: number; tramos: TramoDto[] }[];
  excepciones: { fecha: string; cerrado: boolean; tramos: TramoDto[]; motivo: string | null }[];
}

export interface GuardarHorarioTiendaDto {
  semanal: { diaSemana: number; tramos: TramoDto[] }[];
}

export interface CambiarZonaTiendaDto {
  timeZone: string;
  /** Fecha local desde la que vale (YYYY-MM-DD). */
  desde: string;
}

export interface CambioZonaResultadoDto {
  zona: string;
  desde: string;
  /** Turnos ya puestos desde esa fecha, que mantienen su hora local en la zona nueva. */
  turnosAfectados: number;
}

export interface ExcepcionAperturaDto {
  fecha: string;
  cerrado: boolean;
  tramos: TramoDto[];
  motivo?: string | null;
}

export interface LimitesConvenioDto {
  maxMinDia: number | null;
  maxMinSemana: number | null;
  descansoMinEntreJornadas: number | null;
  margenMinEntrada: number | null;
}

/** Cuadrante de una semana: filas = personas de la rama visible; celdas = turno de cada día. */
export interface CuadranteDto {
  lunes: string;
  personas: {
    employeeId: number;
    nombre: string;
    centro: string | null;
    minutosSemanaCorresponden: number;
    turnos: TurnoDto[];
    excepciones: { fecha: string; motivo: string }[];
    /** Control propio (`null` = hereda de su tienda) y el que se le aplica de verdad. */
    controlJornada: boolean | null;
    controlEfectivo: boolean;
    tienePin: boolean;
    /** AUTO-49 · Días de la semana cubiertos por el horario habitual (sin turno en el cuadrante). */
    habitual: TurnoDto[];
  }[];
}

export interface GuardarTurnoDto {
  employeeId: number;
  fecha: string;
  /** `null` = día libre (borra el turno). */
  turno: { inicio: number; fin: number; descansoMin: number } | null;
}

export interface GuardarTurnoResultadoDto {
  ok: boolean;
  motivos: string[];
  turno: TurnoDto | null;
}

export interface CopiarSemanaDto {
  /** Lunes de la semana origen; se copia a la siguiente. */
  lunesOrigen: string;
  /** Si se indica, solo esas personas; si no, toda la rama visible. */
  employeeIds?: number[];
}

export interface CopiarSemanaResultadoDto {
  copiados: number;
  noCopiados: { employeeId: number; nombre: string; fecha: string; motivos: string[] }[];
}

export interface AbrirExcepcionJornadaDto {
  employeeId: number;
  fecha: string;
  motivo: string;
}

export interface ControlJornadaDto {
  /** `null` = hereda del centro (solo para personas). */
  activo: boolean | null;
}

export interface AsignarPinDto {
  pin: string;
}
