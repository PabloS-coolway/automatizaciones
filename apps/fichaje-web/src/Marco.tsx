import type { ReactNode } from 'react';
import { IcoReloj } from './iconos';

/** Marca de la app, como en Tareas y el panel: icono + nombre + chip «Yorga». */
export function Marca() {
  return (
    <span className="marca">
      <IcoReloj className="marca-ico" />
      <span>Fichar</span>
      <span className="chip">Yorga</span>
    </span>
  );
}

/** Barra superior violeta (fija, respeta la muesca del móvil). */
export function Barra({ children }: { children?: ReactNode }) {
  return (
    <header className="barra">
      <Marca />
      {children}
    </header>
  );
}

/** Iniciales para el avatar: «Pablo Javier Silva» → «PS». */
export function iniciales(nombre: string): string {
  const p = nombre.trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '·';
  return ((p[0][0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
