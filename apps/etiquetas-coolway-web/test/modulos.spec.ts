import { FEATURES, type Feature } from '@yorga/contracts';
import {
  APPS_GRUPO,
  appsVisibles,
  entradaDirecta,
  entradaModulo,
  MODULOS,
  moduloDeRuta,
  modulosVisibles,
  pantallasVisibles,
  type Acceso,
} from '../src/domain/modulos';

const con = (features: readonly Feature[], esEmpleado: boolean): Acceso => ({
  hasFeature: (f) => features.includes(f),
  esEmpleado,
});

const ADMIN = con(FEATURES, true);
const SILVIA = con(['etiquetas.ver', 'maestro.ver'], false); // operadora, sin ficha
const EMPLEADO = con([], true); // dependienta que solo ficha

describe('AUTO-81 · portada por módulos', () => {
  it('el administrador ve los tres módulos y las seis apps', () => {
    expect(modulosVisibles(ADMIN).map((m) => m.key)).toEqual(['etiquetas', 'rrhh', 'administracion']);
    expect(appsVisibles(ADMIN)).toHaveLength(6);
    expect(entradaDirecta(ADMIN)).toBeNull();
  });

  it('Silvia (operadora sin ficha) no ve RRHH ni Administración, y entra directa a Etiquetas', () => {
    expect(modulosVisibles(SILVIA).map((m) => m.key)).toEqual(['etiquetas']);
    expect(pantallasVisibles(MODULOS[0], SILVIA).map((p) => p.to)).toEqual(['/etiquetas', '/maestro']);
    expect(entradaDirecta(SILVIA)).toBe('/etiquetas');
  });

  it('un empleado que solo ficha aterriza en la portada de RRHH', () => {
    expect(modulosVisibles(EMPLEADO).map((m) => m.key)).toEqual(['rrhh']);
    expect(entradaDirecta(EMPLEADO)).toBe('/rrhh');
  });

  it('con una app además de su módulo, ve la portada', () => {
    const contable = con(['app.gastos'], true);
    expect(appsVisibles(contable).map((a) => a.key)).toEqual(['gastos']);
    expect(entradaDirecta(contable)).toBeNull();
  });

  it('sin módulos ni apps no hay entrada directa (portada vacía que remite al administrador)', () => {
    expect(entradaDirecta(con([], false))).toBeNull();
    expect(modulosVisibles(con([], false))).toEqual([]);
  });

  it('un módulo sin portada propia se abre por su primera pantalla visible', () => {
    const soloRoles = con(['roles.gestionar'], false);
    expect(entradaModulo(MODULOS[2], soloRoles)).toBe('/roles');
  });

  it('sabe en qué módulo está cada ruta', () => {
    expect(moduloDeRuta('/etiquetas')?.key).toBe('etiquetas');
    expect(moduloDeRuta('/personas/12')?.key).toBe('rrhh');
    expect(moduloDeRuta('/rrhh')?.key).toBe('rrhh');
    expect(moduloDeRuta('/usuarios')?.key).toBe('administracion');
    expect(moduloDeRuta('/inicio')).toBeNull();
    expect(moduloDeRuta('/guia')).toBeNull();
    expect(moduloDeRuta('/etiquetasx')).toBeNull();
  });

  it('cada app tiene su permiso en el catálogo', () => {
    for (const app of appsVisibles(ADMIN)) expect(FEATURES).toContain(app.feature);
  });

  it('cada app abre su subdominio de grupoyorga.com (AUTO-82)', () => {
    for (const app of appsVisibles(ADMIN).filter((a) => a.key !== 'growth')) expect(app.url).toBe(`https://${app.key}.grupoyorga.com`);
  });

  it('Growth AI sustituye a Yorgi en la portada (AUTO-94)', () => {
    const keys = appsVisibles(ADMIN).map((a) => a.key);
    expect(keys).toContain('growth');
    expect(keys).not.toContain('yorgi');
    expect(APPS_GRUPO.find((a) => a.key === 'growth')).toMatchObject({ url: 'https://growth-ia.grupoyorga.com', feature: 'app.growth' });
  });
});
