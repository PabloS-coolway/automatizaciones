/**
 * AUTO-50 · Convenio EFECTIVO de una persona — **puro**. El listado de nóminas trae el convenio de cada persona; antes
 * (REQ-012) solo se derivaba de la zona de su centro. Regla: manda el convenio propio; si no tiene, el de la zona.
 * Lo usan los permisos (ausencias) y los límites de jornada, para que no puedan discrepar.
 */
export type FuenteConvenio = 'PERSONA' | 'ZONA';

export function convenioEfectivo<C>(propio: C | null | undefined, deZona: C | null | undefined): { convenio: C | null; fuente: FuenteConvenio | null } {
  if (propio) return { convenio: propio, fuente: 'PERSONA' };
  if (deZona) return { convenio: deZona, fuente: 'ZONA' };
  return { convenio: null, fuente: null };
}
