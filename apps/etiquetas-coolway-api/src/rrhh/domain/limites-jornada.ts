/**
 * AUTO-46 · Límites de jornada — **puro**. Es la regla sensible del cambio: decide si un trabajador puede fichar una
 * entrada (o volver de una pausa) y si un turno del cuadrante se puede guardar.
 *
 * Qué le corresponde a cada uno:
 * - Turno del cuadrante de ese día (hora de entrada, salida y descanso).
 * - Apertura de su tienda ese día (horario semanal, excepción, festivo).
 * - Horas de la semana: las de su contrato, sin pasar del máximo semanal del convenio.
 * - Máximo diario y descanso mínimo entre jornadas del convenio (o los generales).
 *
 * La SALIDA y el INICIO DE PAUSA nunca se bloquean aquí: el registro tiene que reflejar la hora real a la que se va
 * la gente. La excepción del encargado levanta turno, apertura y horas del contrato, pero NO el máximo diario ni el
 * descanso mínimo.
 */
import type { Marcaje } from './fichaje';
import { abiertaEn, envolvente, siguienteApertura, type Apertura } from './horario-tienda';
import { horaTexto, instanteDe, minutosLocalesEn } from './zona-horaria';

/** Valores generales cuando el convenio no tiene límites puestos. */
export const LIMITES_GENERALES = {
  maxMinDia: 9 * 60,
  maxMinSemana: 40 * 60,
  descansoMin: 12 * 60,
  margenMin: 10,
} as const;

/** Minutos antes del final del turno o del límite en los que la app avisa. */
export const AVISO_ANTES_MIN = 10;

export interface LimitesConvenio {
  maxMinDia?: number | null;
  maxMinSemana?: number | null;
  descansoMinEntreJornadas?: number | null;
  margenMinEntrada?: number | null;
}

export interface Limites {
  maxMinDia: number;
  maxMinSemana: number;
  descansoMin: number;
  margenMin: number;
  /** Horas de la semana que le corresponden (contrato topado por el convenio). */
  minSemana: number;
  /** De dónde salen las horas de la semana: del contrato o del máximo del convenio. */
  fuenteSemana: 'CONTRATO' | 'CONVENIO';
}

/** Límites efectivos de un trabajador: su convenio (o los generales) + la jornada semanal de su ficha. */
export function resolverLimites(convenio: LimitesConvenio | null | undefined, weeklyMinutes: number | null | undefined): Limites {
  const maxMinDia = convenio?.maxMinDia ?? LIMITES_GENERALES.maxMinDia;
  const maxMinSemana = convenio?.maxMinSemana ?? LIMITES_GENERALES.maxMinSemana;
  const descansoMin = convenio?.descansoMinEntreJornadas ?? LIMITES_GENERALES.descansoMin;
  const margenMin = convenio?.margenMinEntrada ?? LIMITES_GENERALES.margenMin;
  const contrato = weeklyMinutes != null && weeklyMinutes > 0 ? weeklyMinutes : null;
  const usaContrato = contrato != null && contrato <= maxMinSemana;
  return { maxMinDia, maxMinSemana, descansoMin, margenMin, minSemana: usaContrato ? contrato : maxMinSemana, fuenteSemana: usaContrato ? 'CONTRATO' : 'CONVENIO' };
}

/** «8 h», «8 h 15», «45 min». */
export function horasTexto(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')}`;
}

export interface Turno {
  /** Minutos desde las 00:00 locales de la fecha del turno (`fin` > 1440 si cruza la medianoche). */
  inicio: number;
  fin: number;
  descansoMin: number;
  /**
   * AUTO-49 · Franja de entrada flexible (oficinas): se puede entrar entre `inicio` y `entradaHasta`; las horas del
   * turno se miden desde `entradaHasta` (así `fin - entradaHasta - descanso` son las horas netas del día) y `fin` es
   * la salida más tardía. Sin franja (hora fija o turno del cuadrante), no se pone.
   */
  entradaHasta?: number;
}

