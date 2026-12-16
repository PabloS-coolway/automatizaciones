import type { EmployeeRow, MaestrosRepository, TimeEntryRepository, TimeEntryRow } from '../src/rrhh/application/ports';
import { RegistroLegalService, RegistroPermisoError, validarPeriodo } from '../src/rrhh/application/registro-legal.service';
import type { RrhhActivityRecord, RrhhActivityRecorder } from '../src/rrhh/application/rrhh-activity.port';
import { RrhhError, type RrhhService } from '../src/rrhh/application/rrhh.service';
import { empleadosVisibles } from '../src/rrhh/domain/rrhh-org';

// AUTO-51 · Quién exporta qué, el DNI, el periodo y la traza de la exportación.

function emp(id: number, over: Partial<EmployeeRow> = {}): EmployeeRow {
  return {
    id,
    userId: id,
    fullName: `PERSONA ${id}`,
    email: `p${id}@yorga.test`,
    position: null,
    rrhhRole: 'EMPLEADO',
    managerId: null,
    active: true,
    department: null,
    departmentId: null,
    center: 'TIENDA A',
    centerId: 10,
    brand: 'COOLWAY',
    weeklyMinutes: 2400,
    annualLeaveDays: null,
    birthDate: null,
    hideBirthday: false,
    fichajeDesde: null,
    company: 'SOCIEDAD UNO',
    companyId: 1,
    employeeCode: String(id),
    dni: `0000000${id}X`,
    categoria: 'DEPENDIENT',
    categoriaId: null,
    contrato: null,
    contractTypeId: null,
    seccion: null,
    seccionId: null,
    fechaAntiguedad: '2020-01-01',
    ...over,
  };
}

// Organigrama: 1 RRHH; 2 encargado de 3; 4 en otra tienda sin encargado; 5 de baja en la tienda A (de 2).
const PLANTILLA = [
  emp(1, { rrhhRole: 'RRHH', center: null, centerId: null, department: 'RRHH' }),
  emp(2, { rrhhRole: 'MANAGER' }),
  emp(3, { managerId: 2 }),
  emp(4, { center: 'TIENDA B', centerId: 20, companyId: 2, company: 'SOCIEDAD DOS' }),
  emp(5, { managerId: 2, active: false }),
];

function fichaje(employeeId: number, kind: string, iso: string): TimeEntryRow {
  return { id: Math.floor(Math.random() * 1e9), employeeId, kind, at: new Date(iso), source: 'MOBILE', note: null, actorEmail: null, correctsId: null, latitude: null, longitude: null, accuracy: null, timeZone: 'Europe/Madrid' };
}

function montar() {
  const actividad: RrhhActivityRecord[] = [];
  const rrhh = {
    listVisible: async (actor: EmployeeRow) => {
      const vis = empleadosVisibles(actor, PLANTILLA.map((e) => ({ id: e.id, managerId: e.managerId })));
      return PLANTILLA.filter((e) => vis.has(e.id));
    },
  } as unknown as RrhhService;
  const pedidos: number[][] = [];
  const fichajes = {
    listBetweenMany: async (ids: number[]) => {
      pedidos.push(ids);
      return ids.flatMap((id) => [fichaje(id, 'IN', '2026-12-02T08:00:00Z'), fichaje(id, 'OUT', '2026-12-02T16:00:00Z')]);
    },
  } as unknown as TimeEntryRepository;
  const maestros = { listCompanies: async () => [{ id: 1, code: '105', name: 'SOCIEDAD UNO', employees: 4 }, { id: 2, code: '12', name: 'SOCIEDAD DOS', employees: 1 }] } as unknown as MaestrosRepository;
  const recorder: RrhhActivityRecorder = { record: async (r: RrhhActivityRecord) => void actividad.push(r) } as RrhhActivityRecorder;
  return { svc: new RegistroLegalService(rrhh, fichajes, maestros, recorder), actividad, pedidos };
}

const actor = (id: number) => PLANTILLA.find((e) => e.id === id) as EmployeeRow;
const PERIODO = { desde: '2026-12-01', hasta: '2026-12-31' };
const lineas = (csv: string) => csv.replace(/^﻿/, '').trim().split('\r\n');

