import type {
  CondicionDto,
  ImportConveniosResultDto,
  CenterDto,
  RrhhCatalogosDto,
  EmpleadoPermisosDto,
  ImportFichasResultDto,
  CompanyDto,
  ZoneDto,
  ConvenioDto,
  CategoriaDto,
  ContractTypeDto,
  SeccionDto,
  CreateCompanyDto,
  UpdateCompanyDto,
  CreateZoneDto,
  UpdateZoneDto,
  CreateConvenioDto,
  UpdateConvenioDto,
  CreateCategoriaDto,
  UpdateCategoriaDto,
  CreateContractTypeDto,
  UpdateContractTypeDto,
  CreateSeccionDto,
  UpdateSeccionDto,
  ConvenioPermisoDto,
  SetConvenioPermisosDto,
  CreateCenterDto,
  CreateDepartmentDto,
  AbsenceDto,
  AbsenceTypeDto,
  CalendarioAusenciasDto,
  CorreccionFichajeDto,
  CreateAbsenceTypeDto,
  CreateEmployeeDto,
  DepartmentDto,
  DiaDetalleFichajeDto,
  EmployeeDto,
  FicharDto,
  CumpleDto,
  HolidayDto,
  CreateHolidayDto,
  CreateHolidaysBulkDto,
  HolidaysBulkResultDto,
  OrgEmployeeDto,
  UsuarioSinFichaDto,
  HistoricoFichajeDto,
  JornadaHoyDto,
  NotificacionDto,
  PanelFichajeDto,
  ResumenMesDto,
  RrhhActivityListDto,
  RrhhMeDto,
  SaldoVacacionesDto,
  SolicitarAusenciaDto,
  UpdateAbsenceTypeDto,
  UpdateCenterDto,
  UpdateDepartmentDto,
  UpdateEmployeeDto,
} from '@yorga/contracts';
import { apiFetch, errorMessage } from './api-client';

/** Adapter: módulo RRHH contra la API HTTP (REQ-008 · Fase 0). */
export class HttpRrhhGateway {
  /** Contexto RRHH del usuario que ha entrado (si es empleado y con qué rol). */
  async me(): Promise<RrhhMeDto> {
    const res = await apiFetch('/rrhh/me');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar tu ficha de RRHH.'));
    return res.json();
  }

  /** La plantilla que el usuario puede ver (según su rol y su rama del organigrama). */
  async listEmpleados(): Promise<EmployeeDto[]> {
    const res = await apiFetch('/rrhh/empleados');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar la plantilla.'));
    return res.json();
  }

  /** Organigrama público: toda la plantilla activa (para que cualquiera vea la estructura). */
  async organigrama(): Promise<OrgEmployeeDto[]> {
    const res = await apiFetch('/rrhh/organigrama');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar el organigrama.'));
    return res.json();
  }

  /** Próximos cumpleaños del equipo (para la home). */
  async cumpleanos(): Promise<CumpleDto[]> {
    const res = await apiFetch('/rrhh/cumpleanos');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los cumpleaños.'));
    return res.json();
  }

  /** Usuarios del login sin ficha de empleado (candidatos a dar de alta). */
  async usuariosSinFicha(): Promise<UsuarioSinFichaDto[]> {
    const res = await apiFetch('/rrhh/usuarios-sin-ficha');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los usuarios sin ficha.'));
    return res.json();
  }

