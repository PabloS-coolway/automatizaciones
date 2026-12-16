/** REQ-008 · Módulo RRHH (Fase 0/1). Contratos API↔web. */

export const RRHH_ROLES = ['EMPLEADO', 'MANAGER', 'RRHH', 'ADMIN'] as const;
export type RrhhRole = (typeof RRHH_ROLES)[number];

/** Cómo se lee cada rol RRHH en la interfaz. */
export const RRHH_ROLE_LABELS: Record<RrhhRole, string> = {
  EMPLEADO: 'Empleado',
  MANAGER: 'Responsable',
  RRHH: 'RRHH',
  ADMIN: 'Administrador',
};

/** Un empleado tal como lo ve la web. `email` es la identidad compartida con el login. */
export interface EmployeeDto {
  id: number;
  fullName: string;
  email: string;
  position: string | null;
  rrhhRole: RrhhRole;
  managerId: number | null;
  active: boolean;
  /** Nombres resueltos (para pintar) + ids (para editar). El centro aporta la marca del organigrama. */
  department: string | null;
  departmentId: number | null;
  center: string | null;
  centerId: number | null;
  brand: string | null;
  /** Jornada teórica semanal en minutos (para horas extra); `null` = sin horario definido. */
  weeklyMinutes: number | null;
  /** Días de vacaciones que devenga al año (para el saldo); `null` = sin cupo. */
  annualLeaveDays: number | null;
  /** Fecha de nacimiento (YYYY-MM-DD) para cumpleaños; `null` si no consta. */
  birthDate: string | null;
  /** Privacidad: el empleado no quiere que su cumpleaños se muestre al equipo (no borra la fecha). */
  hideBirthday: boolean;
  /** Desde qué día se le exige fichar (YYYY-MM-DD); antes no se marca "falta fichar". `null` = sin control. */
  fichajeDesde: string | null;
  // REQ-012 · Capa organizativa e identidad de ficha. Nombres resueltos (pintar) + ids (editar).
  /** Sociedad jurídica (VANYOR SAU…). Distinta de la marca del centro. */
  company: string | null;
  companyId: number | null;
  /** Código de empleado de RRHH. La clave de negocio es (empresa + código). */
  employeeCode: string | null;
  dni: string | null;
  categoria: string | null;
  categoriaId: number | null;
  contrato: string | null;
  contractTypeId: number | null;
  seccion: string | null;
  seccionId: number | null;
  /** Fecha de antigüedad reconocida (YYYY-MM-DD), separada del alta. */
  fechaAntiguedad: string | null;
  // AUTO-50 · Del listado de nóminas.
  /** Convenio PROPIO de la persona (manda sobre el de la zona de su centro). */
  convenio?: string | null;
  convenioId?: number | null;
  /** Porcentaje de jornada tal cual lo da nóminas (100, 88.83…). */
  jornadaPct?: number | null;
  /** Situación para el registro (guarda legal, excedencia, sustitución…). */
  situacion?: string | null;
  /** Fecha final del contrato (YYYY-MM-DD). */
  fechaFinContrato?: string | null;
}

/**
 * Alta de empleado (la hace RRHH). Se enlaza con un **usuario que ya existe** por su `email` — el módulo
 * RRHH no crea logins. `managerId` sostiene el organigrama; `centerId` lo segmenta por marca.
 */
export interface CreateEmployeeDto {
  email: string;
  fullName: string;
  rrhhRole?: RrhhRole;
  position?: string;
  managerId?: number;
  centerId?: number;
  departmentId?: number;
  weeklyMinutes?: number | null;
  annualLeaveDays?: number | null;
  birthDate?: string | null;
  hideBirthday?: boolean;
  fichajeDesde?: string | null;
  // REQ-012
  companyId?: number | null;
  employeeCode?: string | null;
  dni?: string | null;
  categoriaId?: number | null;
  contractTypeId?: number | null;
  seccionId?: number | null;
  fechaAntiguedad?: string | null;
}

