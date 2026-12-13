/**
 * Session endpoints (seção 9.1 / 10.2).
 *
 *   POST /api/auth/refresh  → rotates both tokens (sr_rt cookie) — 204 + new cookies
 *   POST /api/auth/logout   → revokes the current session — 204, always clears cookies
 *   GET  /api/auth/me       → current user + roles, or 401
 */
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { MeResponse } from '@seorafa/shared';
import { AppError } from '../../lib/app-error';
import { authenticate, requireAuth } from '../../plugins/auth';
import { ACCESS_COOKIE, clearSessionCookies, REFRESH_COOKIE, setSessionCookies } from './cookies';

const REFRESH_RATE_LIMIT = { max: 30, timeWindow: '1 minute' } as const;

const noStore = (reply: FastifyReply) => reply.header('Cache-Control', 'no-store');

export function sessionRoutes(app: FastifyInstance, opts: { cookieSecure: boolean }): void {
  const secure = opts.cookieSecure;

  app.post('/auth/refresh', { config: { rateLimit: REFRESH_RATE_LIMIT } }, async (req, reply) => {
    noStore(reply);
    const refreshToken = req.cookies[REFRESH_COOKIE];
    if (!refreshToken) throw new AppError('UNAUTHENTICATED', 401, 'Faça login para continuar');

    try {
      const tokens = await app.sessions.refresh(refreshToken, {
        userAgent: req.headers['user-agent'] ?? null,
        ip: req.ip,
      });
      setSessionCookies(reply, tokens, secure);
      return reply.status(204).send();
    } catch (err) {
      // REFRESH_CONFLICT: another tab/request already rotated and set NEW cookies in this
      // browser. Clearing cookies here would log the user out; just let the client retry.
      if (err instanceof AppError && err.code !== 'REFRESH_CONFLICT') {
        clearSessionCookies(reply, secure);
      }
      throw err;
    }
  });

  app.post('/auth/logout', async (req, reply) => {
    noStore(reply);
    const revoked = await app.sessions.revokeByTokens(
      { accessToken: req.cookies[ACCESS_COOKIE], refreshToken: req.cookies[REFRESH_COOKIE] },
      'logout',
    );
    if (revoked) req.log.info('session revoked by logout');
    // Idempotent: always clear the cookies, even if the session was already gone.
    clearSessionCookies(reply, secure);
    return reply.status(204).send();
  });

  app.get('/auth/me', { preHandler: authenticate }, (req, reply): MeResponse => {
    noStore(reply);
    const { user } = requireAuth(req);
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        roles: user.roles,
      },
    };
  });
}
