import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { meResponseSchema } from '@seorafa/shared';
import { buildApp } from '../../app';
import { createTestPrisma, createUser, resetDb } from '../../test/db';
import { testEnv } from '../../test/env';
import { REUSE_GRACE_SECONDS } from '../security/sessions.service';

const prisma = createTestPrisma();
let app: FastifyInstance;

let clock = new Date('2027-01-05T12:00:00Z');
const advance = (ms: number) => (clock = new Date(clock.getTime() + ms));
const MIN = 60_000;

beforeAll(async () => {
  app = await buildApp(testEnv(), { google: null, now: () => clock });
});
beforeEach(async () => {
  await resetDb(prisma);
  clock = new Date('2027-01-05T12:00:00Z');
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

/** A logged-in browser: cookies as the API would have set them. */
async function login(roles?: ('client' | 'barber' | 'owner' | 'superadmin')[]) {
  const user = await createUser(prisma, { name: 'Ana', email: 'ana@gmail.com', roles });
  const t = await app.sessions.create(user.id);
  return { user, cookies: { sr_at: t.accessToken, sr_rt: t.refreshToken }, sessionId: t.sessionId };
}

const me = (cookies: Record<string, string>) =>
  app.inject({ method: 'GET', url: '/api/auth/me', cookies });
/** Browsers send Origin on every POST; the API refuses POSTs without it (CSRF). */
const APP_ORIGIN = 'http://localhost:5173';
const refresh = (cookies: Record<string, string>) =>
  app.inject({
    method: 'POST',
    url: '/api/auth/refresh',
    cookies,
    headers: { origin: APP_ORIGIN },
  });
const logout = (cookies: Record<string, string>) =>
  app.inject({ method: 'POST', url: '/api/auth/logout', cookies, headers: { origin: APP_ORIGIN } });

const errorCode = (res: LightMyRequestResponse) =>
  res.json<{ error: { code: string } }>().error.code;
const setCookie = (res: LightMyRequestResponse, name: string) =>
  res.cookies.find((c) => c.name === name);
/** Cookies the browser would hold after this response. */
const nextCookies = (res: LightMyRequestResponse) => ({
  sr_at: setCookie(res, 'sr_at')?.value ?? '',
  sr_rt: setCookie(res, 'sr_rt')?.value ?? '',
});

describe('GET /api/auth/me', () => {
  it('returns the user and roles', async () => {
    const { user, cookies } = await login(['client', 'owner']);
    const res = await me(cookies);

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = meResponseSchema.parse(res.json());
    expect(body.user).toMatchObject({ id: user.id, email: 'ana@gmail.com', name: 'Ana' });
    expect(body.user.roles.sort()).toEqual(['client', 'owner']);
  });

  it('401 UNAUTHENTICATED without a cookie or with a bogus one', async () => {
    expect(errorCode(await me({}))).toBe('UNAUTHENTICATED');
    const res = await me({ sr_at: 'bogus' });
    expect(res.statusCode).toBe(401);
    expect(errorCode(res)).toBe('UNAUTHENTICATED');
  });

  it('401 TOKEN_EXPIRED after 15 minutes (the front then refreshes)', async () => {
    const { cookies } = await login();
    advance(15 * MIN);
    const res = await me(cookies);
    expect(res.statusCode).toBe(401);
    expect(errorCode(res)).toBe('TOKEN_EXPIRED');
  });

  it('never leaks session internals', async () => {
    const { cookies } = await login();
    const text = (await me(cookies)).body;
    for (const secret of ['Hash', 'familyId', 'sessionId', cookies.sr_at, cookies.sr_rt]) {
      expect(text).not.toContain(secret);
    }
  });
});

describe('POST /api/auth/refresh', () => {
  it('204 + rotated cookies; the old access token stops working', async () => {
    const { cookies } = await login();
    advance(16 * MIN);

    const res = await refresh(cookies);
    expect(res.statusCode).toBe(204);
    const next = nextCookies(res);
    expect(next.sr_at).not.toBe(cookies.sr_at);
    expect(next.sr_rt).not.toBe(cookies.sr_rt);
    expect(setCookie(res, 'sr_rt')).toMatchObject({ path: '/api/auth', httpOnly: true });

    expect((await me(next)).statusCode).toBe(200);
    expect(errorCode(await me(cookies))).toBe('UNAUTHENTICATED');
  });

  it('401 without the refresh cookie', async () => {
    const res = await refresh({});
    expect(res.statusCode).toBe(401);
    expect(errorCode(res)).toBe('UNAUTHENTICATED');
  });

  it('REUSE: 401 REFRESH_REUSE, cookies cleared, every session of the user revoked', async () => {
    const { user, cookies } = await login();
    const otherDevice = await app.sessions.create(user.id);

    await refresh(cookies); // legit rotation
    advance((REUSE_GRACE_SECONDS + 1) * 1000);
    const res = await refresh(cookies); // stolen token replayed

    expect(res.statusCode).toBe(401);
    expect(errorCode(res)).toBe('REFRESH_REUSE');
    expect(setCookie(res, 'sr_at')?.value).toBe('');
    expect(setCookie(res, 'sr_rt')?.value).toBe('');
    expect(errorCode(await me({ sr_at: otherDevice.accessToken }))).toBe('UNAUTHENTICATED');
  });

  it('CONFLICT (two tabs at once): 401 REFRESH_CONFLICT and cookies are NOT cleared', async () => {
    const { cookies } = await login();
    const winner = await refresh(cookies);
    advance(1000);
    const loser = await refresh(cookies);

    expect(errorCode(loser)).toBe('REFRESH_CONFLICT');
    expect(setCookie(loser, 'sr_at')).toBeUndefined();
    expect(setCookie(loser, 'sr_rt')).toBeUndefined();
    // the winner's cookies (already in the browser) keep working
    expect((await me(nextCookies(winner))).statusCode).toBe(200);
  });

  it('an expired refresh token logs out (cookies cleared)', async () => {
    const { cookies } = await login();
    advance(31 * 24 * 60 * MIN);
    const res = await refresh(cookies);
    expect(errorCode(res)).toBe('UNAUTHENTICATED');
    expect(setCookie(res, 'sr_rt')?.value).toBe('');
  });
});

describe('POST /api/auth/logout', () => {
  it('revokes the session and clears both cookies', async () => {
    const { cookies, sessionId } = await login();
    const res = await logout(cookies);

    expect(res.statusCode).toBe(204);
    expect(setCookie(res, 'sr_at')).toMatchObject({ value: '', path: '/' });
    expect(setCookie(res, 'sr_rt')).toMatchObject({ value: '', path: '/api/auth' });

    const row = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    expect(row.revokedReason).toBe('logout');
    expect(errorCode(await me(cookies))).toBe('UNAUTHENTICATED');
    expect(errorCode(await refresh(cookies))).toBe('UNAUTHENTICATED');
  });

  it('works even after the access token expired', async () => {
    const { cookies, sessionId } = await login();
    advance(60 * MIN);
    expect((await logout(cookies)).statusCode).toBe(204);
    const row = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    expect(row.revokedAt).not.toBeNull();
  });

  it('only ends the current device', async () => {
    const { user, cookies } = await login();
    const phone = await app.sessions.create(user.id);
    await logout(cookies);
    expect((await me({ sr_at: phone.accessToken })).statusCode).toBe(200);
  });

  it('is idempotent without cookies', async () => {
    expect((await logout({})).statusCode).toBe(204);
  });
});

describe('full cycle', () => {
  it('me → expires → refresh → me → logout → me', async () => {
    const { cookies } = await login();
    expect((await me(cookies)).statusCode).toBe(200);

    advance(20 * MIN);
    expect(errorCode(await me(cookies))).toBe('TOKEN_EXPIRED');

    const r = await refresh(cookies);
    const fresh = nextCookies(r);
    expect((await me(fresh)).statusCode).toBe(200);

    await logout(fresh);
    expect(errorCode(await me(fresh))).toBe('UNAUTHENTICATED');
  });
});
