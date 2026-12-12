import type { FastifyInstance } from 'fastify';
import { createPrisma, type PrismaClient } from '../lib/prisma';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

/** Decorates `app.prisma`. The pool connects lazily, on the first query. */
export function registerPrisma(app: FastifyInstance, databaseUrl: string): void {
  const prisma = createPrisma(databaseUrl);
  app.decorate('prisma', prisma);
  app.addHook('onClose', async () => {
    await prisma.$disconnect();
  });
}
