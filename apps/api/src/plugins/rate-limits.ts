/**
 * Rate limits (seção 11.1), all in one place.
 *
 * Per IP — route config, replaces the global limit on that route:
 *   app.get('/auth/google', { config: { rateLimit: RATE_LIMITS.login } }, ...)
 *
 * Per user — an extra check AFTER authentication; the global per-IP limit still applies:
 *   app.post('/me/appointments',
 *     { preHandler: [authenticate, perUserRateLimit(app, 'booking')] }, ...)
 *
 * Counters live in memory (one API process). Moving to several processes → Redis store.
 */
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import { AppError } from '../lib/app-error';
import { requireAuth } from './auth';

export const RATE_LIMITS = {
  /** Every route, per IP. */
  global: { max: 300, timeWindow: '1 minute' },
  /** Google OAuth start + callback, per IP. */
  login: { max: 10, timeWindow: '1 minute' },
  /** Token refresh, per IP. Not in the doc: generous, a normal tab refreshes every 15 min. */
  refresh: { max: 30, timeWindow: '1 minute' },
  /** Per user. */
  booking: { max: 10, timeWindow: '1 hour' },
  review: { max: 5, timeWindow: '1 day' },
  upload: { max: 30, timeWindow: '1 hour' },
} as const;

export type PerUserLimit = 'booking' | 'review' | 'upload';

export function perUserRateLimit(
  app: FastifyInstance,
  name: PerUserLimit,
): preHandlerAsyncHookHandler {
  const { max, timeWindow } = RATE_LIMITS[name];
  const check = app.createRateLimit({
    max,
    timeWindow,
    keyGenerator: (req) => `${name}:${req.auth?.user.id ?? `ip:${req.ip}`}`,
  });

  return async function perUserRateLimitHandler(req, reply) {
    requireAuth(req); // must run after `authenticate`
    const res = await check(req);
    if (!res.isAllowed && res.isExceeded) {
      void reply.header('retry-after', String(res.ttlInSeconds));
      throw new AppError('RATE_LIMITED', 429, 'Muitas requisições, tente mais tarde');
    }
  };
}
