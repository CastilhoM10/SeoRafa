import { configDefaults, defineConfig } from 'vitest/config';

/**
 * unit:        *.test.ts      — no I/O, run anywhere
 * integration: *.int.test.ts  — real Postgres (seorafa_test), migrations applied in global setup
 */
export default defineConfig({
  test: {
    environment: 'node',
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts', 'prisma/**/*.test.ts'],
          exclude: [...configDefaults.exclude, '**/*.int.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['src/**/*.int.test.ts'],
          globalSetup: ['src/test/global-setup.ts'],
          // One database: files must not run concurrently.
          fileParallelism: false,
          testTimeout: 15_000,
        },
      },
    ],
  },
});