/**
 * Minutos netos de un turno (sin el descanso), medidos sobre instantes reales: un turno nocturno la noche del cambio
 * de hora dura una hora más o menos de lo que dice el reloj. `null` si alguna hora no existe en esa zona.
 */
export function duracionNetaTurno(turno: Turno, fecha: string, zona: string): number | null {
  const ini = instanteDe(fecha, turno.entradaHasta ?? turno.inicio, zona);
  const fin = instanteDe(fecha, turno.fin, zona);
  if (!ini || !fin) return null;
  return Math.round((fin.getTime() - ini.getTime()) / 60000) - turno.descansoMin;
}

// ----------------------------------------------------------------------------------------------------------------
// Al fichar
// ----------------------------------------------------------------------------------------------------------------

export const CODIGOS_RECHAZO = [
  'SIN_TURNO',
  'ANTES_DE_TURNO',
  'TURNO_TERMINADO',
  'TIENDA_CERRADA',
  'DESCANSO_MINIMO',
  'MAX_DIA',
  'TURNO_CUMPLIDO',
  'SEMANA_CUMPLIDA',
] as const;
export type CodigoRechazo = (typeof CODIGOS_RECHAZO)[number];

export type Evaluacion = { permitido: true } | { permitido: false; codigo: CodigoRechazo; motivo: string; desde?: Date };

/** Todo lo que hace falta saber para decidir un fichaje. Lo arma la capa de aplicación. */
export interface ContextoJornada {
  zona: string;
  /** Fecha local de hoy (YYYY-MM-DD) en la zona del trabajador. */
  fecha: string;
  turno: Turno | null;
  apertura: Apertura;
  limites: Limites;
  /** Excepción del encargado para hoy (con su motivo), si la hay. */
  excepcion: { motivo: string } | null;
  /** Minutos trabajados hoy y en la semana (lunes a domingo) hasta ahora. */
  minutosHoy: number;
  minutosSemana: number;
  /** ¿Hay ya fichajes hoy? (la regla del descanso mínimo solo mira la PRIMERA entrada del día). */
  hayFichajesHoy: boolean;
  /** Última salida antes de hoy, si la hay. */
  ultimaSalida: Date | null;
}

const rechazo = (codigo: CodigoRechazo, motivo: string, desde?: Date): Evaluacion => ({ permitido: false, codigo, motivo, ...(desde ? { desde } : {}) });

/**
 * ¿Se puede fichar `marcaje` en el instante `ahora`? Solo decide ENTRADA y VUELTA DE PAUSA: la salida y el inicio de
 * pausa siempre se permiten (la máquina de estados ya ha comprobado que la transición es posible).
 *
 * El orden fija qué motivo se enseña: turno → margen/fin del turno → apertura → descanso → horas del día → semana.
 */
