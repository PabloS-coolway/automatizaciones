import { Prisma } from '@prisma/client';

export const RRHH_ACTIVITY_RECORDER = Symbol('RRHH_ACTIVITY_RECORDER');

/** Una entrada del log de actividad de RRHH, antes de persistirla. `before`/`after` = estado antes→después. */
export interface RrhhActivityRecord {
  actorEmail: string;
  /** AUTO-51 · `EXPORT` = descarga de datos sensibles (registro horario): no cambia nada, pero queda rastro. */
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'EXPORT';
  entity:
    | 'EMPLEADO'
    | 'CENTRO'
    | 'DEPARTAMENTO'
    | 'FICHAJE'
    | 'AUSENCIA'
    | 'TIPO_AUSENCIA'
    | 'FESTIVO'
    // REQ-012 · Bloque 3 · Gestión maestra.
    | 'EMPRESA'
    | 'ZONA'
    | 'CONVENIO'
    | 'CONVENIO_PERMISO'
    | 'CATEGORIA'
    | 'TIPO_CONTRATO'
    | 'SECCION'
    // AUTO-46 · Control de jornada.
    | 'HORARIO_TIENDA'
    | 'TURNO'
    | 'EXCEPCION_JORNADA'
    | 'TABLET'
    // AUTO-51 · Registro horario legal.
    | 'REGISTRO_HORARIO';
  entityId: string;
  before?: unknown;
  after?: unknown;
  summary: string;
}

/**
 * REQ-008 Fase 1 · Log de actividad PROPIO de RRHH (append-only, independiente del panel). Se llama desde el
 * servicio, dentro de la misma transacción que la mutación: la ficha y su rastro entran juntos o no entran.
 */
export interface RrhhActivityRecorder {
  record(entry: RrhhActivityRecord, tx?: Prisma.TransactionClient): Promise<void>;
}
