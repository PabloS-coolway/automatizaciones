import { filasRegistro, registroACsv, registroPorDias, type FichajeRegistro, type IdentidadRegistro } from '../src/rrhh/domain/registro-legal';

// AUTO-51 · Registro horario legal: franjas por día, hora local, correcciones y CSV.

let sec = 0;
/** Fichaje a partir de una hora UTC ISO (sin zona = Europe/Madrid). */
function f(kind: string, isoUtc: string, extra: Partial<FichajeRegistro> = {}): FichajeRegistro {
  sec += 1;
  return { id: sec, kind, at: new Date(isoUtc), timeZone: 'Europe/Madrid', source: 'MOBILE', actorEmail: null, note: null, correctsId: null, ...extra };
}

beforeEach(() => {
  sec = 0;
});

// 2 dic 2026: Madrid = UTC+1; Canarias = UTC+0.
describe('registro legal · franjas de un día', () => {
  it('jornada simple: una franja de trabajo con sus minutos', () => {
    const [d] = registroPorDias([f('IN', '2026-12-02T08:00:00Z'), f('OUT', '2026-12-02T16:30:00Z')], '2026-12-01', '2026-12-31');
    expect(d.fecha).toBe('2026-12-02');
    expect(d.franjas).toHaveLength(1);
    expect(d.franjas[0]).toMatchObject({ tipo: 'TRABAJO', minutos: 510, corregida: false });
    expect(d.minutosTrabajados).toBe(510);
    expect(d.sinCerrar).toBe(false);
  });

  it('jornada partida: dos franjas de trabajo (criterio 1)', () => {
    const [d] = registroPorDias(
      [f('IN', '2026-12-02T08:00:00Z'), f('OUT', '2026-12-02T12:30:00Z'), f('IN', '2026-12-02T15:30:00Z'), f('OUT', '2026-12-02T19:00:00Z')],
      '2026-12-02',
      '2026-12-02',
    );
    expect(d.franjas.map((x) => x.tipo)).toEqual(['TRABAJO', 'TRABAJO']);
    expect(d.minutosTrabajados).toBe(270 + 210);
  });

  it('pausa: trabajo, pausa, trabajo, y la pausa no suma (criterio 2)', () => {
    const [d] = registroPorDias(
      [f('IN', '2026-12-02T08:00:00Z'), f('BREAK_START', '2026-12-02T10:00:00Z'), f('BREAK_END', '2026-12-02T10:20:00Z'), f('OUT', '2026-12-02T16:00:00Z')],
      '2026-12-02',
      '2026-12-02',
    );
    expect(d.franjas.map((x) => [x.tipo, x.minutos])).toEqual([
      ['TRABAJO', 120],
      ['PAUSA', 20],
      ['TRABAJO', 340],
    ]);
    expect(d.minutosTrabajados).toBe(460);
  });

  it('cerrar la jornada desde la pausa: la pausa se cierra con la salida', () => {
    const [d] = registroPorDias([f('IN', '2026-12-02T08:00:00Z'), f('BREAK_START', '2026-12-02T12:00:00Z'), f('OUT', '2026-12-02T12:30:00Z')], '2026-12-02', '2026-12-02');
    expect(d.franjas.map((x) => x.tipo)).toEqual(['TRABAJO', 'PAUSA']);
    expect(d.minutosTrabajados).toBe(240);
    expect(d.sinCerrar).toBe(false);
  });

  it('sin cerrar: la última franja sin fin y no se inventan horas (criterio 5)', () => {
    const [d] = registroPorDias([f('IN', '2026-12-02T08:00:00Z')], '2026-12-02', '2026-12-02');
    expect(d.sinCerrar).toBe(true);
    expect(d.franjas[0]).toMatchObject({ tipo: 'TRABAJO', fin: null, minutos: 0 });
    expect(d.minutosTrabajados).toBe(0);
  });

  it('salta los marcajes imposibles (dos entradas seguidas) y lo deja como incidencia', () => {
    const [d] = registroPorDias([f('IN', '2026-12-02T08:00:00Z'), f('IN', '2026-12-02T08:05:00Z'), f('OUT', '2026-12-02T09:00:00Z')], '2026-12-02', '2026-12-02');
    expect(d.franjas).toHaveLength(1);
    expect(d.minutosTrabajados).toBe(60);
    expect(d.incidencias).toEqual(['Entrada 09:05 ignorada (no encaja en la secuencia)']);
    expect(filasRegistro(identidad(), [d])[0][21]).toContain('Entrada 09:05 ignorada');
  });
});

