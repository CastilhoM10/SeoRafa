/**
 * Opaque-token sessions with rotation and reuse detection (seção 10.2, ADR-004).
 *
 * - Tokens are random 256-bit strings; the database only stores their SHA-256.
 * - Access token: short-lived (ACCESS_TTL_MIN). Refresh token: REFRESH_TTL_DAYS, sliding.
 * - Every refresh rotates BOTH tokens and moves the old refresh hash to refresh_token_history.
 * - Presenting a refresh token that is already in the history = reuse (likely theft):
 *   every session of that user is revoked. Exception: a reuse within REUSE_GRACE_SECONDS
 *   is treated as a benign race (two tabs refreshing at once) and only answered with 401.
 */
import { randomUUID } from 'node:crypto';
import type { Role } from '@seorafa/shared';
import { generateToken, sha256 } from '../../lib/crypto';
import { AppError } from '../../lib/app-error';
import { deviceLabel } from '../../lib/device-label';
import type { PrismaClient } from '../../lib/prisma';

export const REVOKE_REASONS = [
  'logout',
  'reuse_detected',
  'device_limit',
  'admin',
  'blocked',
] as const;
export type RevokeReason = (typeof REVOKE_REASONS)[number];

/** Within this window, reusing a just-rotated refresh token is a race, not an attack. */
export const REUSE_GRACE_SECONDS = 10;
/** last_seen_at is written at most once per this interval. */
const LAST_SEEN_THROTTLE_MS = 60_000;
const MAX_USER_AGENT_LENGTH = 512;

export interface SessionConfig {
  accessTtlMin: number;
  refreshTtlDays: number;
}

export interface SessionDeps {
  prisma: PrismaClient;
  config: SessionConfig;
  /** Injectable clock, for tests. */
  now?: () => Date;
}

export interface ClientMeta {
  userAgent?: string | null;
  ip?: string | null;
}

export interface IssuedTokens {
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: Date;
  refreshExpiresAt: Date;
}

export interface AuthContext {
  sessionId: string;
  familyId: string;
  user: {
    id: string;
    email: string;
    name: string;
    avatarUrl: string | null;
    roles: Role[];
  };
}

const unauthenticated = () => new AppError('UNAUTHENTICATED', 401, 'Faça login para continuar');

