import type { EmployeeDto } from '@yorga/contracts';

/** AUTO-51 · Ámbito de una exportación del registro horario. */
export type AmbitoRegistro = 'empleado' | 'centro' | 'empresa';

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Periodo por defecto: el mes anterior completo (lo habitual para guardarlo fuera o pasarlo a la asesoría). */
export function mesAnterior(hoy: Date = new Date()): { desde: string; hasta: string } {
  const primero = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const ultimo = new Date(hoy.getFullYear(), hoy.getMonth(), 0);
  return { desde: ymd(primero), hasta: ymd(ultimo) };
}

export interface OpcionRegistro {
  id: number;
  nombre: string;
}

/**
 * Opciones de cada ámbito a partir de la plantilla que ve el usuario (la API vuelve a comprobar los permisos): las
 * personas (también las bajas, cuyo registro se sigue teniendo que poder enseñar), los centros y las sociedades.
 */
export function opcionesRegistro(plantilla: EmployeeDto[]): Record<AmbitoRegistro, OpcionRegistro[]> {
  const unicos = (pares: [number | null, string | null][]) =>
    [...new Map(pares.filter((p): p is [number, string] => p[0] != null && !!p[1])).entries()]
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  return {
    empleado: [...plantilla]
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((e) => ({ id: e.id, nombre: e.active ? e.fullName : `${e.fullName} (baja)` })),
    centro: unicos(plantilla.map((e) => [e.centerId, e.center])),
    empresa: unicos(plantilla.map((e) => [e.companyId, e.company])),
  };
}
