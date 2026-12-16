import type { CambioCondicion, Condiciones } from '../domain/listado-personal';
import type { SociedadCif } from '../domain/sociedad';

/**
 * AUTO-50 · Puerto de salida del import del listado de personal de nóminas y del catálogo de convenios. Aísla la
 * orquestación (idempotente, con historial) de Prisma, para probarla en memoria.
 */
export const LISTADO_PERSONAL_REPOSITORY = Symbol('LISTADO_PERSONAL_REPOSITORY');

export interface CentroCodigo {
  id: number;
  name: string;
  code: string | null;
}

export interface ConvenioCatalogo {
  id: number;
  code: string | null;
  name: string;
  maxMinSemana: number | null;
}

/** La ficha tal como está, con sus condiciones en texto legible (para comparar y escribir el historial). */
export interface FichaActual {
  id: number;
  active: boolean;
  condiciones: Condiciones;
}

/**
 * Lo que el import escribe en una ficha. `undefined` = no tocar ese campo (p.ej. centro cuando la matrícula no casa,
 * convenio cuando el código es desconocido, situación cuando nóminas la trae vacía).
 */
export interface FichaListadoData {
  fullName: string;
  dni: string | null;
  companyId: number;
  employeeCode: string;
  categoriaId: number | null;
  contractTypeId: number | null;
  hiredAt: Date | null;
  fechaAntiguedad: Date | null;
  birthDate: Date | null;
  fechaFinContrato: Date | null;
  jornadaPct: number | null;
  weeklyMinutes: number | null;
  centerId?: number;
  convenioId?: number;
  situacion?: string;
  /** Si viene, la ficha queda de baja con esta fecha. */
  baja?: Date;
}

export interface MetaHistorial {
  fechaEfecto: Date;
  origen: 'IMPORT' | 'MANUAL';
  actorEmail: string;
}

export interface ConvenioImport {
  codigo: string;
  nombre: string;
  regcon: string | null;
  vigencia: Date | null;
}

export interface ListadoPersonalRepository {
  listSociedades(): Promise<SociedadCif[]>;
  /** `sociedadId` ausente = no tocar la sociedad que ya tuviera. */
  upsertCompany(code: string, name: string, sociedadId?: number): Promise<{ id: number }>;
  /** ¿Ya hay ficha para (código de empresa + código de empleado)? Solo lee. */
  existeFicha(companyCode: string, employeeCode: string): Promise<boolean>;
  upsertCategoria(name: string): Promise<{ id: number }>;
  upsertContractType(code: string): Promise<{ id: number }>;
  listCentros(): Promise<CentroCodigo[]>;
  listConvenios(): Promise<ConvenioCatalogo[]>;
  findFicha(companyId: number, employeeCode: string): Promise<FichaActual | null>;
  findUserByEmail(email: string): Promise<{ id: number; hasEmployee: boolean } | null>;
  createUser(data: { email: string; name: string; passwordHash: string; role: string }): Promise<{ id: number }>;
  /** Crea la ficha y escribe su historial en UNA transacción (si falla una cosa, no queda ninguna). */
  crearFicha(userId: number, data: FichaListadoData, cambios: CambioCondicion[], meta: MetaHistorial): Promise<{ id: number }>;
  /** Actualiza la ficha y escribe su historial en UNA transacción. */
  actualizarFicha(id: number, data: FichaListadoData, cambios: CambioCondicion[], meta: MetaHistorial): Promise<void>;
  /** Convenio por código interno: crea o actualiza nombre, REGCON y vigencia. */
  upsertConvenio(c: ConvenioImport): Promise<'CREADO' | 'ACTUALIZADO'>;
}