export function evaluarMarcaje(ctx: ContextoJornada, marcaje: Marcaje, ahora: Date): Evaluacion {
  if (marcaje === 'OUT' || marcaje === 'BREAK_START') return { permitido: true };

  const { zona, fecha, turno, apertura, limites, excepcion } = ctx;
  const minuto = minutosLocalesEn(ahora, fecha, zona);
  const margen = limites.margenMin;

  if (!excepcion) {
    if (!turno) return rechazo('SIN_TURNO', 'Hoy no tienes turno en el cuadrante; habla con tu encargado.');
    if (minuto < turno.inicio - margen) {
      const desde = instanteDe(fecha, turno.inicio - margen, zona) ?? undefined;
      const cuando = turno.entradaHasta != null ? `Tu franja de entrada es de ${horaTexto(turno.inicio)} a ${horaTexto(turno.entradaHasta)}` : `Tu turno empieza a las ${horaTexto(turno.inicio)}`;
      return rechazo('ANTES_DE_TURNO', `${cuando}; puedes fichar a partir de las ${horaTexto(turno.inicio - margen)}.`, desde);
    }
    if (minuto >= turno.fin) {
      return rechazo('TURNO_TERMINADO', `Ya has terminado tu turno de hoy: acababa a las ${horaTexto(turno.fin)}.`);
    }
    if (apertura.limitada && !abiertaEn(apertura, minuto, margen)) {
      const sig = siguienteApertura(apertura, minuto, margen);
      if (sig != null) {
        return rechazo('TIENDA_CERRADA', `La tienda está cerrada ahora; abre a las ${horaTexto(sig)}.`, instanteDe(fecha, sig - margen, zona) ?? undefined);
      }
      return rechazo('TIENDA_CERRADA', apertura.tramos.length === 0 ? 'La tienda está cerrada hoy.' : 'La tienda ya ha cerrado por hoy.');
    }
  }

  if (marcaje === 'IN' && !ctx.hayFichajesHoy && ctx.ultimaSalida) {
    const listo = new Date(ctx.ultimaSalida.getTime() + limites.descansoMin * 60000);
    if (ahora < listo) {
      return rechazo(
        'DESCANSO_MINIMO',
        `Necesitas ${horasTexto(limites.descansoMin)} de descanso desde tu última salida; puedes fichar a partir de las ${horaTexto(minutosLocalesEn(listo, fecha, zona))}.`,
        listo,
      );
    }
  }

  if (ctx.minutosHoy >= limites.maxMinDia) {
    return rechazo('MAX_DIA', `Ya has trabajado hoy ${horasTexto(ctx.minutosHoy)}: el máximo de tu convenio es ${horasTexto(limites.maxMinDia)} al día.`);
  }

  if (!excepcion) {
    const neto = turno ? duracionNetaTurno(turno, fecha, zona) : null;
    if (neto != null && ctx.minutosHoy >= neto) {
      return rechazo('TURNO_CUMPLIDO', `Ya has cumplido las ${horasTexto(neto)} de tu turno de hoy.`);
    }
    if (ctx.minutosSemana >= limites.minSemana) {
      return rechazo('SEMANA_CUMPLIDA', `Ya has cumplido tus ${horasTexto(limites.minSemana)} de esta semana.`);
    }
  }
  return { permitido: true };
}

/**
 * Instante del próximo límite mientras se trabaja (fin del turno, horas del turno, máximo diario o semana), para el
 * aviso de la app. `null` si no hay ninguno.
 */
export function proximoLimite(ctx: ContextoJornada, ahora: Date): { at: Date; motivo: string } | null {
  const candidatos: { at: Date; motivo: string }[] = [];
  const en = (min: number) => new Date(ahora.getTime() + Math.max(0, min) * 60000);
  const { turno, fecha, zona, limites, excepcion } = ctx;
  if (!excepcion && turno) {
    // Con franja flexible el fin real depende de la hora de entrada: manda «cumples las X h» (AUTO-49).
    const fin = turno.entradaHasta != null ? null : instanteDe(fecha, turno.fin, zona);
    if (fin) candidatos.push({ at: fin, motivo: `tu turno acaba a las ${horaTexto(turno.fin)}` });
    const neto = duracionNetaTurno(turno, fecha, zona);
    if (neto != null) candidatos.push({ at: en(neto - ctx.minutosHoy), motivo: `cumples las ${horasTexto(neto)} de tu turno` });
  }
  candidatos.push({ at: en(limites.maxMinDia - ctx.minutosHoy), motivo: `llegas al máximo de ${horasTexto(limites.maxMinDia)} al día` });
  if (!excepcion) candidatos.push({ at: en(limites.minSemana - ctx.minutosSemana), motivo: `cumples tus ${horasTexto(limites.minSemana)} de la semana` });
  candidatos.sort((a, b) => a.at.getTime() - b.at.getTime());
  return candidatos[0] ?? null;
}

// ----------------------------------------------------------------------------------------------------------------
// Al guardar un turno del cuadrante
// ----------------------------------------------------------------------------------------------------------------