/** Edición de una ficha (Fase 1). Todo opcional; sólo lo presente se cambia. El correo/usuario no se cambia. */
export interface UpdateEmployeeDto {
  fullName?: string;
  position?: string | null;
  rrhhRole?: RrhhRole;
  managerId?: number | null;
  centerId?: number | null;
  departmentId?: number | null;
  weeklyMinutes?: number | null;
  annualLeaveDays?: number | null;
  birthDate?: string | null;
  hideBirthday?: boolean;
  fichajeDesde?: string | null;
  // REQ-012
  companyId?: number | null;
  employeeCode?: string | null;
  dni?: string | null;
  categoriaId?: number | null;
  contractTypeId?: number | null;
  seccionId?: number | null;
  fechaAntiguedad?: string | null;
  // AUTO-50
  convenioId?: number | null;
  jornadaPct?: number | null;
  situacion?: string | null;
  fechaFinContrato?: string | null;
}

/** REQ-012 · Catálogos para poblar los selects de la ficha (todo lo maestro que el empleado referencia). */
export interface RrhhCatalogosDto {
  empresas: { id: number; code: string; name: string }[];
  categorias: { id: number; name: string }[];
  contratos: { id: number; code: string; name: string | null }[];
  secciones: { id: number; code: string; name: string | null }[];
  /** AUTO-50 · Convenios, para el convenio propio de la ficha. */
  convenios?: { id: number; code: string | null; name: string }[];
}

/** Un centro/tienda del grupo. La `brand` (enseña) es la que **segmenta el organigrama** (multimarca). */
export interface CenterDto {
  id: number;
  name: string;
  brand: string;
  /** Nº de empleados asignados — para avisar antes de borrar y para la vista de estructura. */
  employees: number;
}

export interface CreateCenterDto {
  name: string;
  brand: string;
}

export type UpdateCenterDto = Partial<CreateCenterDto>;

/** Un departamento (transversal a las marcas). */
export interface DepartmentDto {
  id: number;
  name: string;
  employees: number;
}

export interface CreateDepartmentDto {
  name: string;
}

export type UpdateDepartmentDto = Partial<CreateDepartmentDto>;

/** Contexto RRHH del usuario que ha entrado (para que la web sepa qué mostrar). `null` = no es empleado. */
export interface RrhhMeDto {
  employee: EmployeeDto | null;
}

/** Un usuario del login que aún NO tiene ficha de empleado (candidato a dar de alta en RRHH). */
export interface UsuarioSinFichaDto {
  id: number;
  email: string;
  name: string;
}

/** Un cumpleaños próximo (para la home). `fecha` es MM-DD; `diasHasta` 0 = hoy. */
export interface CumpleDto {
  id: number;
  fullName: string;
  fecha: string;
  diasHasta: number;
  edad: number;
}

/**
 * Un empleado en el **organigrama público**: lo visible para toda la plantilla (nombre, puesto, rol, centro,
 * marca y su responsable). SIN datos sensibles (correo, jornada, saldo, fichajes). Es un subconjunto de
 * `EmployeeDto`, así que sirve para la misma vista de organigrama.
 */
export interface OrgEmployeeDto {
  id: number;
  fullName: string;
  position: string | null;
  rrhhRole: RrhhRole;
  managerId: number | null;
  active: boolean;
  center: string | null;
  brand: string | null;
}

// ---- REQ-008 Fase 2 · Fichajes ----

export const MARCAJES = ['IN', 'OUT', 'BREAK_START', 'BREAK_END'] as const;
export type Marcaje = (typeof MARCAJES)[number];

export const MARCAJE_LABELS: Record<Marcaje, string> = {
  IN: 'Entrar',
  OUT: 'Salir',
  BREAK_START: 'Iniciar pausa',
  BREAK_END: 'Volver de pausa',
};

export const ESTADOS_JORNADA = ['FUERA', 'TRABAJANDO', 'EN_PAUSA'] as const;
export type EstadoJornada = (typeof ESTADOS_JORNADA)[number];

export const ESTADO_JORNADA_LABELS: Record<EstadoJornada, string> = {
  FUERA: 'Fuera de jornada',
  TRABAJANDO: 'Trabajando',
  EN_PAUSA: 'En pausa',
};

/** Un fichaje ya registrado. `at` es ISO-8601 (hora del servidor). */
export interface TimeEntryDto {
  id: number;
  kind: Marcaje;
  at: string;
  source: string;
  note: string | null;
  /** AUTO-46 · Zona IANA y desfase con UTC (min) con los que se registró: se enseña SIEMPRE con ellos. */
  timeZone: string;
  utcOffsetMin: number;
}

