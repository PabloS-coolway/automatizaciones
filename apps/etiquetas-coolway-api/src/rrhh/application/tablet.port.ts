/** AUTO-46 · Puerto: tablets de fichaje de tienda y búsqueda de trabajadores por número dentro de una tienda. */
export const TABLET_REPOSITORY = Symbol('TABLET_REPOSITORY');

export interface TabletRow {
  id: number;
  centerId: number;
  centro: string;
  nombre: string;
  activa: boolean;
  ultimoUso: Date | null;
  createdAt: Date;
}

export interface EmpleadoTablet {
  id: number;
  userId: number;
  fullName: string;
  companyId: number | null;
  centerId: number | null;
  active: boolean;
}

export interface TabletRepository {
  crear(input: { centerId: number; nombre: string; tokenHash: string; actorEmail: string }): Promise<TabletRow>;
  listar(centerIds?: number[]): Promise<TabletRow[]>;
  porId(id: number): Promise<TabletRow | null>;
  porHash(tokenHash: string): Promise<TabletRow | null>;
  desactivar(id: number): Promise<TabletRow>;
  marcarUso(id: number, cuando: Date): Promise<void>;
  /** Trabajadores ACTIVOS con ese número de empleado (en cualquier tienda; la tablet filtra la suya). */
  empleadosPorCodigo(codigo: string): Promise<EmpleadoTablet[]>;
}
