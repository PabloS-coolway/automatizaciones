import type { ReactNode } from 'react';
import {
  Bell,
  BoxSeamFill,
  CalendarCheck,
  ClipboardCheck,
  ClockHistory,
  Database,
  Easel,
  GeoAlt,
  GraphUp,
  GraphUpArrow,
  Images,
  People,
  PersonBadge,
  PersonCircle,
  Receipt,
  Scissors,
  ShieldLock,
  Speedometer2,
  Tags,
  Gear,
} from 'react-bootstrap-icons';
import type { AppKey, ModuloKey } from '../domain/modulos';

/** AUTO-81 · Iconos de módulos, pantallas y apps (la lógica vive en domain/modulos.ts, sin JSX). */
export const ICONO_MODULO: Record<ModuloKey, ReactNode> = {
  etiquetas: <Tags />,
  rrhh: <PersonBadge />,
  administracion: <Gear />,
};

export const ICONO_PANTALLA: Record<string, ReactNode> = {
  '/etiquetas': <Tags />,
  '/maestro': <Database />,
  '/poda': <Scissors />,
  '/surtidos': <BoxSeamFill />,
  '/destinos': <GeoAlt />,
  '/rrhh': <Speedometer2 />,
  '/mi-jornada': <ClockHistory />,
  '/ausencias': <CalendarCheck />,
  '/avisos': <Bell />,
  '/personas': <PersonCircle />,
  '/usuarios': <People />,
  '/roles': <ShieldLock />,
  '/actividad': <ClockHistory />,
};

export const ICONO_APP: Record<AppKey, ReactNode> = {
  ventas: <GraphUpArrow />,
  gastos: <Receipt />,
  tareas: <ClipboardCheck />,
  catalogos: <Images />,
  carteleria: <Easel />,
  growth: <GraphUp />,
};