/** Petición de fichaje. La hora la pone el servidor; el cliente dice qué marca, desde dónde y (si lo permite) dónde. */
export interface FicharDto {
  kind: Marcaje;
  source?: 'WEB' | 'MOBILE';
  /** Geolocalización opcional (con consentimiento del navegador). `accuracy` = precisión en metros. */
  latitude?: number;
  longitude?: number;
  accuracy?: number;
}

/** "Mi jornada de hoy": estado actual, marcajes posibles, fichajes del día y minutos trabajados. */
export interface JornadaHoyDto {
  fecha: string;
  estado: EstadoJornada;
  posibles: Marcaje[];
  minutosTrabajados: number;
  /** Jornada teórica diaria en minutos (para detectar un fichaje olvidado y ofrecer cerrarlo con ella). */
  jornadaTeoricaMin: number;
  fichajes: TimeEntryDto[];
}

/** Un empleado fichado ahora mismo (cuadro de mando). */
export interface FichandoAhoraDto {
  employeeId: number;
  fullName: string;
  estado: EstadoJornada;
  minutosTrabajados: number;
}

/** Una jornada de un día anterior que quedó SIN CERRAR (incidencia a revisar). */
export interface IncidenciaFichajeDto {
  employeeId: number;
  fullName: string;
  fecha: string;
  /**
   * AUTO-46 · Tipo de incidencia: `SIN_CERRAR` (un día anterior que no cerró; la de siempre) o `PASADO_TURNO` (hoy
   * sigue trabajando pasado el fin de su turno más el margen). Ausente = `SIN_CERRAR`.
   */
  tipo?: 'SIN_CERRAR' | 'PASADO_TURNO';
  /** Texto para el panel, p. ej. «sigue trabajando pasado su turno (acababa a las 14:00)». */
  detalle?: string;
}

/** Cuadro de mando de fichajes, acotado a los empleados que el usuario puede ver (su rama del organigrama). */
export interface PanelFichajeDto {
  ahora: FichandoAhoraDto[];
  incidencias: IncidenciaFichajeDto[];
}

/** Un día del histórico personal: minutos trabajados, horas extra y sus marcajes. */
export interface DiaJornadaDto {
  fecha: string;
  minutosTrabajados: number;
  /** Minutos por encima de la jornada teórica diaria (0 si no hay horario o no hay exceso). */
  minutosExtra: number;
  fichajes: TimeEntryDto[];
}

/** Histórico personal de fichajes en un rango, con totales. */
export interface HistoricoFichajeDto {
  desde: string;
  hasta: string;
  dias: DiaJornadaDto[];
  totalMinutos: number;
  totalExtra: number;
}

// ---- REQ-008 · Resumen mensual de jornada (vista escalable + faltantes) ----

export const ESTADOS_DIA = ['OK', 'INCOMPLETO', 'FALTA', 'FESTIVO', 'FIN_SEMANA', 'AUSENCIA', 'HOY', 'FUTURO', 'PREVIO'] as const;
export type EstadoDia = (typeof ESTADOS_DIA)[number];

export const ESTADO_DIA_LABELS: Record<EstadoDia, string> = {
  OK: 'Fichado',
  INCOMPLETO: 'Sin cerrar',
  FALTA: 'Falta fichar',
  FESTIVO: 'Festivo',
  FIN_SEMANA: 'Fin de semana',
  AUSENCIA: 'Ausencia',
  HOY: 'Hoy',
  FUTURO: '',
  PREVIO: '',
};

/** Un día del resumen mensual: su estado + minutos + etiqueta (festivo/ausencia). */
export interface DiaResumenDto {
  fecha: string;
  estado: EstadoDia;
  minutosTrabajados: number;
  minutosExtra: number;
  etiqueta: string | null;
}

/** Resumen de un mes: los días con su estado + totales y nº de días con falta. */
export interface ResumenMesDto {
  year: number;
  month: number; // 1-12
  dias: DiaResumenDto[];
  totalMinutos: number;
  totalExtra: number;
  faltan: number;
  /** Nº de días máximo hacia atrás que el propio empleado puede autocorregir (para pintar el botón). */
  diasAutoedicion: number;
}