describe('registro legal · correcciones (criterio 4)', () => {
  it('entrada mal fichada anulada y reinsertada: la franja sale corregida y las dos correcciones constan', () => {
    const mala = f('IN', '2026-12-02T08:40:00Z');
    const filas = [
      mala,
      f('OUT', '2026-12-02T16:00:00Z'),
      f('VOID', '2026-12-02T08:40:00Z', { source: 'CORRECTION', actorEmail: 'rrhh@yorga.test', note: 'olvidó fichar', correctsId: mala.id }),
      f('IN', '2026-12-02T08:00:00Z', { source: 'CORRECTION', actorEmail: 'rrhh@yorga.test', note: 'olvidó fichar' }),
    ];
    const [d] = registroPorDias(filas, '2026-12-02', '2026-12-02');
    expect(d.franjas).toHaveLength(1);
    expect(d.franjas[0]).toMatchObject({ minutos: 480, corregida: true });
    expect(d.correcciones.map((c) => [c.accion, c.kind])).toEqual([
      ['AÑADIDO', 'IN'],
      ['ANULADO', 'IN'],
    ]);
    const id = identidad();
    const [fila] = filasRegistro(id, [d]);
    expect(fila[14]).toBe('09:00');
    expect(fila[20]).toContain('Entrada 09:40 anulada por rrhh@yorga.test (olvidó fichar)');
    expect(fila[20]).toContain('Entrada 09:00 añadida por rrhh@yorga.test');
  });

  it('un día con todo anulado sale igual (fila sin franja) para que la anulación conste', () => {
    const e = f('IN', '2026-12-02T08:00:00Z');
    const dias = registroPorDias([e, f('VOID', '2026-12-02T08:00:00Z', { source: 'CORRECTION', actorEmail: 'rrhh@yorga.test', correctsId: e.id })], '2026-12-02', '2026-12-02');
    expect(dias).toHaveLength(1);
    expect(dias[0].franjas).toHaveLength(0);
    const filas = filasRegistro(identidad(), dias);
    expect(filas).toHaveLength(1);
    expect(filas[0][13]).toBe('');
    expect(filas[0][20]).toContain('Entrada 09:00 anulada');
  });
});

