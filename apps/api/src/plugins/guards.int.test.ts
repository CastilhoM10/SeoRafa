/**
 * Item 1.6: requireRole, Origin check (CSRF) and per-user rate limits, exercised through
 * throwaway routes registered on a real app (real sessions in the test database).
 */
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '@seorafa/shared';
import { buildApp } from '../app';
import { createTestPrisma, createUser, resetDb } from '../test/db';
import { testEnv } from '../test/env';
import { authenticate, requireAuth, requireRole } from './auth';
import { perUserRateLimit, RATE_LIMITS } from './rate-limits';

const APP_ORIGIN = 'http://localhost:5173'; // testEnv APP_URL
const prisma = createTestPrisma();
let app: FastifyInstance;
let clock = new Date('2027-01-05T12:00:00Z');

beforeAll(async () => {
  app = await buildApp(testEnv(), { google: null, now: () => clock });
  const ok = () => ({ ok: true });
  app.get('/test/owner', { preHandler: requireRole('owner') }, ok);
  app.get('/test/super', { preHandler: requireRole('superadmin') }, ok);
  app.get('/test/barber', { preHandler: requireRole('barber') }, ok);
  app.get('/test/staff', { preHandler: requireRole('barber', 'owner') }, ok);
  app.get('/test/open', ok);
  app.post('/test/open', ok);
  app.post(
    '/test/book',
    { preHandler: [authenticate, perUserRateLimit(app, 'booking')] },
    (req) => ({ user: requireAuth(req).user.id }),
  );
});
beforeEach(async () => {
  await resetDb(prisma);
  clock = new Date('2027-01-05T12:00:00Z');
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

async function cookiesFor(roles: Role[], extra: { isBlocked?: boolean } = {}) {
  const user = await createUser(prisma, { roles, ...extra });
  const t = await app.sessions.create(user.id);
  return { user, cookies: { sr_at: t.accessToken } };
}
const get = (url: string, cookies: Record<string, string> = {}) =>
  app.inject({ method: 'GET', url, cookies });
const code = (res: LightMyRequestResponse) => res.json<{ error: { code: string } }>().error.code;

describe('requireRole', () => {
  const matrix: { roles: Role[]; allowed: string[]; denied: string[] }[] = [
    {
      roles: ['client'],
      allowed: [],
      denied: ['/test/owner', '/test/super', '/test/barber', '/test/staff'],
    },
    {
      roles: ['client', 'barber'],
      allowed: ['/test/barber', '/test/staff'],
      denied: ['/test/owner', '/test/super'],
    },
    {
      roles: ['client', 'owner'],
      allowed: ['/test/owner', '/test/staff'],
      denied: ['/test/super', '/test/barber'],
    },
    {
      roles: ['client', 'superadmin'],
      allowed: ['/test/owner', '/test/super', '/test/staff'],
      denied: ['/test/barber'],
    },
  ];

  it.each(matrix)('$roles', async ({ roles, allowed, denied }) => {
    const { cookies } = await cookiesFor(roles);
    for (const url of allowed) expect((await get(url, cookies)).statusCode, url).toBe(200);
    for (const url of denied) {
      const res = await get(url, cookies);
      expect(res.statusCode, url).toBe(403);
      expect(code(res)).toBe('FORBIDDEN');
    }
  });

  it('401 (not 403) when not logged in, so the front sends the user to login', async () => {
    const res = await get('/test/owner');
    expect(res.statusCode).toBe(401);
    expect(code(res)).toBe('UNAUTHENTICATED');
  });

  it('401 TOKEN_EXPIRED (not 403) with an expired access token', async () => {
    const { cookies } = await cookiesFor(['owner']);
    clock = new Date(clock.getTime() + 16 * 60_000);
    expect(code(await get('/test/owner', cookies))).toBe('TOKEN_EXPIRED');
  });

  it('roles are read on every request: removing one takes effect immediately', async () => {
    const { user, cookies } = await cookiesFor(['client', 'owner']);
    expect((await get('/test/owner', cookies)).statusCode).toBe(200);
    await prisma.userRole.delete({ where: { userId_role: { userId: user.id, role: 'owner' } } });
    expect((await get('/test/owner', cookies)).statusCode).toBe(403);
  });

  it('a blocked user is logged out, whatever the roles', async () => {
    const { user, cookies } = await cookiesFor(['superadmin']);
    await prisma.user.update({ where: { id: user.id }, data: { isBlocked: true } });
    expect(code(await get('/test/super', cookies))).toBe('UNAUTHENTICATED');
  });
});

describe('Origin check (CSRF)', () => {
  const post = (origin?: string) =>
    app.inject({
      method: 'POST',
      url: '/test/open',
      headers: origin === undefined ? {} : { origin },
    });

  it('accepts a POST from the site', async () => {
    expect((await post(APP_ORIGIN)).statusCode).toBe(200);
  });

  it.each([
    ['missing', undefined],
    ['another site', 'https://evil.example'],
    ['null (sandboxed iframe, file://)', 'null'],
    ['look-alike host', 'http://localhost:5173.evil.example'],
    ['other scheme', 'https://localhost:5173'],
    ['other port', 'http://localhost:5174'],
  ])('refuses a POST with Origin %s', async (_label, origin) => {
    const res = await post(origin);
    expect(res.statusCode).toBe(403);
    expect(code(res)).toBe('BAD_ORIGIN');
  });

  it('GET needs no Origin', async () => {
    expect((await get('/test/open')).statusCode).toBe(200);
  });

  it('a cross-site logout does nothing (session stays valid)', async () => {
    const { cookies } = await cookiesFor(['client']);
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      cookies,
      headers: { origin: 'https://evil.example' },
    });
    expect(res.statusCode).toBe(403);
    expect((await get('/api/auth/me', cookies)).statusCode).toBe(200);
  });
});

describe('perUserRateLimit', () => {
  const book = (cookies: Record<string, string>, remoteAddress = '10.1.0.1') =>
    app.inject({
      method: 'POST',
      url: '/test/book',
      cookies,
      remoteAddress,
      headers: { origin: APP_ORIGIN },
    });

  it(`booking: ${RATE_LIMITS.booking.max}/h per user, across IPs; other users unaffected`, async () => {
    const ana = await cookiesFor(['client']);
    const bia = await cookiesFor(['client']);

    for (let i = 0; i < RATE_LIMITS.booking.max; i++) {
      expect((await book(ana.cookies, `10.1.0.${i + 1}`)).statusCode).toBe(200);
    }
    const blocked = await book(ana.cookies, '10.9.9.9'); // a new IP does not help
    expect(blocked.statusCode).toBe(429);
    expect(code(blocked)).toBe('RATE_LIMITED');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

    expect((await book(bia.cookies)).statusCode).toBe(200);
  });

  it('unauthenticated calls get 401 and are not counted', async () => {
    for (let i = 0; i < RATE_LIMITS.booking.max + 2; i++) {
      expect((await book({})).statusCode).toBe(401);
    }
  });
});
