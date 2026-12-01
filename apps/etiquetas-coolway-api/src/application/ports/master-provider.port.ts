import { Marca } from '@yorga/contracts';
import { MasterReference } from '../../domain/model/reference';

/** De dónde se carga el maestro: la base de datos (Postgres) o un Excel subido. */
export type MasterSource = { kind: 'db' } | { kind: 'file'; path: string };

/** Puerto: entrega las filas del maestro, sea cual sea su origen. */
export interface MasterProvider {
  /** AUTO-45 · `marca` filtra el maestro de la BD; un Excel subido se usa entero (lo ha elegido el usuario). */
  load(source: MasterSource, marca?: Marca): Promise<MasterReference[]>;
}

export const MASTER_PROVIDER = Symbol('MASTER_PROVIDER');
