import {
  claveDiaEn,
  desfaseMin,
  desfaseTexto,
  diaSemana,
  esYmd,
  esZonaValida,
  horaLocalTexto,
  horaTexto,
  instanteDe,
  lunesDe,
  minutosLocalesEn,
  rangoDiaEn,
  rangoSemanaEn,
  sumarDias,
} from '../src/rrhh/domain/zona-horaria';

const MADRID = 'Europe/Madrid';
const CANARIAS = 'Atlantic/Canary';

describe('AUTO-46 · zona horaria (pura)', () => {
  describe('zonas válidas', () => {
    it('acepta zonas con nombre de región', () => {
      expect(esZonaValida(MADRID)).toBe(true);
      expect(esZonaValida(CANARIAS)).toBe(true);
      expect(esZonaValida('America/Costa_Rica')).toBe(true);
    });
    it('rechaza desfases fijos y basura (no siguen el cambio de hora)', () => {
      for (const z of ['UTC', 'Etc/GMT-1', '+01:00', 'UTC+1', '', 'Europe/Narnia']) expect(esZonaValida(z)).toBe(false);
    });
  });

  describe('desfase con UTC', () => {
    it('Madrid: +01:00 en invierno y +02:00 en verano; Canarias una hora menos', () => {
      const ene = new Date('2027-01-15T08:00:00Z');
      const jul = new Date('2027-07-15T07:00:00Z');
      expect(desfaseMin(ene, MADRID)).toBe(60);
      expect(desfaseMin(jul, MADRID)).toBe(120);
      expect(desfaseMin(ene, CANARIAS)).toBe(0);
      expect(desfaseMin(jul, CANARIAS)).toBe(60);
      expect(desfaseTexto(60)).toBe('+01:00');
      expect(desfaseTexto(-300)).toBe('-05:00');
    });
    it('las 9:00 de Valencia en enero y en julio son instantes UTC distintos', () => {
      expect(instanteDe('2027-01-15', 9 * 60, MADRID)!.toISOString()).toBe('2027-01-15T08:00:00.000Z');
      expect(instanteDe('2027-07-15', 9 * 60, MADRID)!.toISOString()).toBe('2027-07-15T07:00:00.000Z');
    });
  });

  describe('Canarias', () => {
    it('las 10:00 en Las Palmas son las 11:00 en Madrid', () => {
      const t = instanteDe('2027-01-15', 10 * 60, CANARIAS)!;
      expect(horaLocalTexto(t, CANARIAS)).toBe('10:00');
      expect(horaLocalTexto(t, MADRID)).toBe('11:00');
    });
    it('un fichaje a las 00:30 de Madrid cae en su día, aunque en UTC sea el día anterior', () => {
      const t = new Date('2027-01-14T23:30:00Z'); // 00:30 del 15 en Madrid
      expect(claveDiaEn(t, MADRID)).toBe('2027-01-15');
      expect(claveDiaEn(t, CANARIAS)).toBe('2027-01-14'); // 23:30 del 14 en Canarias
    });
  });

  describe('cambio de hora de marzo (28-mar-2027)', () => {
    it('las 02:30 no existen en Madrid', () => {
      expect(instanteDe('2027-03-28', 2 * 60 + 30, MADRID)).toBeNull();
    });
    it('el día dura 23 horas', () => {
      const { desde, hasta } = rangoDiaEn('2027-03-28', MADRID);
      expect((hasta.getTime() - desde.getTime()) / 3_600_000).toBe(23);
    });
    it('en Canarias el salto es a la 01:00: las 01:30 no existen y las 02:30 sí', () => {
      expect(instanteDe('2027-03-28', 60 + 30, CANARIAS)).toBeNull();
      expect(instanteDe('2027-03-28', 2 * 60 + 30, CANARIAS)).not.toBeNull();
    });
  });

  describe('cambio de hora de octubre (31-oct-2027)', () => {
    it('las 02:30 existen dos veces en Madrid: se toma la primera', () => {
      const t = instanteDe('2027-10-31', 2 * 60 + 30, MADRID)!;
      expect(t.toISOString()).toBe('2027-10-31T00:30:00.000Z');
    });
    it('el día dura 25 horas', () => {
      const { desde, hasta } = rangoDiaEn('2027-10-31', MADRID);
      expect((hasta.getTime() - desde.getTime()) / 3_600_000).toBe(25);
    });
    it('un turno a las 10:00 sigue a las 10:00 locales tras el cambio', () => {
      expect(horaLocalTexto(instanteDe('2027-10-30', 600, MADRID)!, MADRID)).toBe('10:00');
      expect(horaLocalTexto(instanteDe('2027-11-01', 600, MADRID)!, MADRID)).toBe('10:00');
    });
  });

  describe('calendario', () => {
    it('días de la semana y lunes', () => {
      expect(diaSemana('2026-12-07')).toBe(1); // lunes
      expect(diaSemana('2026-12-13')).toBe(7); // domingo
      expect(lunesDe('2026-12-13')).toBe('2026-12-07');
      expect(lunesDe('2026-12-07')).toBe('2026-12-07');
      expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    });
    it('rango de semana de lunes a lunes', () => {
      const s = rangoSemanaEn('2026-12-10', MADRID);
      expect(s.lunes).toBe('2026-12-07');
      expect(s.desde.toISOString()).toBe('2026-12-06T23:00:00.000Z');
      expect(s.hasta.toISOString()).toBe('2026-12-13T23:00:00.000Z');
    });
    it('minutos locales y texto de hora', () => {
      const t = instanteDe('2026-12-07', 8 * 60 + 15, MADRID)!;
      expect(minutosLocalesEn(t, '2026-12-07', MADRID)).toBe(495);
      expect(minutosLocalesEn(t, '2026-12-06', MADRID)).toBe(495 + 1440);
      expect(horaTexto(495)).toBe('08:15');
      expect(horaTexto(1440 + 30)).toBe('00:30');
    });
    it('valida fechas YYYY-MM-DD reales', () => {
      expect(esYmd('2026-12-01')).toBe(true);
      expect(esYmd('2026-02-30')).toBe(false);
      expect(esYmd('1-12-2026')).toBe(false);
    });
  });
});
