import type {
  CambioZonaResultadoDto,
  CopiarSemanaResultadoDto,
  CuadranteDto,
  ExcepcionAperturaDto,
  GuardarTurnoResultadoDto,
  DiaHabitualDto,
  HorarioHabitualDto,
  HorarioTiendaDto,
  LimitesConvenioDto,
  TabletCreadaDto,
  TabletDto,
  TramoDto,
} from '@yorga/contracts';
import { apiFetch, errorMessage } from './api-client';

const rutaHabitual = (d: { employeeId: number } | { departmentId: number }) =>
  'employeeId' in d ? `/rrhh/empleados/${d.employeeId}/horario-habitual` : `/rrhh/departamentos/${d.departmentId}/horario-habitual`;
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

async function leer<T>(res: Response, fallo: string): Promise<T> {
  if (!res.ok) throw new Error(await errorMessage(res, fallo));
  return res.status === 204 ? (undefined as T) : res.json();
}

/** AUTO-46 · Adapter del panel de control de jornada (horarios de tienda, convenio, cuadrante, tablets, PIN). */
export class HttpJornadaGateway {
  // ---- Tienda ----
  async horario(centerId: number): Promise<HorarioTiendaDto> {
    return leer(await apiFetch(`/rrhh/tiendas/${centerId}/horario`), 'No se pudo cargar el horario de la tienda.');
  }
  async guardarHorario(centerId: number, semanal: { diaSemana: number; tramos: TramoDto[] }[]): Promise<HorarioTiendaDto> {
    return leer(await apiFetch(`/rrhh/tiendas/${centerId}/horario`, json('PUT', { semanal })), 'No se pudo guardar el horario.');
  }
  async cambiarZona(centerId: number, timeZone: string, desde: string): Promise<CambioZonaResultadoDto> {
    return leer(await apiFetch(`/rrhh/tiendas/${centerId}/zona`, json('POST', { timeZone, desde })), 'No se pudo cambiar la zona horaria.');
  }
  async guardarExcepcion(centerId: number, e: ExcepcionAperturaDto): Promise<HorarioTiendaDto> {
    return leer(await apiFetch(`/rrhh/tiendas/${centerId}/excepciones`, json('PUT', e)), 'No se pudo guardar la excepción.');
  }
  async borrarExcepcion(centerId: number, fecha: string): Promise<HorarioTiendaDto> {
    return leer(await apiFetch(`/rrhh/tiendas/${centerId}/excepciones/${fecha}`, { method: 'DELETE' }), 'No se pudo quitar la excepción.');
  }
  async controlTienda(centerId: number, activo: boolean): Promise<{ sinTurnosEstaSemana: string[] }> {
    return leer(await apiFetch(`/rrhh/tiendas/${centerId}/control`, json('PUT', { activo })), 'No se pudo cambiar el control de jornada.');
  }

  // ---- Persona ----
  async controlPersona(employeeId: number, activo: boolean | null): Promise<{ sinTurnosEstaSemana: string[] }> {
    return leer(await apiFetch(`/rrhh/empleados/${employeeId}/control`, json('PUT', { activo })), 'No se pudo cambiar el control de jornada.');
  }
  async asignarPin(employeeId: number, pin: string): Promise<void> {
    return leer(await apiFetch(`/rrhh/empleados/${employeeId}/pin`, json('PUT', { pin })), 'No se pudo asignar el PIN.');
  }

  // ---- Convenio ----
  async limites(convenioId: number): Promise<LimitesConvenioDto & { nombre: string }> {
    return leer(await apiFetch(`/rrhh/convenios/${convenioId}/limites`), 'No se pudieron cargar los límites.');
  }
  async guardarLimites(convenioId: number, l: LimitesConvenioDto): Promise<LimitesConvenioDto & { nombre: string }> {
    return leer(await apiFetch(`/rrhh/convenios/${convenioId}/limites`, json('PUT', l)), 'No se pudieron guardar los límites.');
  }

  // ---- Cuadrante ----
  async cuadrante(lunes: string, centerId?: number): Promise<CuadranteDto> {
    const q = new URLSearchParams({ lunes });
    if (centerId != null) q.set('centro', String(centerId));
    return leer(await apiFetch(`/rrhh/cuadrante?${q}`), 'No se pudo cargar el cuadrante.');
  }
  async guardarTurno(employeeId: number, fecha: string, turno: { inicio: number; fin: number; descansoMin: number } | null): Promise<GuardarTurnoResultadoDto> {
    return leer(await apiFetch('/rrhh/cuadrante/turno', json('PUT', { employeeId, fecha, turno })), 'No se pudo guardar el turno.');
  }
  // AUTO-49 · Horario habitual de una persona o departamento.
  async horarioHabitual(dueno: { employeeId: number } | { departmentId: number }): Promise<HorarioHabitualDto> {
    return leer(await apiFetch(rutaHabitual(dueno)), 'No se pudo cargar el horario habitual.');
  }
  async guardarHorarioHabitual(dueno: { employeeId: number } | { departmentId: number }, dias: DiaHabitualDto[]): Promise<HorarioHabitualDto> {
    return leer(await apiFetch(rutaHabitual(dueno), json('PUT', { dias })), 'No se pudo guardar el horario habitual.');
  }
  async copiarSemana(lunesOrigen: string, employeeIds?: number[]): Promise<CopiarSemanaResultadoDto> {
    return leer(await apiFetch('/rrhh/cuadrante/copiar', json('POST', { lunesOrigen, employeeIds })), 'No se pudo copiar la semana.');
  }
  async abrirExcepcion(employeeId: number, fecha: string, motivo: string): Promise<void> {
    return leer(await apiFetch('/rrhh/excepciones-jornada', json('POST', { employeeId, fecha, motivo })), 'No se pudo abrir la excepción.');
  }

  // ---- Tablets ----
  async tablets(): Promise<TabletDto[]> {
    return leer(await apiFetch('/rrhh/tablets'), 'No se pudieron cargar las tablets.');
  }
  async crearTablet(centerId: number, nombre: string): Promise<TabletCreadaDto> {
    return leer(await apiFetch('/rrhh/tablets', json('POST', { centerId, nombre })), 'No se pudo activar la tablet.');
  }
  async desactivarTablet(id: number): Promise<TabletDto> {
    return leer(await apiFetch(`/rrhh/tablets/${id}/desactivar`, { method: 'POST' }), 'No se pudo desactivar la tablet.');
  }
}
