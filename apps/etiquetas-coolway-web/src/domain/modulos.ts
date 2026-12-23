import type { Feature } from '@yorga/contracts';

/**
 * AUTO-81 · Módulos del panel y apps del grupo: de aquí salen la portada (/inicio) y el menú lateral, para que no se
 * desincronicen. Es lógica pura (sin JSX): los iconos se ponen en la capa de UI.
 */

export type ModuloKey = 'etiquetas' | 'rrhh' | 'administracion';

export interface PantallaModulo {
  to: string;
  label: string;
  /** Si se declara, la pantalla sólo se ve con esa feature. */
  feature?: Feature;
  /** Si es true, sólo se ve con ficha de empleado (RRHH). */
  soloEmpleados?: boolean;
  /** Muestra el contador de avisos sin leer. */
  badgeAvisos?: boolean;
}

export interface Modulo {
  key: ModuloKey;
  nombre: string;
  desc: string;
  /** Portada propia del módulo; si no tiene, se entra por su primera pantalla visible. */
  inicio?: string;
  pantallas: PantallaModulo[];
}

export const MODULOS: Modulo[] = [
  {
    key: 'etiquetas',
    nombre: 'Etiquetas y colección',
    desc: 'Etiquetas de pedidos de SAP, maestro de códigos, surtidos y destinos.',
    pantallas: [
      { to: '/etiquetas', label: 'Etiquetas', feature: 'etiquetas.ver' },
      { to: '/maestro', label: 'Base de datos', feature: 'maestro.ver' },
      { to: '/poda', label: 'Podar SAP', feature: 'maestro.cargar' },
      { to: '/surtidos', label: 'Surtidos', feature: 'maestro.cargar' },
      { to: '/destinos', label: 'Destinos', feature: 'destinos.gestionar' },
    ],
  },
  {
    key: 'rrhh',
    nombre: 'RRHH',
    desc: 'Fichar, ausencias, avisos y la plantilla.',
    inicio: '/rrhh',
    pantallas: [
      { to: '/rrhh', label: 'Resumen', soloEmpleados: true },
      { to: '/mi-jornada', label: 'Fichar', soloEmpleados: true },
      { to: '/ausencias', label: 'Ausencias', soloEmpleados: true },
      { to: '/avisos', label: 'Avisos', soloEmpleados: true, badgeAvisos: true },
      { to: '/personas', label: 'Personas', soloEmpleados: true },
    ],
  },
  {
    key: 'administracion',
    nombre: 'Administración',
    desc: 'Usuarios, roles y permisos, y el registro de actividad.',
    pantallas: [
      { to: '/usuarios', label: 'Usuarios', feature: 'usuarios.gestionar' },
      { to: '/roles', label: 'Roles', feature: 'roles.gestionar' },
      { to: '/actividad', label: 'Actividad', feature: 'actividad.ver' },
    ],
  },
];

export type AppKey = 'ventas' | 'gastos' | 'tareas' | 'catalogos' | 'carteleria' | 'yorgi';

export interface AppGrupo {
  key: AppKey;
  nombre: string;
  desc: string;
  url: string;
  feature: Feature;
}

/** Apps del grupo. Cada una sigue con su propio login hasta AUTO-83; la URL cambia cuando tenga subdominio (AUTO-82). */
export const APPS_GRUPO: AppGrupo[] = [
  { key: 'ventas', nombre: 'Ventas del día', desc: 'Ventas de las tiendas online, en directo.', url: 'https://ventas.grupoyorga.com', feature: 'app.ventas' },
  { key: 'gastos', nombre: 'Gastos', desc: 'Tickets y notas de gastos.', url: 'https://gastos.grupoyorga.com', feature: 'app.gastos' },
  { key: 'tareas', nombre: 'Tareas', desc: 'Tareas y proyectos de los equipos.', url: 'https://tareas-yorga-ewv2n.ondigitalocean.app', feature: 'app.tareas' },
  { key: 'catalogos', nombre: 'Catálogos', desc: 'Catálogos de wholesale.', url: 'https://coolway-catalogos-a8zdf.ondigitalocean.app', feature: 'app.catalogos' },
  { key: 'carteleria', nombre: 'Cartelería', desc: 'Pantallas de las tiendas.', url: 'https://yorga-signage-3ci3i.ondigitalocean.app', feature: 'app.carteleria' },
  { key: 'yorgi', nombre: 'Yorgi', desc: 'Pregunta a Yorgi por ventas, pedidos y productos.', url: 'https://agente-consulta-icfb4.ondigitalocean.app', feature: 'app.yorgi' },
];

export interface Acceso {
  hasFeature: (f: Feature) => boolean;
  esEmpleado: boolean;
}

export function pantallaVisible(p: PantallaModulo, a: Acceso): boolean {
  return (!p.feature || a.hasFeature(p.feature)) && (!p.soloEmpleados || a.esEmpleado);
}

export function pantallasVisibles(m: Modulo, a: Acceso): PantallaModulo[] {
  return m.pantallas.filter((p) => pantallaVisible(p, a));
}

/** Un módulo es accesible si el usuario puede ver al menos una de sus pantallas. */
export function modulosVisibles(a: Acceso): Modulo[] {
  return MODULOS.filter((m) => pantallasVisibles(m, a).length > 0);
}

export function appsVisibles(a: Acceso): AppGrupo[] {
  return APPS_GRUPO.filter((app) => a.hasFeature(app.feature));
}

/** Por dónde se entra a un módulo: su portada, o su primera pantalla visible. */
export function entradaModulo(m: Modulo, a: Acceso): string {
  return m.inicio ?? pantallasVisibles(m, a)[0]?.to ?? '/inicio';
}

/** En qué módulo está una ruta (/etiquetas → etiquetas). Fuera de módulos (/inicio, /guia) → null. */
export function moduloDeRuta(pathname: string): Modulo | null {
  return (
    MODULOS.find((m) => m.pantallas.some((p) => pathname === p.to || pathname.startsWith(`${p.to}/`))) ?? null
  );
}

/**
 * Si el usuario tiene un solo módulo y ninguna app, la portada sobra: se le lleva directo a ese módulo.
 * Devuelve la ruta de entrada, o null si debe ver la portada.
 */
export function entradaDirecta(a: Acceso): string | null {
  const modulos = modulosVisibles(a);
  if (modulos.length === 1 && appsVisibles(a).length === 0) return entradaModulo(modulos[0], a);
  return null;
}