export interface ContextoTurno {
  fecha: string;
  zona: string;
  turno: Turno;
  apertura: Apertura;
  limites: Limites;
  /** Minutos netos del resto de turnos de esa semana (sin el de este día). */
  minutosOtrosTurnosSemana: number;
  /** Fin del turno anterior más cercano y comienzo del siguiente (instantes), para el descanso entre jornadas. */
  finTurnoAnterior: Date | null;
  inicioTurnoSiguiente: Date | null;
}

export type EvaluacionTurno = { ok: true; netoMin: number } | { ok: false; motivos: string[] };

/** ¿Se puede guardar este turno? Devuelve TODOS los motivos por los que no (para enseñarlos en la celda). */
export function evaluarTurno(ctx: ContextoTurno): EvaluacionTurno {
  const { fecha, zona, turno, apertura, limites } = ctx;
  const motivos: string[] = [];

  if (!Number.isInteger(turno.inicio) || !Number.isInteger(turno.fin) || turno.inicio < 0 || turno.inicio >= 1440) motivos.push('La hora de entrada no es válida.');
  if (turno.fin <= turno.inicio) motivos.push('La hora de salida tiene que ser posterior a la de entrada.');
  if (turno.fin - turno.inicio > 1440) motivos.push('Un turno no puede durar más de 24 horas.');
  if (!Number.isInteger(turno.descansoMin) || turno.descansoMin < 0 || turno.descansoMin >= turno.fin - turno.inicio) motivos.push('El descanso no es válido para ese turno.');
  if (motivos.length) return { ok: false, motivos };

  const ini = instanteDe(fecha, turno.entradaHasta ?? turno.inicio, zona);
  const fin = instanteDe(fecha, turno.fin, zona);
  if (!ini) motivos.push(`Las ${horaTexto(turno.inicio)} no existen ese día (cambio de hora).`);
  if (!fin) motivos.push(`Las ${horaTexto(turno.fin)} no existen ese día (cambio de hora).`);
  if (!ini || !fin) return { ok: false, motivos };

  if (apertura.limitada) {
    const env = envolvente(apertura);
    if (!env) motivos.push('La tienda está cerrada ese día.');
    else {
      if (turno.inicio < env.abre) motivos.push(`La tienda abre a las ${horaTexto(env.abre)}.`);
      if (turno.fin > env.cierra) motivos.push(`La tienda cierra a las ${horaTexto(env.cierra)}.`);
    }
  }

  const neto = Math.round((fin.getTime() - ini.getTime()) / 60000) - turno.descansoMin;
  if (neto > limites.maxMinDia) motivos.push(`El turno suma ${horasTexto(neto)} y el máximo del convenio es ${horasTexto(limites.maxMinDia)} al día.`);
  const semana = ctx.minutosOtrosTurnosSemana + neto;
  if (semana > limites.minSemana) {
    const de = limites.fuenteSemana === 'CONTRATO' ? 'contratadas' : 'del máximo del convenio';
    motivos.push(`La semana pasaría a ${horasTexto(semana)} de ${horasTexto(limites.minSemana)} ${de}.`);
  }
  if (ctx.finTurnoAnterior) {
    const desc = Math.round((ini.getTime() - ctx.finTurnoAnterior.getTime()) / 60000);
    if (desc < limites.descansoMin) motivos.push(`Solo descansaría ${horasTexto(desc)} desde el turno anterior; el mínimo es ${horasTexto(limites.descansoMin)}.`);
  }
  if (ctx.inicioTurnoSiguiente) {
    const desc = Math.round((ctx.inicioTurnoSiguiente.getTime() - fin.getTime()) / 60000);
    if (desc < limites.descansoMin) motivos.push(`Solo descansaría ${horasTexto(desc)} antes del turno siguiente; el mínimo es ${horasTexto(limites.descansoMin)}.`);
  }
  return motivos.length ? { ok: false, motivos } : { ok: true, netoMin: neto };
}
