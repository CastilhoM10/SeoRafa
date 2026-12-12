/**
 * Idempotent seed: safe to run many times, in any environment.
 * It only CREATES what is missing and never overwrites data the owner has edited.
 *
 *   pnpm --filter api db:seed
 */
import { existsSync } from 'node:fs';
import type { Prisma } from '../src/generated/prisma/client';
import { createPrisma, type PrismaClient } from '../src/lib/prisma';
import { timeOfDay } from '../src/lib/time';
import {
  DEV_SERVICES,
  SEED_BARBERS,
  SEED_SETTINGS,
  SEED_SITE_CONTENT,
  SEED_WORKING_HOURS,
} from './seed-data';

const rootEnv = new URL('../../../.env', import.meta.url);
if (!process.env.DATABASE_URL && existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set');

const includeDevData = process.env.NODE_ENV !== 'production';

type Tx = Prisma.TransactionClient;

async function seedKeyValues(tx: Tx): Promise<{ settings: number; content: number }> {
  const settings = await tx.setting.createMany({
    data: Object.entries(SEED_SETTINGS).map(([key, value]) => ({ key, value })),
    skipDuplicates: true,
  });
  const content = await tx.siteContent.createMany({
    data: Object.entries(SEED_SITE_CONTENT).map(([key, value]) => ({ key, value })),
    skipDuplicates: true,
  });
  return { settings: settings.count, content: content.count };
}

async function seedBarbers(tx: Tx): Promise<{ barbers: number; workingHours: number }> {
  let barbers = 0;
  let workingHours = 0;

  for (const b of SEED_BARBERS) {
    const existing = await tx.barber.findUnique({ where: { slug: b.slug } });
    const barber = existing ?? (await tx.barber.create({ data: { ...b, active: true } }));
    if (!existing) barbers++;

    // Only for barbers with no schedule yet: never touch hours the owner changed.
    if ((await tx.workingHour.count({ where: { barberId: barber.id } })) === 0) {
      const res = await tx.workingHour.createMany({
        data: SEED_WORKING_HOURS.map((h) => ({
          barberId: barber.id,
          weekday: h.weekday,
          startTime: timeOfDay(h.start),
          endTime: timeOfDay(h.end),
        })),
      });
      workingHours += res.count;
    }
  }
  return { barbers, workingHours };
}

async function seedDevServices(tx: Tx): Promise<number> {
  let created = 0;
  const barbers = await tx.barber.findMany({ select: { id: true } });

  for (const s of DEV_SERVICES) {
    const existing = await tx.service.findFirst({ where: { name: s.name } });
    const service = existing ?? (await tx.service.create({ data: { ...s, active: true } }));
    if (!existing) created++;

    await tx.barberService.createMany({
      data: barbers.map((b) => ({ barberId: b.id, serviceId: service.id })),
      skipDuplicates: true,
    });
  }
  return created;
}

async function main(prisma: PrismaClient): Promise<void> {
  const result = await prisma.$transaction(async (tx) => ({
    ...(await seedKeyValues(tx)),
    ...(await seedBarbers(tx)),
    devServices: includeDevData ? await seedDevServices(tx) : 'skipped (production)',
  }));
  console.warn('Seed done. Rows created:', result);
}

const prisma = createPrisma(databaseUrl);
try {
  await main(prisma);
} finally {
  await prisma.$disconnect();
}
