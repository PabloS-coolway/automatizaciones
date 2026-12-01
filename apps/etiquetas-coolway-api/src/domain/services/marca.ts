import { Marca } from '@yorga/contracts';

/**
 * REQ-013 / AUTO-45 · Marca del pedido a partir del texto de la cabecera «BRAND» del PDF de SAP
 * («Coolway», «Ulanka», «Musse & Cloud»). Sin distinguir mayúsculas, espacios ni el «&».
 * Devuelve `undefined` si no la reconoce: nunca se adivina (se buscaría en el maestro de otra marca).
 */
export function marcaDesdeTexto(texto: string | undefined): Marca | undefined {
  const t = (texto ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (t === 'coolway') return 'COOLWAY';
  if (t === 'ulanka') return 'ULANKA';
  if (t === 'mussecloud' || t === 'musseandcloud' || t === 'musseycloud') return 'MUSSE_CLOUD';
  return undefined;
}

/** El pedido no dice una marca conocida y el maestro es el de la BD: no se puede saber dónde buscar. */
export class MarcaDesconocidaError extends Error {
  constructor(
    readonly orderNumber: string,
    readonly marcaLeida: string | undefined,
  ) {
    super(
      `El pedido ${orderNumber} no dice una marca conocida en su cabecera (BRAND: «${marcaLeida ?? 'vacía'}»). ` +
        `No se generan etiquetas: buscaríamos los códigos en el maestro de otra marca.`,
    );
    this.name = 'MarcaDesconocidaError';
  }
}