export function createSessionService({ prisma, config, now = () => new Date() }: SessionDeps) {
  function issue(at: Date) {
    const accessToken = generateToken();
    const refreshToken = generateToken();
    return {
      accessToken,
      refreshToken,
      accessHash: sha256(accessToken),
      refreshHash: sha256(refreshToken),
      accessExpiresAt: new Date(at.getTime() + config.accessTtlMin * 60_000),
      refreshExpiresAt: new Date(at.getTime() + config.refreshTtlDays * 86_400_000),
    };
  }

  function metaFields(meta: ClientMeta) {
    const userAgent = meta.userAgent?.slice(0, MAX_USER_AGENT_LENGTH) ?? null;
    return { userAgent, deviceLabel: deviceLabel(userAgent), ip: meta.ip ?? null };
  }

  async function create(userId: string, meta: ClientMeta = {}): Promise<IssuedTokens> {
    const t = issue(now());
    const session = await prisma.session.create({
      data: {
        userId,
        familyId: randomUUID(),
        accessHash: t.accessHash,
        refreshHash: t.refreshHash,
        accessExpiresAt: t.accessExpiresAt,
        refreshExpiresAt: t.refreshExpiresAt,
        lastSeenAt: now(),
        ...metaFields(meta),
      },
      select: { id: true },
    });
    return {
      sessionId: session.id,
      accessToken: t.accessToken,
      refreshToken: t.refreshToken,
      accessExpiresAt: t.accessExpiresAt,
      refreshExpiresAt: t.refreshExpiresAt,
    };
  }

  /** Resolves an access token to its session + user, or throws 401. */
  async function authenticate(accessToken: string): Promise<AuthContext> {
    const session = await prisma.session.findUnique({
      where: { accessHash: sha256(accessToken) },
      include: { user: { include: { roles: { select: { role: true } } } } },
    });
    if (!session || session.revokedAt) throw unauthenticated();

    const { user } = session;
    if (user.deletedAt) throw unauthenticated();
    if (user.isBlocked) {
      await revoke(session.id, 'blocked');
      throw unauthenticated();
    }

    const at = now();
    if (session.accessExpiresAt <= at) {
      throw new AppError('TOKEN_EXPIRED', 401, 'Sessão expirada');
    }

    if (at.getTime() - session.lastSeenAt.getTime() >= LAST_SEEN_THROTTLE_MS) {
      await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: at } });
    }

    return {
      sessionId: session.id,
      familyId: session.familyId,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        roles: user.roles.map((r) => r.role),
      },
    };
  }

  /** Rotates both tokens. Detects refresh-token reuse. */
  async function refresh(refreshToken: string, meta: ClientMeta = {}): Promise<IssuedTokens> {
    const oldHash = sha256(refreshToken);
    const at = now();

    const session = await prisma.session.findUnique({
      where: { refreshHash: oldHash },
      include: { user: { select: { isBlocked: true, deletedAt: true } } },
    });

    if (!session) return handleUnknownRefresh(oldHash, at);

    if (session.revokedAt || session.refreshExpiresAt <= at) throw unauthenticated();
    if (session.user.deletedAt) throw unauthenticated();
    if (session.user.isBlocked) {
      await revoke(session.id, 'blocked');
      throw unauthenticated();
    }

    const t = issue(at);
    await prisma.$transaction(async (tx) => {
      // Conditional update: if a concurrent request rotated first, this matches nothing.
      const updated = await tx.session.updateMany({
        where: { id: session.id, refreshHash: oldHash, revokedAt: null },
        data: {
          accessHash: t.accessHash,
          refreshHash: t.refreshHash,
          accessExpiresAt: t.accessExpiresAt,
          refreshExpiresAt: t.refreshExpiresAt,
          lastSeenAt: at,
          ...(meta.ip ? { ip: meta.ip } : {}),
        },
      });
      if (updated.count === 0) throw refreshConflict();

      await tx.refreshTokenHistory.create({
        data: { refreshHash: oldHash, familyId: session.familyId, usedAt: at },
      });
    });

    return {
      sessionId: session.id,
      accessToken: t.accessToken,
      refreshToken: t.refreshToken,
      accessExpiresAt: t.accessExpiresAt,
      refreshExpiresAt: t.refreshExpiresAt,
    };
  }

  async function handleUnknownRefresh(hash: string, at: Date): Promise<never> {
    const used = await prisma.refreshTokenHistory.findUnique({ where: { refreshHash: hash } });
    if (!used) throw unauthenticated();

    if (at.getTime() - used.usedAt.getTime() <= REUSE_GRACE_SECONDS * 1000) {
      throw refreshConflict();
    }

    const owner = await prisma.session.findFirst({
      where: { familyId: used.familyId },
      select: { userId: true },
    });
    if (owner) await revokeAllForUser(owner.userId, 'reuse_detected');
    throw new AppError(
      'REFRESH_REUSE',
      401,
      'Sessão encerrada por segurança. Faça login novamente',
    );
  }

  async function revoke(sessionId: string, reason: RevokeReason): Promise<void> {
    await prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: now(), revokedReason: reason },
    });
  }

  /**
   * Logout: revokes the session owning either token, even if the access token already expired.
   * Returns whether an active session was found.
   */
  async function revokeByTokens(
    tokens: { accessToken?: string; refreshToken?: string },
    reason: RevokeReason,
  ): Promise<boolean> {
    const or = [
      ...(tokens.accessToken ? [{ accessHash: sha256(tokens.accessToken) }] : []),
      ...(tokens.refreshToken ? [{ refreshHash: sha256(tokens.refreshToken) }] : []),
    ];
    if (or.length === 0) return false;
    const res = await prisma.session.updateMany({
      where: { OR: or, revokedAt: null },
      data: { revokedAt: now(), revokedReason: reason },
    });
    return res.count > 0;
  }

  async function revokeAllForUser(userId: string, reason: RevokeReason): Promise<number> {
    const res = await prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now(), revokedReason: reason },
    });
    return res.count;
  }

  return { create, authenticate, refresh, revoke, revokeByTokens, revokeAllForUser };
}

/** Another request rotated this token a moment ago; the client should retry with its new cookies. */
const refreshConflict = () =>
  new AppError('REFRESH_CONFLICT', 401, 'Sessão atualizada em outra aba, tente novamente');

export type SessionService = ReturnType<typeof createSessionService>;
