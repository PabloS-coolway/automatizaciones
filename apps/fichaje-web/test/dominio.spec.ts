import { avisoActivo, esPin, fechaLarga, horaEnZona, horasTexto, secretoDeHash, textoAviso, textoTurno } from '../src/dominio';

describe('AUTO-46 · app de fichaje · ayudas', () => {
  it('textos de horas y turnos (el horario de la hoja de Informática)', () => {
    expect(horasTexto(495)).toBe('8 h 15');
    expect(horasTexto(2400)).toBe('40 h');
    expect(textoTurno({ inicio: 495, fin: 1080, descansoMin: 90 })).toBe('08:15–18:00 · 1 h 30 de descanso');
    expect(textoTurno({ inicio: 450, fin: 870, descansoMin: 0 })).toBe('07:30–14:30');
  });
  it('la hora se enseña en la zona del fichaje, no en la del móvil', () => {
    expect(horaEnZona('2027-01-15T10:00:00.000Z', 'Atlantic/Canary')).toBe('10:00');
    expect(horaEnZona('2027-01-15T10:00:00.000Z', 'Europe/Madrid')).toBe('11:00');
    expect(fechaLarga('2026-12-07')).toBe('lunes, 7 de diciembre');
  });
  it('aviso 10 minutos antes del fin del turno', () => {
    const aviso = { at: '2026-12-07T13:00:00.000Z', motivo: 'tu turno acaba a las 14:00' };
    expect(avisoActivo(aviso, new Date('2026-12-07T12:45:00Z'))).toBe(false);
    expect(avisoActivo(aviso, new Date('2026-12-07T12:52:00Z'))).toBe(true);
    expect(textoAviso(aviso, new Date('2026-12-07T12:52:00Z'))).toBe('En 8 min tu turno acaba a las 14:00.');
    expect(textoAviso(aviso, new Date('2026-12-07T13:05:00Z'))).toBe('Ojo: tu turno acaba a las 14:00.');
    expect(avisoActivo(null, new Date())).toBe(false);
  });
  it('secreto de la tablet y PIN', () => {
    expect(secretoDeHash('#f7sar_ABCdefGHIjklMNOpq-123')).toBe('f7sar_ABCdefGHIjklMNOpq-123');
    expect(secretoDeHash('#corto')).toBeNull();
    expect(secretoDeHash('')).toBeNull();
    expect([esPin('1234'), esPin('123456'), esPin('123'), esPin('12a4')]).toEqual([true, true, false, false]);
  });
});
