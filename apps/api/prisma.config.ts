import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// The .env lives at the repo root; Prisma 7 does not load it automatically.
const rootEnv = new URL('../../.env', import.meta.url);
if (!process.env.DATABASE_URL && existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // `prisma generate` does not need a database; migrate/seed fail loudly without one.
    url: process.env.DATABASE_URL ?? 'postgresql://unset@localhost:5432/unset',
  },
});
