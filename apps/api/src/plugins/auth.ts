/**
 * Request authentication from the `sr_at` cookie (seção 10.2).
 *
 *   app.get('/x', { preHandler: authenticate }, (req) => requireAuth(req).user.id)
 *
 * Item 1.6 adds requireRole + Origin checks on top of this.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { AppError } from '../lib/app-error';
import { ACCESS_COOKIE } from '../modules/auth/cookies';
import type { AuthContext } from '../modules/security/sessions.service';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by `authenticate`; null on public routes. */
    auth: AuthContext | null;
  }
}

export function registerAuth(app: FastifyInstance): void {
  app.decorateRequest('auth', null);
}

/** preHandler: 401 UNAUTHENTICATED / TOKEN_EXPIRED, otherwise fills `req.auth`. */
export async function authenticate(req: FastifyRequest): Promise<void> {
  const token = req.cookies[ACCESS_COOKIE];
  if (!token) throw new AppError('UNAUTHENTICATED', 401, 'Faça login para continuar');
  req.auth = await req.server.sessions.authenticate(token);
}

/** Use inside handlers behind `authenticate`. */
export function requireAuth(req: FastifyRequest): AuthContext {
  if (!req.auth) throw new AppError('UNAUTHENTICATED', 401, 'Faça login para continuar');
  return req.auth;
}