/** Un marcaje en la vista de revisión/corrección: incluye quién lo puso y si está anulado. */
export interface EntradaFichajeDto {
  id: number;
  kind: string; // IN | OUT | BREAK_START | BREAK_END | VOID
  at: string;
  source: string;
  note: string | null;
  /** Correo de quien lo insertó si fue una corrección de RRHH; `null` si es fichaje propio del empleado. */
  actorEmail: string | null;
  /** ¿Anulado por una corrección posterior? (se pinta tachado, pero no se borra). */
  anulado: boolean;
  /** Geolocalización del fichaje (si el empleado la permitió). `accuracy` = precisión en metros. */
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  /** AUTO-46 · Zona IANA y desfase con UTC (min) con los que se registró: se enseña SIEMPRE con ellos. */
  timeZone: string;
  utcOffsetMin: number;
}

/** Detalle de un día de un empleado, para que RRHH lo revise y corrija. */
export interface DiaDetalleFichajeDto {
  fecha: string;
  /** AUTO-46 · Zona del trabajador: la hora que se teclee al corregir se interpreta en ella, no en la del navegador. */
  zona: string;
  minutosTrabajados: number;
  entradas: EntradaFichajeDto[];
}

/**
 * Corrección de un fichaje (solo RRHH). `ADD` inserta un marcaje que faltó (con `kind` y `at`); `VOID` anula
 * uno erróneo (con `targetId`). Append-only: nunca edita ni borra el original.
 */
export interface CorreccionFichajeDto {
  action: 'ADD' | 'VOID';
  kind?: Marcaje;
  at?: string;
  targetId?: number;
  note?: string;
}

// ---- REQ-008 Fase 3 · Ausencias y vacaciones ----

export const ESTADOS_AUSENCIA = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export type EstadoAusencia = (typeof ESTADOS_AUSENCIA)[number];

export const ESTADO_AUSENCIA_LABELS: Record<EstadoAusencia, string> = {
  PENDING: 'Pendiente',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
  CANCELLED: 'Cancelada',
};

/** En qué mitad cae un medio día. Sólo aplica cuando `halfDay` y un único día. */
export const MITADES_DIA = ['FIRST', 'SECOND'] as const;
export type MitadDia = (typeof MITADES_DIA)[number];

export const MITAD_DIA_LABELS: Record<MitadDia, string> = {
  FIRST: 'Primera mitad (mañana)',
  SECOND: 'Segunda mitad (tarde)',
};

/** Un tipo de ausencia del catálogo (configurable por RRHH). */
export interface AbsenceTypeDto {
  id: number;
  name: string;
  computesBalance: boolean;
  requiresApproval: boolean;
  requiresAttachment: boolean;
  active: boolean;
  usos: number;
}

export interface CreateAbsenceTypeDto {
  name: string;
  computesBalance?: boolean;
  requiresApproval?: boolean;
  requiresAttachment?: boolean;
}

export type UpdateAbsenceTypeDto = Partial<CreateAbsenceTypeDto> & { active?: boolean };

/** Una solicitud de ausencia. `startDate`/`endDate` en YYYY-MM-DD. */
export interface AbsenceDto {
  id: number;
  employeeId: number;
  employeeName: string;
  /** Departamento del empleado (para filtrar el calendario). `null` si no tiene. */
  department: string | null;
  typeId: number;
  typeName: string;
  startDate: string;
  endDate: string;
  halfDay: boolean;
  /** Si es medio día, en qué mitad (FIRST/SECOND); `null` en día completo. */
  halfDayPart: MitadDia | null;
  dias: number;
  reason: string | null;
  status: EstadoAusencia;
  decidedByEmail: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  /** Nombre del justificante adjunto, o `null` si no hay. Se descarga por la API (dato sensible). */
  attachmentName: string | null;
  createdAt: string;
}

export interface SolicitarAusenciaDto {
  typeId: number;
  startDate: string;
  endDate: string;
  halfDay?: boolean;
  /** En qué mitad del día, si `halfDay`. Se ignora en día completo o rango de varios días. */
  halfDayPart?: MitadDia;
  reason?: string;
}