describe('registro legal · hora local y zonas (criterio 3)', () => {
  it('Canarias: la hora sale en hora de Canarias y la zona consta', () => {
    const [d] = registroPorDias(
      [f('IN', '2026-12-02T09:00:00Z', { timeZone: 'Atlantic/Canary' }), f('OUT', '2026-12-02T17:00:00Z', { timeZone: 'Atlantic/Canary' })],
      '2026-12-02',
      '2026-12-02',
    );
    const [fila] = filasRegistro(identidad(), [d]);
    expect(fila[12]).toBe('Atlantic/Canary');
    expect(fila[14]).toBe('09:00');
    expect(fila[15]).toBe('17:00');
  });

  it('turno nocturno: una sola franja del día de la entrada, con el fin en (+1)', () => {
    // 22:00 → 00:30 en Madrid (21:00Z → 23:30Z).
    const dias = registroPorDias([f('IN', '2026-12-02T21:00:00Z'), f('OUT', '2026-12-02T23:30:00Z')], '2026-12-01', '2026-12-31');
    expect(dias.map((d) => d.fecha)).toEqual(['2026-12-02']);
    expect(dias[0]).toMatchObject({ minutosTrabajados: 150, sinCerrar: false });
    const [fila] = filasRegistro(identidad(), dias);
    expect([fila[14], fila[15]]).toEqual(['22:00', '00:30 (+1)']);
  });

  it('salida olvidada: el día queda sin cerrar y al día siguiente se empieza de cero', () => {
    const dias = registroPorDias(
      [f('IN', '2026-12-01T08:00:00Z'), f('IN', '2026-12-02T08:00:00Z'), f('OUT', '2026-12-02T16:00:00Z')],
      '2026-12-01',
      '2026-12-02',
    );
    expect(dias.map((d) => [d.fecha, d.sinCerrar, d.minutosTrabajados])).toEqual([
      ['2026-12-01', true, 0],
      ['2026-12-02', false, 480],
    ]);
  });

  it('una jornada abierta no se alarga más de 16 h aunque el siguiente marcaje sea una salida', () => {
    const dias = registroPorDias([f('IN', '2026-12-01T08:00:00Z'), f('OUT', '2026-12-02T09:00:00Z')], '2026-12-01', '2026-12-02');
    expect(dias[0]).toMatchObject({ fecha: '2026-12-01', sinCerrar: true, minutosTrabajados: 0 });
    expect(dias[1].incidencias[0]).toContain('Salida 10:00 ignorada');
  });

  it('cambio de hora (último domingo de octubre): la franja mide lo real, no lo que dice el reloj', () => {
    // 25-oct-2026: a las 03:00 (UTC+2) vuelve a ser 02:00 (UTC+1). 00:00 → 08:00 local = 9 h reales.
    const [d] = registroPorDias([f('IN', '2026-10-24T22:00:00Z'), f('OUT', '2026-10-25T07:00:00Z')], '2026-10-25', '2026-10-25');
    expect(d.minutosTrabajados).toBe(540);
    const [fila] = filasRegistro(identidad(), [d]);
    expect([fila[14], fila[15]]).toEqual(['00:00', '08:00']);
  });

  it('fichajes sin zona (anteriores a AUTO-46) se leen en Europe/Madrid', () => {
    const [d] = registroPorDias([f('IN', '2026-12-02T08:00:00Z', { timeZone: null }), f('OUT', '2026-12-02T09:00:00Z', { timeZone: null })], '2026-12-02', '2026-12-02');
    expect(d.zona).toBe('Europe/Madrid');
    expect(filasRegistro(identidad(), [d])[0][14]).toBe('09:00');
  });

  it('solo entran los días del periodo pedido (inclusive)', () => {
    const filas = [f('IN', '2026-12-01T08:00:00Z'), f('OUT', '2026-12-01T09:00:00Z'), f('IN', '2026-12-03T08:00:00Z'), f('OUT', '2026-12-03T09:00:00Z')];
    expect(registroPorDias(filas, '2026-12-02', '2026-12-03').map((d) => d.fecha)).toEqual(['2026-12-03']);
  });
});

describe('registro legal · CSV', () => {
  it('lleva BOM, cabecera, `;` y escapa los valores con separador', () => {
    const [d] = registroPorDias([f('IN', '2026-12-02T08:00:00Z'), f('OUT', '2026-12-02T09:00:00Z')], '2026-12-02', '2026-12-02');
    const csv = registroACsv(filasRegistro(identidad({ nombre: 'PÉREZ; ANA' }), [d]));
    expect(csv.startsWith('﻿sociedad_codigo;sociedad;cif;')).toBe(true);
    const lineas = csv.trim().split('\r\n');
    expect(lineas).toHaveLength(2);
    expect(lineas[1]).toContain('"PÉREZ; ANA"');
    expect(lineas[1]).toContain(';trabajo;09:00;10:00;60;60;no;no;');
  });

  it('sin DNI cuando la identidad no lo trae y jornada en horas con coma', () => {
    const [d] = registroPorDias([f('IN', '2026-12-02T08:00:00Z'), f('OUT', '2026-12-02T09:00:00Z')], '2026-12-02', '2026-12-02');
    const [fila] = filasRegistro(identidad({ dni: null, weeklyMinutes: 1830, jornadaPct: 76.14 }), [d]);
    expect(fila[5]).toBe('');
    expect(fila[7]).toBe('76,14');
    expect(fila[8]).toBe('30,5');
  });
});

function identidad(over: Partial<IdentidadRegistro> = {}): IdentidadRegistro {
  return {
    sociedadCodigo: '105',
    sociedad: 'SOCIEDAD PRUEBA',
    cif: 'A11111111',
    codigoEmpleado: '7',
    nombre: 'PRUEBA, ANA',
    dni: '00000000T',
    categoria: 'DEPENDIENT',
    jornadaPct: null,
    weeklyMinutes: 2400,
    fechaAntiguedad: '2020-01-01',
    centro: 'TIENDA PRUEBA',
    ...over,
  };
}
