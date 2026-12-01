import { describe, expect, it } from 'vitest';
import { isoDeHoraLocal, diasDeSemana, etiquetaZona, fechaCorta, horaDeMin, horaFichaje, horasTexto, hoyEn, lunesDe, minDeHora, netoTurno, sumarDias, textoTurno, turnoDeHoras } from '../src/domain/jornada';

describe('AUTO-46 · ayudas del panel de jornada', () => {
  it('horas ↔ minutos', () => {
    expect(minDeHora('08:15')).toBe(495);
    expect(minDeHora('8:15')).toBe(495);
    expect(minDeHora('24:00')).toBeNull();
    expect(minDeHora('nada')).toBeNull();
    expect(horaDeMin(495)).toBe('08:15');
    expect(horaDeMin(1440 + 30)).toBe('00:30');
  });

  it('el turno de la hoja de Informática: 8:15–18:00 con 90 min suma 8 h 15', () => {
    const t = turnoDeHoras('08:15', '18:00', 90)!;
    expect(t).toEqual({ inicio: 495, fin: 1080, descansoMin: 90 });
    expect(netoTurno(t)).toBe(495);
    expect(horasTexto(netoTurno(t))).toBe('8 h 15');
    expect(textoTurno(t)).toBe('08:15–18:00 (1 h 30 desc.)');
  });

  it('un turno que acaba después de medianoche cruza al día siguiente', () => {
    expect(turnoDeHoras('22:00', '06:00', 0)).toEqual({ inicio: 1320, fin: 1800, descansoMin: 0 });
    expect(turnoDeHoras('xx', '06:00', 0)).toBeNull();
    expect(turnoDeHoras('08:00', '14:00', -5)).toBeNull();
  });

  it('semanas de lunes a domingo', () => {
    expect(lunesDe('2026-12-13')).toBe('2026-12-07');
    expect(lunesDe('2026-12-07')).toBe('2026-12-07');
    expect(diasDeSemana('2026-12-07')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(fechaCorta('2026-12-08')).toBe('8 dic');
  });

  it('un fichaje se enseña en la zona con la que se registró, no en la del navegador', () => {
    const canario = { at: '2027-01-15T10:00:00.000Z', timeZone: 'Atlantic/Canary' };
    const peninsular = { at: '2027-01-15T10:00:00.000Z', timeZone: 'Europe/Madrid' };
    expect(horaFichaje(canario)).toBe('10:00');
    expect(horaFichaje(peninsular)).toBe('11:00');
    expect(horaFichaje({ at: '2027-07-15T07:00:00.000Z' })).toBe('09:00'); // sin zona: Europe/Madrid (verano)
    expect(etiquetaZona('Atlantic/Canary')).toBe('hora canaria');
  });

  it('hoy en una zona', () => {
    expect(hoyEn('Europe/Madrid', new Date('2027-01-14T23:30:00Z'))).toBe('2027-01-15');
    expect(hoyEn('Atlantic/Canary', new Date('2027-01-14T23:30:00Z'))).toBe('2027-01-14');
  });

  it('corregir tecleando la hora local del trabajador: las 10:00 canarias y las 10:00 peninsulares', () => {
    expect(isoDeHoraLocal('2027-01-15', '10:00', 'Atlantic/Canary')).toBe('2027-01-15T10:00:00.000Z');
    expect(isoDeHoraLocal('2027-01-15', '10:00', 'Europe/Madrid')).toBe('2027-01-15T09:00:00.000Z');
    expect(isoDeHoraLocal('2027-07-15', '10:00', 'Europe/Madrid')).toBe('2027-07-15T08:00:00.000Z');
    expect(isoDeHoraLocal('2027-03-28', '02:30', 'Europe/Madrid')).toBeNull();
  });
});
