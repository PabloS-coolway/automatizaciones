/** AUTO-50 · Sociedad jurídica (CIF). Agrupa los códigos de empresa de nóminas (12, 120 y 121 son YORGA). */
export interface SociedadCif {
  id: number;
  cif: string;
  name: string;
  /** `false` = su gente no entra en el registro horario (MOOMAI: Consejo Directivo). */
  registraHorario: boolean;
}

/** Nombre sin puntuación, tildes ni forma jurídica: «YORGA, S.A.U» y «Yorga SAU» son la misma. */
export function claveSociedad(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/ (SLU|SL|SAU|SA)$/, '');
}

/** La sociedad de una empresa de nóminas por su nombre exacto (normalizado); `null` si no casa: no se adivina. */
export function sociedadDe(nombre: string, sociedades: SociedadCif[]): SociedadCif | null {
  const clave = claveSociedad(nombre);
  return (clave && sociedades.find((s) => claveSociedad(s.name) === clave)) || null;
}
