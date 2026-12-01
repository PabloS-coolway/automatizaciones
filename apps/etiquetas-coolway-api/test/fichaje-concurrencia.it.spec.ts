/**
 * AUTO-46 · Integración contra Postgres REAL (se salta si no hay `RRHH_IT_DATABASE_URL`). Usa los adapters de verdad
 * para comprobar lo que un mock no puede: el bloqueo por empleado (`SELECT … FOR UPDATE`) dentro de la transacción.
 *
 *   RRHH_IT_DATABASE_URL="postgresql://…/coolway_auto46?schema=public" npx jest fichaje-concurrencia
 */
import { FichajeService } from '../src/rrhh/application/fichaje.service';
import { PrismaService } from '../src/infrastructure/db/prisma.service';
import { PrismaTimeEntryRepository } from '../src/rrhh/infrastructure/prisma-time-entry.repository';
import { PrismaJornadaRepository } from '../src/rrhh/infrastructure/prisma-jornada.repository';
import { PrismaZonaResolver } from '../src/rrhh/infrastructure/prisma-zona.resolver';
import { RrhhActivityRecorder } from '../src/rrhh/application/rrhh-activity.port';

const URL = process.env.RRHH_IT_DATABASE_URL;
const describeDb = URL ? describe : describe.skip;

describeDb('AUTO-46 · fichaje contra Postgres (integración)', () => {
  let prisma: PrismaService;
  let svc: FichajeService;
  let employeeId: number;
  let userId: number;
  const recorder: RrhhActivityRecorder = { record: async () => undefined };

  beforeAll(async () => {
    prisma = new PrismaService({ datasources: { db: { url: URL } } });
    const user = await prisma.user.create({ data: { email: `it-auto46-${Date.now()}@coolway.local`, name: 'IT AUTO-46', passwordHash: 'x', role: 'admin' } });
    userId = user.id;
    const emp = await prisma.employee.create({ data: { userId: user.id, fullName: 'IT AUTO-46', weeklyMinutes: 2400 } });
    employeeId = emp.id;
    svc = new FichajeService(new PrismaTimeEntryRepository(prisma), recorder, prisma, new PrismaZonaResolver(prisma), new PrismaJornadaRepository(prisma));
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.timeEntry.deleteMany({ where: { employeeId } });
    await prisma.turno.deleteMany({ where: { employeeId } });
    await prisma.employee.delete({ where: { id: employeeId } });
    await prisma.user.delete({ where: { id: userId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.timeEntry.deleteMany({ where: { employeeId } });
  });

  it('varias entradas a la vez (móvil, tablet, doble toque): solo una queda registrada', async () => {
    const r = await Promise.allSettled(Array.from({ length: 8 }, () => svc.fichar(employeeId, 'IN')));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(r.filter((x) => x.status === 'rejected')).toHaveLength(7);
    expect(await prisma.timeEntry.count({ where: { employeeId, kind: 'IN' } })).toBe(1);
  });

  it('cada fichaje queda con su zona y su desfase (sin tienda: Europe/Madrid)', async () => {
    await svc.fichar(employeeId, 'IN');
    const f = await prisma.timeEntry.findFirstOrThrow({ where: { employeeId } });
    expect(f.timeZone).toBe('Europe/Madrid');
    expect([60, 120]).toContain(f.utcOffsetMin);
  });

  it('con el control desactivado se ficha como hoy; activado y sin turno, no', async () => {
    await prisma.employee.update({ where: { id: employeeId }, data: { controlJornada: false } });
    await expect(svc.fichar(employeeId, 'IN')).resolves.toMatchObject({ estado: 'TRABAJANDO' });
    await prisma.timeEntry.deleteMany({ where: { employeeId } });
    await prisma.employee.update({ where: { id: employeeId }, data: { controlJornada: true } });
    await expect(svc.fichar(employeeId, 'IN')).rejects.toMatchObject({ codigo: 'SIN_TURNO' });
    expect(await prisma.timeEntry.count({ where: { employeeId } })).toBe(0);
    await prisma.employee.update({ where: { id: employeeId }, data: { controlJornada: null } });
  });
});
