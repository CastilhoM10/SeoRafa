import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app';
import { sha256 } from '../../lib/crypto';
import { createTestPrisma, createUser, resetDb } from '../../test/db';
import { testEnv } from '../../test/env';
import { createFakeGoogle, TEST_CLIENT_ID, type FakeGoogle } from '../../test/fake-google';
import { createIdTokenVerifier } from './id-token';

const prisma = createTestPrisma();
let google: FakeGoogle;
let app: FastifyInstance;

const APP_URL = 'http://localhost:5173';
const SUPERADMIN = 'chefe@gmail.com';
const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

beforeAll(async () => {
  google = await createFakeGoogle();
  app = await buildApp(testEnv({ SUPERADMIN_EMAILS: SUPERADMIN }), {
    google: google.client,
    verifyIdToken: createIdTokenVerifier({ clientId: TEST_CLIENT_ID, jwks: google.jwks }),
  });
});
/** Each test logs in from its own IP so the 10/min login rate limit does not leak across tests. */
let ip = '';
let ipSeq = 0;
beforeEach(async () => {
  await resetDb(prisma);
  google.client.codes.clear();
  ip = `10.0.0.${++ipSeq}`;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

/** Step 1: GET /api/auth/google → returns the state Google would echo back + the temp cookie. */
async function startLogin(returnTo?: string) {
  const res = await app.inject({
    method: 'GET',
    url: '/api/auth/google',
    query: returnTo === undefined ? {} : { returnTo },
    remoteAddress: ip,
  });
  expect(res.statusCode).toBe(302);
  const location = new URL(res.headers.location as string);
  const cookie = res.cookies.find((c) => c.name === 'oauth_tmp');
  return { res, location, state: location.searchParams.get('state') ?? '', cookie };
}

/** Step 2: Google redirects back to the callback with ?code&state. */
async function finishLogin(
  start: Awaited<ReturnType<typeof startLogin>>,
  idToken: Promise<string> | string,
  opts: { state?: string; sendCookie?: boolean; query?: Record<string, string> } = {},
) {
  google.client.codes.set('the-code', await idToken);
  return app.inject({
    method: 'GET',
    url: '/api/auth/google/callback',
    query: opts.query ?? { code: 'the-code', state: opts.state ?? start.state },
    cookies: opts.sendCookie === false || !start.cookie ? {} : { oauth_tmp: start.cookie.value },
    headers: { 'user-agent': CHROME },
    remoteAddress: ip,
  });
}

const cookieOf = (res: Awaited<ReturnType<typeof finishLogin>>, name: string) =>
  res.cookies.find((c) => c.name === name);

describe('GET /api/auth/google', () => {
  it('redirects to Google with state + PKCE and stores them in a short-lived cookie', async () => {
    const { location, state, cookie } = await startLogin('/agendar?service=abc');

    expect(location.origin).toBe('https://accounts.google.com');
    expect(state.length).toBeGreaterThan(20);
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');

    expect(cookie).toMatchObject({
      httpOnly: true,
      sameSite: 'Lax',
      path: '/api/auth/google',
      maxAge: 600,
    });
    const stored = JSON.parse(cookie?.value ?? '{}') as Record<string, string>;
    expect(stored).toMatchObject({ state, returnTo: '/agendar?service=abc' });
    expect(stored.verifier).toBe(google.client.lastVerifier);
  });

  it('sanitizes an external returnTo', async () => {
    const { cookie } = await startLogin('https://evil.com/phish');
    expect(JSON.parse(cookie?.value ?? '{}')).toMatchObject({ returnTo: '/' });
  });

  it('each login attempt gets a fresh state', async () => {
    const a = await startLogin();
    const b = await startLogin();
    expect(a.state).not.toBe(b.state);
  });
});

describe('GET /api/auth/google/callback', () => {
  it('first login: creates the client user + session, sets cookies, returns to returnTo', async () => {
    const start = await startLogin('/agendar?service=abc');
    const res = await finishLogin(
      start,
      google.signIdToken({ sub: 'g-1', email: 'Ana@Gmail.com', name: 'Ana' }),
    );

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe(`${APP_URL}/agendar?service=abc`);

    const user = await prisma.user.findUniqueOrThrow({
      where: { googleSub: 'g-1' },
      include: { roles: true, sessions: true },
    });
    expect(user).toMatchObject({ email: 'ana@gmail.com', name: 'Ana' });
    expect(user.lastLoginAt).not.toBeNull();
    expect(user.roles.map((r) => r.role)).toEqual(['client']);
    expect(user.sessions).toHaveLength(1);
    expect(user.sessions[0]?.deviceLabel).toBe('Chrome · Windows');

    const at = cookieOf(res, 'sr_at');
    const rt = cookieOf(res, 'sr_rt');
    expect(at).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });
    expect(rt).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/api/auth' });
    expect(user.sessions[0]?.accessHash).toBe(sha256(at?.value ?? ''));
    expect(user.sessions[0]?.refreshHash).toBe(sha256(rt?.value ?? ''));

    // the temp cookie is cleared
    expect(cookieOf(res, 'oauth_tmp')?.value).toBe('');

    // and the new access token works
    const ctx = await app.sessions.authenticate(at?.value ?? '');
    expect(ctx.user.email).toBe('ana@gmail.com');
  });

  it('returning user: same account, name kept, e-mail/avatar refreshed', async () => {
    const first = await startLogin();
    await finishLogin(
      first,
      google.signIdToken({ sub: 'g-2', name: 'Bruno', email: 'bruno@gmail.com' }),
    );
    await prisma.user.update({ where: { googleSub: 'g-2' }, data: { name: 'Bruno Silva' } });

    const second = await startLogin();
    await finishLogin(
      second,
      google.signIdToken({
        sub: 'g-2',
        name: 'Bruno',
        email: 'bruno.novo@gmail.com',
        picture: 'https://lh3.googleusercontent.com/a/new',
      }),
    );

    const users = await prisma.user.findMany({ include: { sessions: true } });
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({
      name: 'Bruno Silva',
      email: 'bruno.novo@gmail.com',
      avatarUrl: 'https://lh3.googleusercontent.com/a/new',
    });
    expect(users[0]?.sessions).toHaveLength(2);
  });

  it('grants superadmin from the allowlist and removes it when no longer listed', async () => {
    const s1 = await startLogin();
    await finishLogin(s1, google.signIdToken({ sub: 'g-boss', email: SUPERADMIN }));
    const roles = async () =>
      (await prisma.userRole.findMany({ where: { user: { googleSub: 'g-boss' } } }))
        .map((r) => r.role)
        .sort();
    expect(await roles()).toEqual(['client', 'superadmin']);

    // the same Google account now has a different e-mail, not in the allowlist
    const s2 = await startLogin();
    await finishLogin(s2, google.signIdToken({ sub: 'g-boss', email: 'ex-chefe@gmail.com' }));
    expect(await roles()).toEqual(['client']);
  });

  it.each([
    ['state mismatch (CSRF)', { state: 'forged-state' }, 'invalid'],
    ['missing temp cookie', { sendCookie: false }, 'expired'],
    ['user denied consent', { query: { error: 'access_denied' } }, 'cancelled'],
  ])('%s → back to the site with login_error, no session', async (_label, opts, code) => {
    const start = await startLogin('/agendar');
    const res = await finishLogin(start, google.signIdToken(), opts);

    expect(res.statusCode).toBe(302);
    const location = new URL(res.headers.location as string);
    expect(location.origin).toBe(APP_URL);
    expect(location.searchParams.get('login_error')).toBe(code);
    expect(cookieOf(res, 'sr_at')).toBeUndefined();
    expect(await prisma.session.count()).toBe(0);
  });

  it.each([
    [
      'unverified e-mail',
      (g: FakeGoogle) => g.signIdToken({ email_verified: false }),
      'unverified',
    ],
    [
      'token for another app',
      (g: FakeGoogle) => g.signIdToken({}, { aud: 'other-app' }),
      'invalid',
    ],
    ['forged signature', (g: FakeGoogle) => g.signIdToken({}, { key: 'foreign' }), 'invalid'],
  ] as const)('%s → login_error=$2', async (_label, makeToken, code) => {
    const start = await startLogin();
    const res = await finishLogin(start, makeToken(google));
    expect(new URL(res.headers.location as string).searchParams.get('login_error')).toBe(code);
    expect(await prisma.user.count()).toBe(0);
  });

  it('rejects a code Google does not accept', async () => {
    const start = await startLogin();
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/google/callback',
      query: { code: 'unknown-code', state: start.state },
      cookies: { oauth_tmp: start.cookie?.value ?? '' },
      remoteAddress: ip,
    });
    expect(new URL(res.headers.location as string).searchParams.get('login_error')).toBe('invalid');
  });

  it('blocked users cannot log in', async () => {
    await createUser(prisma, { email: 'bloqueado@gmail.com', isBlocked: true });
    await prisma.user.updateMany({
      where: { email: 'bloqueado@gmail.com' },
      data: { googleSub: 'g-blocked' },
    });

    const start = await startLogin();
    const res = await finishLogin(
      start,
      google.signIdToken({ sub: 'g-blocked', email: 'bloqueado@gmail.com' }),
    );
    expect(new URL(res.headers.location as string).searchParams.get('login_error')).toBe('blocked');
    expect(await prisma.session.count()).toBe(0);
  });

  it('an e-mail already used by another Google account is refused', async () => {
    await createUser(prisma, { email: 'dono@gmail.com' });
    const start = await startLogin();
    const res = await finishLogin(
      start,
      google.signIdToken({ sub: 'g-other', email: 'dono@gmail.com' }),
    );
    expect(new URL(res.headers.location as string).searchParams.get('login_error')).toBe('invalid');
  });
});

describe('rate limit', () => {
  it('allows 10 login attempts per minute per IP, then 429', async () => {
    const hit = () =>
      app.inject({ method: 'GET', url: '/api/auth/google', remoteAddress: '10.9.9.9' });
    for (let i = 0; i < 10; i++) expect((await hit()).statusCode).toBe(302);
    const blocked = await hit();
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
  });
});

describe('without Google credentials', () => {
  it('sends the user back with login_error=unavailable', async () => {
    const bare = await buildApp(testEnv(), { google: null });
    const res = await bare.inject({
      method: 'GET',
      url: '/api/auth/google',
      query: { returnTo: '/agendar' },
    });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe(`${APP_URL}/agendar?login_error=unavailable`);
    await bare.close();
  });
});
