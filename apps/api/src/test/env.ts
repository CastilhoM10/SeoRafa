import { loadEnv, type Env } from '../config/env';
import { TEST_DATABASE_URL } from './db';

export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: 'test',
    APP_URL: 'http://localhost:5173',
    API_URL: 'http://localhost:3333',
    DATABASE_URL: TEST_DATABASE_URL,
    ...overrides,
  });
}
