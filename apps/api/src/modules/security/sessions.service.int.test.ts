import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { sha256 } from '../../lib/crypto';
import { createTestPrisma, createUser, resetDb } from '../../test/db';
import { createSessionService, REUSE_GRACE_SECONDS } from './sessions.service';

const prisma = createTestPrisma();
const config = { accessTtlMin: 15, refreshTtlDays: 30 };

/** Controllable clock. */
let clock = new Date('2027-01-05T12:00:00Z');
const advance = (ms: number) => (clock = new Date(clock.getTime() + ms));
const MIN = 60_000;
const DAY = 86_400_000;

const sessions = createSessionService({ prisma, config, now: () => clock });

const CHROME_WIN =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

beforeEach(async () => {
  await resetDb(prisma);
  clock = new Date('2027-01-05T12:00:00Z');
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe('create', () => {
  it('stores only hashes, never the tokens', async () => {
    const user = await createUser(prisma);
    const t = await sessions.create(user.id, { userAgent: CHROME_WIN, ip: '203.0.113.7' });

    const row = await prisma.session.findUniqueOrThrow({ where: { id: t.sessionId } });
    expect(row.accessHash).toBe(sha256(t.accessToken));
    expect(row.refreshHash).toBe(sha256(t.refreshToken));
    expect(JSON.stringify(row)).not.toContain(t.accessToken);
    expect(JSON.stringify(row)).not.toContain(t.refreshToken);
  });

  it('sets expirations, device label and ip', async () => {
    const user = await createUser(prisma);
    const t = await sessions.create(user.id, { userAgent: CHROME_WIN, ip: '203.0.113.7' });

    expect(t.accessExpiresAt.getTime() - clock.getTime()).toBe(15 * MIN);
    expect(t.refreshExpiresAt.getTime() - clock.getTime()).toBe(30 * DAY);

    const row = await prisma.session.findUniqueOrThrow({ where: { id: t.sessionId } });
    expect(row.deviceLabel).toBe('Chrome · Windows');
    expect(row.ip).toBe('203.0.113.7');
  });
});

describe('authenticate', () => {
  it('returns the user with roles', async () => {
    const user = await createUser(prisma, { roles: ['client', 'barber'] });
    const t = await sessions.create(user.id);

    const ctx = await sessions.authenticate(t.accessToken);
    expect(ctx.sessionId).toBe(t.sessionId);
    expect(ctx.user.id).toBe(user.id);
    expect(ctx.user.roles.sort()).toEqual(['barber', 'client']);
  });

  it('rejects unknown tokens', async () => {
    await expect(sessions.authenticate('nope')).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
      statusCode: 401,
    });
  });

  it('answers TOKEN_EXPIRED after the access TTL', async () => {
    const user = await createUser(prisma);
    const t = await sessions.create(user.id);
    advance(15 * MIN);
    await expect(sessions.authenticate(t.accessToken)).rejects.toMatchObject({
      code: 'TOKEN_EXPIRED',
    });
  });

  it('rejects revoked sessions', async () => {
    const user = await createUser(prisma);
    const t = await sessions.create(user.id);
    await sessions.revoke(t.sessionId, 'logout');
    await expect(sessions.authenticate(t.accessToken)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });

  it('revokes the session of a blocked user', async () => {
    const user = await createUser(prisma);
    const t = await sessions.create(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { isBlocked: true } });

    await expect(sessions.authenticate(t.accessToken)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
    const row = await prisma.session.findUniqueOrThrow({ where: { id: t.sessionId } });
    expect(row.revokedReason).toBe('blocked');
  });

  it('throttles last_seen_at updates to once a minute', async () => {
    const user = await createUser(prisma);
    const t = await sessions.create(user.id);
    const seen = async () =>
      (await prisma.session.findUniqueOrThrow({ where: { id: t.sessionId } })).lastSeenAt;

    const first = await seen();
    advance(30_000);
    await sessions.authenticate(t.accessToken);
    expect(await seen()).toEqual(first);

    advance(31_000);
    await sessions.authenticate(t.accessToken);
    expect(await seen()).toEqual(clock);
  });
});

describe('refresh', () => {
  it('rotates both tokens and invalidates the old ones', async () => {
    const user = await createUser(prisma);
    const t1 = await sessions.create(user.id);
    advance(16 * MIN);

    const t2 = await sessions.refresh(t1.refreshToken);
    expect(t2.sessionId).toBe(t1.sessionId);
    expect(t2.accessToken).not.toBe(t1.accessToken);
    expect(t2.refreshToken).not.toBe(t1.refreshToken);

    await expect(sessions.authenticate(t1.accessToken)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
    expect((await sessions.authenticate(t2.accessToken)).user.id).toBe(user.id);

    const history = await prisma.refreshTokenHistory.findUnique({
      where: { refreshHash: sha256(t1.refreshToken) },
    });
    expect(history).not.toBeNull();
  });

  it('slides the refresh expiration', async () => {
    const user = await createUser(prisma);
    const t1 = await sessions.create(user.id);
    advance(20 * DAY);
    const t2 = await sessions.refresh(t1.refreshToken);
    expect(t2.refreshExpiresAt.getTime() - clock.getTime()).toBe(30 * DAY);
  });

  it('rejects an expired refresh token', async () => {
    const user = await createUser(prisma);
    const t = await sessions.create(user.id);
    advance(30 * DAY);
    await expect(sessions.refresh(t.refreshToken)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });

  it('rejects unknown refresh tokens without side effects', async () => {
    const user = await createUser(prisma);
    const t = await sessions.create(user.id);
    await expect(sessions.refresh('nope')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect((await sessions.authenticate(t.accessToken)).user.id).toBe(user.id);
  });

  it('REUSE: revokes every session of the user (all devices)', async () => {
    const user = await createUser(prisma);
    const other = await createUser(prisma);
    const phone = await sessions.create(user.id);
    const laptop = await sessions.create(user.id);
    const someoneElse = await sessions.create(other.id);

    await sessions.refresh(phone.refreshToken); // legit rotation
    advance((REUSE_GRACE_SECONDS + 1) * 1000);

    // attacker replays the stolen, already-rotated token
    await expect(sessions.refresh(phone.refreshToken)).rejects.toMatchObject({
      code: 'REFRESH_REUSE',
      statusCode: 401,
    });

    const rows = await prisma.session.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row.revokedReason).toBe('reuse_detected');
    await expect(sessions.authenticate(laptop.accessToken)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });

    // other users are untouched
    expect((await sessions.authenticate(someoneElse.accessToken)).user.id).toBe(other.id);
  });

  it('reuse within the grace window is a race: 401 without revoking', async () => {
    const user = await createUser(prisma);
    const t1 = await sessions.create(user.id);
    const t2 = await sessions.refresh(t1.refreshToken);
    advance(2_000);

    await expect(sessions.refresh(t1.refreshToken)).rejects.toMatchObject({
      code: 'REFRESH_CONFLICT',
    });
    expect((await sessions.authenticate(t2.accessToken)).user.id).toBe(user.id);
  });

  it('concurrent refreshes with the same token: exactly one wins', async () => {
    const user = await createUser(prisma);
    const t = await sessions.create(user.id);

    const results = await Promise.allSettled([
      sessions.refresh(t.refreshToken),
      sessions.refresh(t.refreshToken),
      sessions.refresh(t.refreshToken),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    for (const r of failed) expect(r.reason).toMatchObject({ code: 'REFRESH_CONFLICT' });

    const row = await prisma.session.findUniqueOrThrow({ where: { id: t.sessionId } });
    expect(row.revokedAt).toBeNull();
  });

  it('a blocked user cannot refresh', async () => {
    const user = await createUser(prisma);
    const t = await sessions.create(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { isBlocked: true } });
    await expect(sessions.refresh(t.refreshToken)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });
});

describe('revokeAllForUser', () => {
  it('revokes only active sessions of that user and returns the count', async () => {
    const user = await createUser(prisma);
    const a = await sessions.create(user.id);
    await sessions.create(user.id);
    await sessions.revoke(a.sessionId, 'logout');

    expect(await sessions.revokeAllForUser(user.id, 'admin')).toBe(1);
    const reasons = (await prisma.session.findMany({ where: { userId: user.id } }))
      .map((s) => s.revokedReason)
      .sort();
    expect(reasons).toEqual(['admin', 'logout']);
  });
});
