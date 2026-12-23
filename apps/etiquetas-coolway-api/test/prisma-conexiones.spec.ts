import { urlConLimite } from '../src/infrastructure/db/prisma.service';

describe('AUTO-81 · límite de conexiones a la base de datos', () => {
  it('añade connection_limit a la URL de DigitalOcean, conservando sslmode', () => {
    const u = new URL(urlConLimite('postgresql://u:p@db-host:25060/db?sslmode=require')!);
    expect(u.searchParams.get('connection_limit')).toBe('5');
    expect(u.searchParams.get('sslmode')).toBe('require');
  });

  it('respeta el límite si la URL ya lo trae', () => {
    expect(urlConLimite('postgresql://u:p@h/db?connection_limit=12', 5)).toContain('connection_limit=12');
  });

  it('acepta otro límite y no toca URLs vacías o raras', () => {
    expect(urlConLimite('postgresql://u:p@h/db', 3)).toContain('connection_limit=3');
    expect(urlConLimite(undefined)).toBeUndefined();
    expect(urlConLimite('no es una url')).toBe('no es una url');
  });
});
