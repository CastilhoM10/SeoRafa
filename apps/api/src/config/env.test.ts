import { describe, expect, it } from 'vitest';
import { loadEnv } from './env';

const base = {
  APP_URL: 'http://localhost:5173',
  API_URL: 'http://localhost:3333',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
};

describe('loadEnv', () => {
  it('fails when a required variable is missing', () => {
    expect(() => loadEnv({ APP_URL: base.APP_URL })).toThrow(/DATABASE_URL/);
  });

  it('parses CSV lists and lowercases e-mails', () => {
    const env = loadEnv({ ...base, SUPERADMIN_EMAILS: 'A@x.com, b@y.com ,' });
    expect(env.SUPERADMIN_EMAILS).toEqual(['a@x.com', 'b@y.com']);
  });

  it('treats empty strings as unset', () => {
    expect(loadEnv({ ...base, GOOGLE_CLIENT_ID: '' }).GOOGLE_CLIENT_ID).toBeUndefined();
  });

  it('requires secure cookies in production', () => {
    expect(() => loadEnv({ ...base, NODE_ENV: 'production' })).toThrow(/COOKIE_SECURE/);
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', COOKIE_SECURE: 'true' })).not.toThrow();
  });
});
