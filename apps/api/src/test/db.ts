import type { Role } from '@seorafa/shared';
import { createPrisma, type PrismaClient } from '../lib/prisma';

/** Never the dev database: integration tests truncate every table. */
export const TEST_DATABASE_URL =
  process.env.DATABASE_URL_TEST ?? 'postgresql://seorafa:seorafa@localhost:5434/seorafa_test';

if (!/\/seorafa_test(\?|$)/.test(TEST_DATABASE_URL)) {
  throw new Error(`Refusing to run integration tests against ${TEST_DATABASE_URL}`);
}

export function createTestPrisma(): PrismaClient {
  return createPrisma(TEST_DATABASE_URL);
}

export async function resetDb(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
}

let userSeq = 0;

export async function createUser(
  prisma: PrismaClient,
  data: { email?: string; name?: string; isBlocked?: boolean; roles?: Role[] } = {},
) {
  userSeq++;
  const { roles = ['client'], ...rest } = data;
  return prisma.user.create({
    data: {
      googleSub: `google-sub-${userSeq}-${Date.now()}`,
      email: rest.email ?? `user${userSeq}-${Date.now()}@test.local`,
      name: rest.name ?? `User ${userSeq}`,
      isBlocked: rest.isBlocked ?? false,
      roles: { create: roles.map((role) => ({ role })) },
    },
  });
}

export async function createService(
  prisma: PrismaClient,
  data: { name?: string; priceCents?: number; durationMin?: number; active?: boolean } = {},
) {
  return prisma.service.create({
    data: { name: 'Corte', priceCents: 4000, durationMin: 30, ...data },
  });
}

let barberSeq = 0;
export async function createBarber(
  prisma: PrismaClient,
  data: { name?: string; slug?: string; userId?: string; active?: boolean } = {},
) {
  barberSeq++;
  return prisma.barber.create({
    data: { name: `Barbeiro ${barberSeq}`, slug: `barbeiro-${barberSeq}-${Date.now()}`, ...data },
  });
}

/** A confirmed appointment (FK to client, barber and service). */
export async function createAppointment(
  prisma: PrismaClient,
  refs: { barberId: string; serviceId: string; clientId?: string },
  startsAt = new Date('2027-01-05T13:00:00Z'),
) {
  const clientId = refs.clientId ?? (await createUser(prisma)).id;
  return prisma.appointment.create({
    data: {
      clientId,
      barberId: refs.barberId,
      serviceId: refs.serviceId,
      serviceName: 'Corte',
      priceCents: 4000,
      durationMin: 30,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 30 * 60_000),
    },
  });
}
