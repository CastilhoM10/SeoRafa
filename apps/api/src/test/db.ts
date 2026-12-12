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
