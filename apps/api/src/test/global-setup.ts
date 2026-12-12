import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TEST_DATABASE_URL } from './db';

/** Brings the test database up to date before the integration suite runs. */
export default function setup(): void {
  const apiRoot = fileURLToPath(new URL('../..', import.meta.url));
  try {
    execSync('pnpm exec prisma migrate deploy', {
      cwd: apiRoot,
      env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
      stdio: 'pipe',
    });
  } catch (err) {
    const output = (err as { stdout?: Buffer; stderr?: Buffer }).stderr?.toString() ?? '';
    throw new Error(
      `Could not migrate the test database (${TEST_DATABASE_URL}).\n` +
        `Is Postgres running? docker compose -f docker-compose.dev.yml up -d postgres\n\n${output}`,
      { cause: err },
    );
  }
}
