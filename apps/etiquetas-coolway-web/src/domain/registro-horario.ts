import type { CompanyDto, EmployeeDto } from '@yorga/contracts';

/** AUTO-51 · Ámbito de una exportación del registro horario. */
export type AmbitoRegistro = 'empleado' | 'centro' | 'empresa' | 'sociedad';

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Periodo por defecto: el mes anterior completo (lo habitual para guardarlo fuera o pasarlo a la asesoría). */
export function mesAnterior(hoy: Date = new Date()): { desde: string; hasta: string } {
  const primero = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const ultimo = new Date(hoy.getFullYear(), hoy.getMonth(), 0);
  return { desde: ymd(primero), hasta: ymd(ultimo) };
}

export interface OpcionRegistro {
  /** Id del ámbito; en una sociedad, su CIF. */
  id: number | string;
  nombre: string;
}

/**
 * Opciones de cada ámbito a partir de la plantilla que ve el usuario (la API vuelve a comprobar los permisos): las
 * personas (también las bajas, cuyo registro se sigue teniendo que poder enseñar), los centros, los códigos de empresa y las
 * sociedades (un CIF puede tener muchos códigos). Las que están fuera del registro horario no se ofrecen.
 */
export function opcionesRegistro(plantilla: EmployeeDto[], empresas: CompanyDto[] = []): Record<AmbitoRegistro, OpcionRegistro[]> {
  const conRegistro = empresas.filter((c) => c.registraHorario);
  const porCif = new Map<string, CompanyDto[]>();
  for (const c of conRegistro) if (c.cif) porCif.set(c.cif, [...(porCif.get(c.cif) ?? []), c]);
  const porNombre = (a: OpcionRegistro, b: OpcionRegistro) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true });
  const unicos = (pares: [number | null, string | null][]) =>
    [...new Map(pares.filter((p): p is [number, string] => p[0] != null && !!p[1])).entries()]
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  return {
    empleado: [...plantilla]
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((e) => ({ id: e.id, nombre: e.active ? e.fullName : `${e.fullName} (baja)` })),
    centro: unicos(plantilla.map((e) => [e.centerId, e.center])),
    empresa: conRegistro.map((c) => ({ id: c.id, nombre: `${c.name} · ${c.code}` })).sort(porNombre),
    sociedad: [...porCif]
      .map(([cif, cs]) => ({ id: cif, nombre: `${cs[0].name} · ${cif}${cs.length > 1 ? ` (${cs.length} códigos)` : ''}` }))
      .sort(porNombre),
  };
}

/** Empresas con personas y sin CIF: su gente no entra en ninguna sociedad, y hay que avisarlo. */
export const empresasSinCif = (empresas: CompanyDto[]) => empresas.filter((c) => c.registraHorario && !c.cif && c.employees > 0);