  async crearEmpleado(input: CreateEmployeeDto): Promise<EmployeeDto> {
    const res = await apiFetch('/rrhh/empleados', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo dar de alta el empleado.'));
    return res.json();
  }

  async editarEmpleado(id: number, input: UpdateEmployeeDto): Promise<EmployeeDto> {
    const res = await apiFetch(`/rrhh/empleados/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo guardar la ficha.'));
    return res.json();
  }

  async darDeBaja(id: number): Promise<EmployeeDto> {
    const res = await apiFetch(`/rrhh/empleados/${id}/baja`, { method: 'POST' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo dar de baja al empleado.'));
    return res.json();
  }

  async reactivar(id: number): Promise<EmployeeDto> {
    const res = await apiFetch(`/rrhh/empleados/${id}/reactivar`, { method: 'POST' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo reactivar al empleado.'));
    return res.json();
  }

  // ---- Estructura: centros (multimarca) y departamentos ----

  async listCentros(): Promise<CenterDto[]> {
    const res = await apiFetch('/rrhh/centros');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los centros.'));
    return res.json();
  }

  // REQ-012 · importar fichas de RRHH desde el Excel agrupado de Ángeles (multipart).
  async importarFichas(file: File): Promise<ImportFichasResultDto> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiFetch('/rrhh/import-fichas', { method: 'POST', body: fd });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo importar el Excel de fichas.'));
    return res.json();
  }

  // AUTO-50 · catálogo de convenios (CONVENIOS.xlsx de nóminas).
  async importarConvenios(file: File): Promise<ImportConveniosResultDto> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiFetch('/rrhh/import-convenios', { method: 'POST', body: fd });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo importar el catálogo de convenios.'));
    return res.json();
  }

  // AUTO-50 · historial de condiciones de una ficha (categoría, % de jornada, convenio, centro, situación, contrato).
  async condiciones(employeeId: number): Promise<CondicionDto[]> {
    const res = await apiFetch(`/rrhh/empleados/${employeeId}/condiciones`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar el historial de condiciones.'));
    return res.json();
  }

  // REQ-012 · catálogos maestros para los selects de la ficha (empresas/categorías/contratos/secciones).
  async catalogos(): Promise<RrhhCatalogosDto> {
    const res = await apiFetch('/rrhh/catalogos');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los catálogos.'));
    return res.json();
  }

  // REQ-012 · permisos efectivos de un empleado (zona → convenio → permisos, con fallback global).
  async permisosEmpleado(id: number): Promise<EmpleadoPermisosDto> {
    const res = await apiFetch(`/rrhh/empleados/${id}/permisos`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los permisos del empleado.'));
    return res.json();
  }

  async crearCentro(input: CreateCenterDto): Promise<CenterDto> {
    const res = await apiFetch('/rrhh/centros', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear el centro.'));
    return res.json();
  }

  async editarCentro(id: number, input: UpdateCenterDto): Promise<CenterDto> {
    const res = await apiFetch(`/rrhh/centros/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo guardar el centro.'));
    return res.json();
  }

  async borrarCentro(id: number): Promise<void> {
    const res = await apiFetch(`/rrhh/centros/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar el centro.'));
  }

  async listDepartamentos(): Promise<DepartmentDto[]> {
    const res = await apiFetch('/rrhh/departamentos');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los departamentos.'));
    return res.json();
  }

  async crearDepartamento(input: CreateDepartmentDto): Promise<DepartmentDto> {
    const res = await apiFetch('/rrhh/departamentos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear el departamento.'));
    return res.json();
  }

  async editarDepartamento(id: number, input: UpdateDepartmentDto): Promise<DepartmentDto> {
    const res = await apiFetch(`/rrhh/departamentos/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo guardar el departamento.'));
    return res.json();
  }

  async borrarDepartamento(id: number): Promise<void> {
    const res = await apiFetch(`/rrhh/departamentos/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar el departamento.'));
  }

  // ---- REQ-012 · Bloque 3 · Gestión maestra (empresas, zonas, convenios, permisos, catálogos) ----

  async listEmpresas(): Promise<CompanyDto[]> {
    const res = await apiFetch('/rrhh/maestros/empresas');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar las empresas.'));
    return res.json();
  }

  async crearEmpresa(input: CreateCompanyDto): Promise<CompanyDto> {
    const res = await apiFetch('/rrhh/maestros/empresas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear la empresa.'));
    return res.json();
  }

  async editarEmpresa(id: number, input: UpdateCompanyDto): Promise<CompanyDto> {
    const res = await apiFetch(`/rrhh/maestros/empresas/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo guardar la empresa.'));
    return res.json();
  }

  async borrarEmpresa(id: number): Promise<void> {
    const res = await apiFetch(`/rrhh/maestros/empresas/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar la empresa.'));
  }

  async listZonas(): Promise<ZoneDto[]> {
    const res = await apiFetch('/rrhh/maestros/zonas');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar las zonas.'));
    return res.json();
  }

  async crearZona(input: CreateZoneDto): Promise<ZoneDto> {
    const res = await apiFetch('/rrhh/maestros/zonas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear la zona.'));
    return res.json();
  }

  async editarZona(id: number, input: UpdateZoneDto): Promise<ZoneDto> {
    const res = await apiFetch(`/rrhh/maestros/zonas/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo guardar la zona.'));
    return res.json();
  }

  async borrarZona(id: number): Promise<void> {
    const res = await apiFetch(`/rrhh/maestros/zonas/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar la zona.'));
  }

  async listConvenios(): Promise<ConvenioDto[]> {
    const res = await apiFetch('/rrhh/maestros/convenios');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los convenios.'));
    return res.json();
  }

  async crearConvenio(input: CreateConvenioDto): Promise<ConvenioDto> {
    const res = await apiFetch('/rrhh/maestros/convenios', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear el convenio.'));
    return res.json();
  }

  async editarConvenio(id: number, input: UpdateConvenioDto): Promise<ConvenioDto> {
    const res = await apiFetch(`/rrhh/maestros/convenios/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo guardar el convenio.'));
    return res.json();
  }

  async borrarConvenio(id: number): Promise<void> {
    const res = await apiFetch(`/rrhh/maestros/convenios/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar el convenio.'));
  }

  /** Permisos que concede un convenio (el set actual, para el editor convenio→permisos). */
  async permisosConvenio(id: number): Promise<ConvenioPermisoDto[]> {
    const res = await apiFetch(`/rrhh/maestros/convenios/${id}/permisos`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los permisos del convenio.'));
    return res.json();
  }

  /** Reemplaza el set completo de permisos de un convenio (idempotente). */
  async setPermisosConvenio(id: number, input: SetConvenioPermisosDto): Promise<ConvenioPermisoDto[]> {
    const res = await apiFetch(`/rrhh/maestros/convenios/${id}/permisos`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron guardar los permisos del convenio.'));
    return res.json();
  }

  /** Todos los tipos de ausencia (activos e inactivos) para poblar el editor de permisos. */
  async tiposAusenciaMaestros(): Promise<AbsenceTypeDto[]> {
    const res = await apiFetch('/rrhh/maestros/tipos-ausencia');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los tipos de ausencia.'));
    return res.json();
  }

  async listCategorias(): Promise<CategoriaDto[]> {
    const res = await apiFetch('/rrhh/maestros/categorias');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar las categorías.'));
    return res.json();
  }

  async crearCategoria(input: CreateCategoriaDto): Promise<CategoriaDto> {
    const res = await apiFetch('/rrhh/maestros/categorias', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear la categoría.'));
    return res.json();
  }

  async editarCategoria(id: number, input: UpdateCategoriaDto): Promise<CategoriaDto> {
    const res = await apiFetch(`/rrhh/maestros/categorias/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo guardar la categoría.'));
    return res.json();
  }

  async borrarCategoria(id: number): Promise<void> {
    const res = await apiFetch(`/rrhh/maestros/categorias/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar la categoría.'));
  }

  async listContratos(): Promise<ContractTypeDto[]> {
    const res = await apiFetch('/rrhh/maestros/contratos');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los tipos de contrato.'));
    return res.json();
  }

  async crearContrato(input: CreateContractTypeDto): Promise<ContractTypeDto> {
    const res = await apiFetch('/rrhh/maestros/contratos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear el tipo de contrato.'));
    return res.json();
  }

  async editarContrato(id: number, input: UpdateContractTypeDto): Promise<ContractTypeDto> {
    const res = await apiFetch(`/rrhh/maestros/contratos/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo guardar el tipo de contrato.'));
    return res.json();
  }

  async borrarContrato(id: number): Promise<void> {
    const res = await apiFetch(`/rrhh/maestros/contratos/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar el tipo de contrato.'));
  }

  async listSecciones(): Promise<SeccionDto[]> {
    const res = await apiFetch('/rrhh/maestros/secciones');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar las secciones.'));
    return res.json();
  }

  async crearSeccion(input: CreateSeccionDto): Promise<SeccionDto> {
    const res = await apiFetch('/rrhh/maestros/secciones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear la sección.'));
    return res.json();
  }

  async editarSeccion(id: number, input: UpdateSeccionDto): Promise<SeccionDto> {
    const res = await apiFetch(`/rrhh/maestros/secciones/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo guardar la sección.'));
    return res.json();
  }

  async borrarSeccion(id: number): Promise<void> {
    const res = await apiFetch(`/rrhh/maestros/secciones/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar la sección.'));
  }

  // ---- Fichajes ----

  async jornadaHoy(): Promise<JornadaHoyDto> {
    const res = await apiFetch('/rrhh/fichajes/hoy');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar tu jornada de hoy.'));
    return res.json();
  }

  async fichar(input: FicharDto): Promise<JornadaHoyDto> {
    const res = await apiFetch('/rrhh/fichajes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo registrar el fichaje.'));
    return res.json();
  }

  /** Cierra la jornada de hoy con la jornada teórica (red de seguridad para el fichaje olvidado). */
  async cerrarConJornada(): Promise<JornadaHoyDto> {
    const res = await apiFetch('/rrhh/fichajes/cerrar-jornada', { method: 'POST' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cerrar la jornada.'));
    return res.json();
  }

  async miHistorico(desde?: string, hasta?: string): Promise<HistoricoFichajeDto> {
    const qs = new URLSearchParams();
    if (desde) qs.set('desde', desde);
    if (hasta) qs.set('hasta', hasta);
    const res = await apiFetch(`/rrhh/fichajes/historico${qs.toString() ? `?${qs}` : ''}`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar tu histórico.'));
    return res.json();
  }

  async panelFichajes(): Promise<PanelFichajeDto> {
    const res = await apiFetch('/rrhh/fichajes/panel');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar el cuadro de mando.'));
    return res.json();
  }

  async diaEmpleado(id: number, fecha: string): Promise<DiaDetalleFichajeDto> {
    const res = await apiFetch(`/rrhh/empleados/${id}/fichajes/dia?fecha=${fecha}`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar el día.'));
    return res.json();
  }

  async corregirFichaje(id: number, input: CorreccionFichajeDto): Promise<DiaDetalleFichajeDto> {
    const res = await apiFetch(`/rrhh/empleados/${id}/fichajes/correccion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo aplicar la corrección.'));
    return res.json();
  }

  // ---- Mi jornada (mensual + auto-edición del propio empleado) ----

  async resumenMes(year: number, month: number): Promise<ResumenMesDto> {
    const res = await apiFetch(`/rrhh/fichajes/resumen-mes?year=${year}&month=${month}`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar el mes.'));
    return res.json();
  }

  async miDia(fecha: string): Promise<DiaDetalleFichajeDto> {
    const res = await apiFetch(`/rrhh/fichajes/mi-dia?fecha=${fecha}`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar el día.'));
    return res.json();
  }

  async miCorreccion(input: CorreccionFichajeDto): Promise<DiaDetalleFichajeDto> {
    const res = await apiFetch('/rrhh/fichajes/mi-correccion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo aplicar la corrección.'));
    return res.json();
  }

  // ---- Ausencias ----

  async listTiposAusencia(): Promise<AbsenceTypeDto[]> {
    const res = await apiFetch('/rrhh/ausencias/tipos');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los tipos de ausencia.'));
    return res.json();
  }

  async crearTipoAusencia(input: CreateAbsenceTypeDto): Promise<AbsenceTypeDto> {
    const res = await apiFetch('/rrhh/ausencias/tipos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear el tipo.'));
    return res.json();
  }

  async editarTipoAusencia(id: number, input: UpdateAbsenceTypeDto): Promise<AbsenceTypeDto> {
    const res = await apiFetch(`/rrhh/ausencias/tipos/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo guardar el tipo.'));
    return res.json();
  }

  async borrarTipoAusencia(id: number): Promise<void> {
    const res = await apiFetch(`/rrhh/ausencias/tipos/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar el tipo.'));
  }

  async misAusencias(): Promise<AbsenceDto[]> {
    const res = await apiFetch('/rrhh/ausencias/mias');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar tus ausencias.'));
    return res.json();
  }

  async solicitarAusencia(input: SolicitarAusenciaDto): Promise<AbsenceDto> {
    const res = await apiFetch('/rrhh/ausencias', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo solicitar la ausencia.'));
    return res.json();
  }

  async ausenciasPendientes(): Promise<AbsenceDto[]> {
    const res = await apiFetch('/rrhh/ausencias/pendientes');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar las solicitudes pendientes.'));
    return res.json();
  }

  async subirJustificante(id: number, file: File): Promise<AbsenceDto> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiFetch(`/rrhh/ausencias/${id}/justificante`, { method: 'POST', body: fd });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo subir el justificante.'));
    return res.json();
  }

  /** Descarga el justificante (dato sensible: pasa por la API con auth) y lo abre como fichero. */
  async descargarJustificante(id: number, nombre: string): Promise<void> {
    const res = await apiFetch(`/rrhh/ausencias/${id}/justificante`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo descargar el justificante.'));
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  }

  /**
   * AUTO-51 · Descarga el registro horario legal (CSV) de un periodo. Sin ámbito, el propio; `empleado`, `centro` o
   * `empresa` con su id según lo que te toque ver. Devuelve el nombre del fichero que puso la API.
   */
  async descargarRegistro(p: { desde: string; hasta: string; ambito?: 'empleado' | 'centro' | 'empresa' | 'sociedad'; id?: number; cif?: string }): Promise<string> {
    const q = new URLSearchParams({ desde: p.desde, hasta: p.hasta });
    if (p.ambito) q.set('ambito', p.ambito);
    if (p.cif) q.set('cif', p.cif);
    if (p.id != null) q.set('id', String(p.id));
    const res = await apiFetch(`/rrhh/registro/export?${q.toString()}`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo descargar el registro horario.'));
    const nombre = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `registro-horario_${p.desde}_${p.hasta}.csv`;
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
    return nombre;
  }

  /** Cancela (borrado lógico) una solicitud: PENDING el propio empleado o admin; APROBADA solo admin. */
  async anularAusencia(id: number): Promise<AbsenceDto> {
    const res = await apiFetch(`/rrhh/ausencias/${id}/anular`, { method: 'POST' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cancelar la solicitud.'));
    return res.json();
  }

  async decidirAusencia(id: number, aprobar: boolean, note?: string): Promise<AbsenceDto> {
    const res = await apiFetch(`/rrhh/ausencias/${id}/${aprobar ? 'aprobar' : 'rechazar'}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo decidir la solicitud.'));
    return res.json();
  }

  async miSaldo(): Promise<SaldoVacacionesDto> {
    const res = await apiFetch('/rrhh/ausencias/saldo');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar tu saldo.'));
    return res.json();
  }

  async calendarioAusencias(desde: string, hasta: string): Promise<CalendarioAusenciasDto> {
    const res = await apiFetch(`/rrhh/ausencias/calendario?desde=${desde}&hasta=${hasta}`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar el calendario.'));
    return res.json();
  }

  // ---- Festivos ----

  async listFestivos(year: number, centerId?: number | null): Promise<HolidayDto[]> {
    const qs = new URLSearchParams({ year: String(year) });
    if (centerId != null) qs.set('centerId', String(centerId));
    const res = await apiFetch(`/rrhh/festivos?${qs}`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los festivos.'));
    return res.json();
  }

  async crearFestivo(input: CreateHolidayDto): Promise<HolidayDto> {
    const res = await apiFetch('/rrhh/festivos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear el festivo.'));
    return res.json();
  }

  async crearFestivosBulk(input: CreateHolidaysBulkDto): Promise<HolidaysBulkResultDto> {
    const res = await apiFetch('/rrhh/festivos/bulk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los festivos.'));
    return res.json();
  }

  async borrarFestivo(id: number): Promise<void> {
    const res = await apiFetch(`/rrhh/festivos/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar el festivo.'));
  }

  async actividadRrhh(page: number, entity?: string): Promise<RrhhActivityListDto> {
    const qs = new URLSearchParams({ page: String(page), pageSize: '50' });
    if (entity) qs.set('entity', entity);
    const res = await apiFetch(`/rrhh/actividad?${qs}`);
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar la actividad.'));
    return res.json();
  }

  // ---- Avisos in-app ----

  async notificaciones(): Promise<NotificacionDto[]> {
    const res = await apiFetch('/rrhh/notificaciones');
    if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar los avisos.'));
    return res.json();
  }

  async avisosNoLeidos(): Promise<number> {
    const res = await apiFetch('/rrhh/notificaciones/no-leidas');
    if (!res.ok) return 0;
    return (await res.json()).count;
  }

  async leerAviso(id: number): Promise<void> {
    await apiFetch(`/rrhh/notificaciones/${id}/leer`, { method: 'POST' });
  }

  async leerTodosAvisos(): Promise<void> {
    await apiFetch('/rrhh/notificaciones/leer-todas', { method: 'POST' });
  }
}