export interface DecidirAusenciaDto {
  note?: string;
}

/** Saldo de vacaciones de un empleado en un año. */
export interface SaldoVacacionesDto {
  year: number;
  anual: number;
  disfrutados: number;
  pendientes: number;
  restante: number;
}

/** Calendario de ausencias del equipo en un rango (para ver solapes antes de aprobar). */
export interface CalendarioAusenciasDto {
  desde: string;
  hasta: string;
  ausencias: AbsenceDto[];
}

// ---- REQ-008 · Festivos (por centro o globales) ----

/** Un festivo. `date` en YYYY-MM-DD. `centerId` null = GLOBAL (todos los centros). */
export interface HolidayDto {
  id: number;
  date: string;
  name: string;
  centerId: number | null;
  /** Nombre del centro resuelto, o `null` si es global. */
  centerName: string | null;
}

export interface CreateHolidayDto {
  date: string;
  name: string;
  /** Omitir o null = festivo global (todos los centros). */
  centerId?: number | null;
}

/** Alta masiva de festivos (pegar un listado). Todos comparten el mismo `centerId` (o global). */
export interface CreateHolidaysBulkDto {
  centerId?: number | null;
  festivos: { date: string; name: string }[];
}

/** Resultado del alta masiva: cuántos se crearon y cuáles se saltaron (duplicados/erróneos). */
export interface HolidaysBulkResultDto {
  creados: number;
  saltados: { date: string; motivo: string }[];
}

// ---- REQ-008 · Panel de actividad RRHH (auditoría, solo lectura) ----

export const RRHH_ACTIVITY_ENTITIES = [
  'EMPLEADO',
  'CENTRO',
  'DEPARTAMENTO',
  'FICHAJE',
  'AUSENCIA',
  'TIPO_AUSENCIA',
  'FESTIVO',
  // REQ-012 · Bloque 3 · Gestión maestra.
  'EMPRESA',
  'ZONA',
  'CONVENIO',
  'CONVENIO_PERMISO',
  'CATEGORIA',
  'TIPO_CONTRATO',
  'SECCION',
  // AUTO-46 · Control de jornada.
  'HORARIO_TIENDA',
  'TURNO',
  'EXCEPCION_JORNADA',
  'TABLET',
  // AUTO-51 · Registro horario legal.
  'REGISTRO_HORARIO',
] as const;
export type RrhhActivityEntity = (typeof RRHH_ACTIVITY_ENTITIES)[number];

export const RRHH_ACTIVITY_ENTITY_LABELS: Record<RrhhActivityEntity, string> = {
  EMPLEADO: 'Empleado',
  CENTRO: 'Centro',
  DEPARTAMENTO: 'Departamento',
  FICHAJE: 'Fichaje',
  AUSENCIA: 'Ausencia',
  TIPO_AUSENCIA: 'Tipo de ausencia',
  FESTIVO: 'Festivo',
  EMPRESA: 'Empresa',
  ZONA: 'Zona',
  CONVENIO: 'Convenio',
  CONVENIO_PERMISO: 'Permisos de convenio',
  CATEGORIA: 'Categoría',
  TIPO_CONTRATO: 'Tipo de contrato',
  HORARIO_TIENDA: 'Horario de tienda',
  TURNO: 'Turno del cuadrante',
  EXCEPCION_JORNADA: 'Excepción de jornada',
  TABLET: 'Tablet de fichaje',
  REGISTRO_HORARIO: 'Registro horario',
  SECCION: 'Sección',
};

export const RRHH_ACTIVITY_ACTION_LABELS: Record<string, string> = {
  CREATE: 'Alta',
  UPDATE: 'Cambio',
  DELETE: 'Baja',
  EXPORT: 'Exportación',
};

/** Una entrada del log de actividad de RRHH (quién, cuándo, qué). */
export interface RrhhActivityDto {
  id: number;
  createdAt: string;
  actorEmail: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'EXPORT';
  entity: RrhhActivityEntity;
  entityId: string;
  summary: string;
}

/** Página del log de actividad de RRHH. */
export interface RrhhActivityListDto {
  entries: RrhhActivityDto[];
  total: number;
}

// ---- REQ-008 Fase 4 · Avisos in-app ----

export interface NotificacionDto {
  id: number;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}
