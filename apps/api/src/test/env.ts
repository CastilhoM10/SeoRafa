import { loadEnv, type Env } from '../config/env';

export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: 'test',
    APP_URL: 'http://localhost:5173',
    API_URL: 'http://localhost:3333',
    DATABASE_URL: 'postgresql://seorafa:seorafa@localhost:5432/seorafa_test',
    ...overrides,
  });
}