describe('RegistroLegalService · permisos (criterio 6)', () => {
  it('RRHH exporta una sociedad entera, con DNI y código de sociedad', async () => {
    const { svc } = montar();
    const r = await svc.exportar(actor(1), { ...PERIODO, ambito: 'empresa', id: 1 });
    const [, ...filas] = lineas(r.csv);
    expect(r.trabajadores).toBe(4); // 1, 2, 3 y la baja 5: el registro de quien ya no está también se enseña
    expect(filas.every((f) => f.startsWith('105;SOCIEDAD UNO;'))).toBe(true);
    expect(filas[0].split(';')[4]).toMatch(/^0000000\dX$/);
  });

  it('un encargado exporta su tienda: solo su rama y sin DNI', async () => {
    const { svc, pedidos } = montar();
    const r = await svc.exportar(actor(2), { ...PERIODO, ambito: 'centro', id: 10 });
    expect(pedidos[0].sort()).toEqual([2, 3, 5]);
    expect(lineas(r.csv).slice(1).every((f) => f.split(';')[4] === '')).toBe(true);
  });

  it('un encargado no puede pedir a alguien fuera de su rama', async () => {
    const { svc } = montar();
    await expect(svc.exportar(actor(2), { ...PERIODO, ambito: 'empleado', id: 4 })).rejects.toBeInstanceOf(RegistroPermisoError);
  });

  it('un trabajador descarga lo suyo (por defecto) sin DNI, y no lo de otro ni su tienda', async () => {
    const { svc } = montar();
    const r = await svc.exportar(actor(3), PERIODO);
    expect(r.trabajadores).toBe(1);
    expect(lineas(r.csv)[1].split(';')[4]).toBe('');
    await expect(svc.exportar(actor(3), { ...PERIODO, ambito: 'empleado', id: 2 })).rejects.toBeInstanceOf(RegistroPermisoError);
    await expect(svc.exportar(actor(3), { ...PERIODO, ambito: 'centro', id: 10 })).rejects.toBeInstanceOf(RegistroPermisoError);
  });

  it('un ámbito sin nadie visible es un 400 con el motivo', async () => {
    const { svc } = montar();
    await expect(svc.exportar(actor(2), { ...PERIODO, ambito: 'centro', id: 20 })).rejects.toThrow('No hay trabajadores de tu equipo en ese centro');
  });
});

describe('RegistroLegalService · periodo (criterio 7) y traza (criterio 8)', () => {
  it('rechaza fechas inválidas, desordenadas o más de 366 días', () => {
    expect(() => validarPeriodo('2026-13-01', '2026-12-31')).toThrow(RrhhError);
    expect(() => validarPeriodo('2026-12-31', '2026-12-01')).toThrow('posterior');
    expect(() => validarPeriodo('2025-01-01', '2026-01-02')).toThrow('Como mucho 366 días');
    expect(validarPeriodo('2024-01-01', '2024-12-31')).toEqual({ desde: '2024-01-01', hasta: '2024-12-31' });
  });

  it('rechaza un ámbito desconocido', async () => {
    const { svc } = montar();
    await expect(svc.exportar(actor(1), { ...PERIODO, ambito: 'marca', id: 1 })).rejects.toThrow('Ámbito inválido');
  });

  it('cada exportación queda en la actividad de RRHH, sin el contenido', async () => {
    const { svc, actividad } = montar();
    await svc.exportar(actor(1), { ...PERIODO, ambito: 'centro', id: 10 });
    expect(actividad).toHaveLength(1);
    expect(actividad[0]).toMatchObject({ actorEmail: 'p1@yorga.test', action: 'EXPORT', entity: 'REGISTRO_HORARIO', entityId: 'centro:10' });
    expect(actividad[0].after).toMatchObject({ desde: '2026-12-01', hasta: '2026-12-31', trabajadores: 3, conDni: true });
    expect(JSON.stringify(actividad[0])).not.toContain('0000000');
  });

  it('el fichero se llama con el ámbito y el periodo', async () => {
    const { svc } = montar();
    const r = await svc.exportar(actor(1), { ...PERIODO, ambito: 'empleado', id: 3 });
    expect(r.nombreFichero).toBe('registro-horario_empleado-3_2026-12-01_2026-12-31.csv');
  });
});
