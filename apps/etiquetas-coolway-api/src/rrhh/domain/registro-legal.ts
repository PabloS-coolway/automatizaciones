/**
 * AUTO-51 · Registro horario legal — **puro**. De los fichajes crudos de un trabajador (incluidas las anulaciones)
 * saca, por día local, las franjas (trabajo y pausa) con su hora local, los minutos trabajados, si el día quedó sin
 * cerrar y las correcciones. Es lo que se pone a disposición de la Inspección, los representantes y el trabajador:
 * no puede esconder nada (las correcciones constan) ni inventar nada (un día sin cerrar cuenta hasta su último
 * fichaje, no hasta ahora).
 */
import { esMarcaje, siguienteEstado, VOID, type EstadoJornada, type Marcaje } from './fichaje';
import { claveDiaEn, horaLocalTexto, ZONA_POR_DEFECTO } from './zona-horaria';

/** Un fichaje tal como está guardado (lo justo para el registro). */
export interface FichajeRegistro {
  id: number;
  kind: string;
  at: Date;
  /** Zona IANA congelada al fichar; `null` = anterior a AUTO-46 (Europe/Madrid). */
  timeZone?: string | null;
  /** WEB | MOBILE | TABLET | CORRECTION. */
  source: string;
  actorEmail: string | null;
  note: string | null;
  correctsId: number | null;
}

export type TipoFranja = 'TRABAJO' | 'PAUSA';

export interface FranjaRegistro {
  tipo: TipoFranja;
  inicio: Date;
  /** `null` = franja abierta (el día quedó sin cerrar). */
  fin: Date | null;
  zona: string;
  minutos: number;
  /** La franja empieza o acaba en un fichaje añadido como corrección. */
  corregida: boolean;
}

export interface CorreccionRegistro {
  accion: 'ANULADO' | 'AÑADIDO';
  kind: Marcaje;
  at: Date;
  zona: string;
  actorEmail: string | null;
  nota: string | null;
}

export interface DiaRegistro {
  /** Fecha local YYYY-MM-DD (en la zona con la que se fichó). */
  fecha: string;
  zona: string;
  franjas: FranjaRegistro[];
  minutosTrabajados: number;
  sinCerrar: boolean;
  correcciones: CorreccionRegistro[];
  /** Marcajes que no encajan en la secuencia (p. ej. dos entradas seguidas): no cuentan, pero constan. */
  incidencias: string[];
}

/** Etiquetas de marcaje para el registro (sustantivos, como se leen en un registro). */
export const MARCAJE_REGISTRO: Record<Marcaje, string> = {
  IN: 'Entrada',
  OUT: 'Salida',
  BREAK_START: 'Inicio de pausa',
  BREAK_END: 'Fin de pausa',
};

const zonaDe = (f: { timeZone?: string | null }): string => f.timeZone ?? ZONA_POR_DEFECTO;
const minutosEntre = (a: Date, b: Date): number => Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));

/** Agrupa por día local de registro (la anulación hereda el día del fichaje que anula). */
function porDia(filas: FichajeRegistro[]): Map<string, FichajeRegistro[]> {
  const mapa = new Map<string, FichajeRegistro[]>();
  for (const f of [...filas].sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id)) {
    const k = claveDiaEn(f.at, zonaDe(f));
    const arr = mapa.get(k) ?? [];
    arr.push(f);
    mapa.set(k, arr);
  }
  return mapa;
}

/** Una jornada abierta puede seguir en el día siguiente (turno nocturno) si el siguiente marcaje llega antes de esto. */
export const MAX_CONTINUACION_MS = 16 * 3600 * 1000;

/** Correcciones registradas en un día (anulaciones y marcajes añadidos), con el fichaje al que se refieren. */
function correccionesDe(filas: FichajeRegistro[]): CorreccionRegistro[] {
  const porId = new Map(filas.map((f) => [f.id, f]));
  const cs: CorreccionRegistro[] = [];
  for (const f of filas) {
    if (f.kind === VOID && f.correctsId != null) {
      const t = porId.get(f.correctsId);
      if (t && esMarcaje(t.kind)) cs.push({ accion: 'ANULADO', kind: t.kind, at: t.at, zona: zonaDe(t), actorEmail: f.actorEmail, nota: f.note });
    } else if (f.source === 'CORRECTION' && esMarcaje(f.kind)) {
      cs.push({ accion: 'AÑADIDO', kind: f.kind, at: f.at, zona: zonaDe(f), actorEmail: f.actorEmail, nota: f.note });
    }
  }
  return cs;
}

