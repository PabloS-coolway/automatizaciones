import { Prisma } from '@prisma/client';
import { fichajesEfectivos, minutosTrabajados, type FichajeCrudo } from '../domain/fichaje';
import { aperturaDelDia } from '../domain/horario-tienda';
import { resolverLimites, type ContextoJornada } from '../domain/limites-jornada';
import { claveDiaEn, rangoDiaEn, rangoSemanaEn, sumarDias, ZONA_POR_DEFECTO } from '../domain/zona-horaria';
import { ConfigJornada, JornadaRepository } from './jornada.port';
import { TimeEntryRepository, TimeEntryRow } from './ports';

const toCrudo = (e: TimeEntryRow): FichajeCrudo => ({ id: e.id, kind: e.kind, at: e.at, correctsId: e.correctsId });
const fechaDeFila = (r: TimeEntryRow): string => claveDiaEn(r.at, r.timeZone ?? ZONA_POR_DEFECTO);

/**
 * AUTO-46 · Arma el `ContextoJornada` de un trabajador en el instante `ahora` (que puede ser el pasado, para juzgar
 * una autocorrección «en la hora corregida»): solo cuentan los fichajes anteriores o iguales a `ahora`.
 */
export async function construirContexto(
  deps: { fichajes: TimeEntryRepository; jornada: JornadaRepository },
  cfg: ConfigJornada,
  zona: string,
  ahora: Date,
  tx?: Prisma.TransactionClient,
): Promise<ContextoJornada> {
  const fecha = claveDiaEn(ahora, zona);
  const hoy = rangoDiaEn(fecha, zona);
  const semana = rangoSemanaEn(fecha, zona);
  // Ventana: desde el lunes o desde tres días antes (para la última salida), lo que sea antes.
  const desdeVentana = new Date(Math.min(semana.desde.getTime(), rangoDiaEn(sumarDias(fecha, -3), zona).desde.getTime()));
  const filas = (await deps.fichajes.listBetween(cfg.employeeId, desdeVentana, new Date(ahora.getTime() + 1), tx)).filter((r) => r.at <= ahora);

  const porDia = new Map<string, TimeEntryRow[]>();
  for (const r of filas) {
    const k = fechaDeFila(r);
    const arr = porDia.get(k) ?? [];
    arr.push(r);
    porDia.set(k, arr);
  }

  const efectivosHoy = fichajesEfectivos((porDia.get(fecha) ?? []).map(toCrudo));
  const minutosHoy = minutosTrabajados(efectivosHoy, ahora);
  let minutosSemana = 0;
  for (const [k, delDia] of porDia) {
    if (k < semana.lunes || k > fecha) continue;
    const ef = fichajesEfectivos(delDia.map(toCrudo));
    const hasta = k === fecha ? ahora : ef.reduce((m, f) => (f.at > m ? f.at : m), ef[0]?.at ?? ahora);
    minutosSemana += minutosTrabajados(ef, hasta);
  }

  // Última salida efectiva antes de hoy (para el descanso mínimo entre jornadas).
  const anteriores = fichajesEfectivos(filas.filter((r) => r.at < hoy.desde).map(toCrudo)).filter((f) => f.kind === 'OUT');
  const ultimaSalida = anteriores.length ? anteriores.reduce((m, f) => (f.at > m ? f.at : m), anteriores[0].at) : null;

  const [turnos, excepcion, entradaApertura] = await Promise.all([
    deps.jornada.turnos(cfg.employeeId, fecha, fecha),
    deps.jornada.excepcion(cfg.employeeId, fecha),
    cfg.centerId != null ? deps.jornada.apertura(cfg.centerId, fecha) : Promise.resolve(null),
  ]);
  const turno = turnos[0] ?? null;

  return {
    zona,
    fecha,
    // AUTO-49 · Se conserva la franja de entrada flexible (sin ella, mensajes y horas del turno salían mal).
    turno: turno ? { inicio: turno.inicio, fin: turno.fin, descansoMin: turno.descansoMin, ...(turno.entradaHasta != null ? { entradaHasta: turno.entradaHasta } : {}) } : null,
    apertura: entradaApertura ? aperturaDelDia({ fecha, ...entradaApertura }) : { limitada: false },
    limites: resolverLimites(cfg.convenio, cfg.weeklyMinutes),
    excepcion,
    minutosHoy,
    minutosSemana,
    hayFichajesHoy: efectivosHoy.length > 0,
    ultimaSalida,
  };
}