/** Día siguiente a una fecha YYYY-MM-DD. */
const diaSiguiente = (ymd: string): string => new Date(Date.parse(`${ymd}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

/**
 * Recorre TODOS los días seguidos con una sola máquina de estados (los marcajes imposibles se saltan y constan como
 * incidencia, como en `minutosTrabajados`). Cada franja se apunta en el día en que EMPEZÓ la jornada: un turno de
 * 22:00 a 06:00 es una jornada del día de la entrada. Una jornada abierta solo sigue al día siguiente si el primer
 * marcaje de ese día la continúa y llega en menos de `MAX_CONTINUACION_MS`; si no, queda «sin cerrar» (quien olvidó
 * la salida no lleva trabajando desde ayer) y el día nuevo empieza de cero.
 */
function construir(grupos: [string, FichajeRegistro[]][]): DiaRegistro[] {
  const dias: DiaRegistro[] = [];
  let estado: EstadoJornada = 'FUERA';
  let abierta: { tipo: TipoFranja; desde: FichajeRegistro } | null = null;
  let destino: DiaRegistro | null = null; // día de la jornada en curso

  const cerrarCon = (hasta: FichajeRegistro | null) => {
    if (!abierta || !destino) return;
    const a = abierta;
    destino.franjas.push({
      tipo: a.tipo,
      inicio: a.desde.at,
      fin: hasta ? hasta.at : null,
      zona: zonaDe(a.desde),
      minutos: hasta ? minutosEntre(a.desde.at, hasta.at) : 0,
      corregida: a.desde.source === 'CORRECTION' || hasta?.source === 'CORRECTION',
    });
    if (!hasta) destino.sinCerrar = true;
    abierta = null;
  };
  const cortar = () => {
    cerrarCon(null);
    estado = 'FUERA';
    destino = null;
  };

  for (const [fecha, filas] of grupos) {
    const anulados = new Set(filas.filter((f) => f.kind === VOID && f.correctsId != null).map((f) => f.correctsId as number));
    const efectivos = filas.filter((f) => f.kind !== VOID && !anulados.has(f.id) && esMarcaje(f.kind));
    const hoy: DiaRegistro = { fecha, zona: zonaDe(filas[0]), franjas: [], minutosTrabajados: 0, sinCerrar: false, correcciones: correccionesDe(filas), incidencias: [] };
    dias.push(hoy);

    if (estado !== 'FUERA') {
      const primero = efectivos[0];
      const anterior: DiaRegistro | null = destino;
      const continua =
        !!primero &&
        !!anterior &&
        !!abierta &&
        diaSiguiente(anterior.fecha) === fecha &&
        siguienteEstado(estado, primero.kind as Marcaje) !== null &&
        primero.at.getTime() - (abierta as { desde: FichajeRegistro }).desde.at.getTime() <= MAX_CONTINUACION_MS;
      if (!continua) cortar();
    }

    for (const f of efectivos) {
      const sig = siguienteEstado(estado, f.kind as Marcaje);
      if (!sig) {
        hoy.incidencias.push(`${MARCAJE_REGISTRO[f.kind as Marcaje]} ${horaLocalTexto(f.at, zonaDe(f))} ignorada (no encaja en la secuencia)`);
        continue;
      }
      if (estado === 'FUERA') destino = hoy; // empieza una jornada: es de hoy
      cerrarCon(f);
      if (sig === 'TRABAJANDO') abierta = { tipo: 'TRABAJO', desde: f };
      else if (sig === 'EN_PAUSA') abierta = { tipo: 'PAUSA', desde: f };
      else destino = null;
      estado = sig;
    }
  }
  if (estado !== 'FUERA') cortar();

  for (const d of dias) d.minutosTrabajados = d.franjas.filter((x) => x.tipo === 'TRABAJO').reduce((s, x) => s + x.minutos, 0);
  return dias;
}

/**
 * Registro de un trabajador por días locales, del más antiguo al más reciente, solo los días en `[desde, hasta]`
 * (fechas YYYY-MM-DD inclusive) con algo que constar: franjas, correcciones o incidencias (también si todo se anuló).
 * Conviene pasar las filas de un día antes y uno después del periodo, para que un turno nocturno se lea entero.
 */
export function registroPorDias(filas: FichajeRegistro[], desde: string, hasta: string): DiaRegistro[] {
  const grupos = [...porDia(filas)].sort(([a], [b]) => a.localeCompare(b));
  return construir(grupos).filter((d) => d.fecha >= desde && d.fecha <= hasta && (d.franjas.length > 0 || d.correcciones.length > 0 || d.incidencias.length > 0));
}

/** Identidad del trabajador tal como consta en cada fila del registro. */
export interface IdentidadRegistro {
  sociedadCodigo: string;
  sociedad: string;
  /** AUTO-58 · CIF de la sociedad jurídica (vacío si la empresa no tiene). */
  cif: string;
  codigoEmpleado: string;
  nombre: string;
  /** `null` = no se incluye (quien exporta no es RRHH/Admin). */
  dni: string | null;
  categoria: string;
  jornadaPct: number | null;
  weeklyMinutes: number | null;
  fechaAntiguedad: string;
  centro: string;
}

export const CABECERA_REGISTRO = [
  'sociedad_codigo',
  'sociedad',
  'cif',
  'codigo_empleado',
  'nombre',
  'dni',
  'categoria',
  'jornada_pct',
  'jornada_semanal_h',
  'fecha_antiguedad',
  'centro',
  'fecha',
  'zona_horaria',
  'tipo',
  'inicio',
  'fin',
  'minutos',
  'minutos_trabajados_dia',
  'dia_sin_cerrar',
  'corregida',
  'correcciones_del_dia',
  'incidencias',
] as const;

/** Escapa un valor para CSV con `;` (comillas si lleva separador, comillas o saltos de línea). */
function celda(v: string | number | null | undefined): string {
  const s = v == null ? '' : String(v);
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const numero = (n: number): string => String(Math.round(n * 100) / 100).replace('.', ',');

/** «HH:MM», o «HH:MM (+1)» si el instante cae en un día local posterior al de la fecha del registro. */
function horaCon(d: Date, zona: string, fecha: string): string {
  const k = claveDiaEn(d, zona);
  const h = horaLocalTexto(d, zona);
  if (k === fecha) return h;
  const dias = Math.round((Date.parse(`${k}T00:00:00Z`) - Date.parse(`${fecha}T00:00:00Z`)) / 86400000);
  return `${h} (${dias > 0 ? '+' : ''}${dias})`;
}

function textoCorrecciones(cs: CorreccionRegistro[], fecha: string): string {
  return cs
    .map((c) => {
      const que = `${MARCAJE_REGISTRO[c.kind]} ${horaCon(c.at, c.zona, fecha)} ${c.accion === 'ANULADO' ? 'anulada' : 'añadida'}`;
      const quien = c.actorEmail ? ` por ${c.actorEmail}` : '';
      const nota = c.nota ? ` (${c.nota})` : '';
      return `${que}${quien}${nota}`;
    })
    .join(' | ');
}

/** Filas (sin cabecera) del registro de un trabajador: una por franja; un día sin franjas, una fila vacía de franja. */
export function filasRegistro(id: IdentidadRegistro, dias: DiaRegistro[]): string[][] {
  const base = [
    id.sociedadCodigo,
    id.sociedad,
    id.cif,
    id.codigoEmpleado,
    id.nombre,
    id.dni ?? '',
    id.categoria,
    id.jornadaPct == null ? '' : numero(id.jornadaPct),
    id.weeklyMinutes == null ? '' : numero(id.weeklyMinutes / 60),
    id.fechaAntiguedad,
    id.centro,
  ];
  const filas: string[][] = [];
  for (const d of dias) {
    const comun = [String(d.minutosTrabajados), d.sinCerrar ? 'sí' : 'no'];
    const corr = textoCorrecciones(d.correcciones, d.fecha);
    const inc = d.incidencias.join(' | ');
    if (!d.franjas.length) {
      filas.push([...base, d.fecha, d.zona, '', '', '', '', ...comun, 'no', corr, inc]);
      continue;
    }
    for (const f of d.franjas) {
      filas.push([
        ...base,
        d.fecha,
        f.zona,
        f.tipo === 'TRABAJO' ? 'trabajo' : 'pausa',
        horaCon(f.inicio, f.zona, d.fecha),
        f.fin ? horaCon(f.fin, f.zona, d.fecha) : '',
        f.fin ? String(f.minutos) : '',
        ...comun,
        f.corregida ? 'sí' : 'no',
        corr,
        inc,
      ]);
    }
  }
  return filas;
}

/** CSV completo (BOM UTF-8, `;`, CRLF) para Excel en español. */
export function registroACsv(filas: string[][]): string {
  const lineas = [CABECERA_REGISTRO.join(';'), ...filas.map((f) => f.map(celda).join(';'))];
  return `﻿${lineas.join('\r\n')}\r\n`;
}
