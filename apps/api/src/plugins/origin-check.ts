/**
 * CSRF defence, second layer (seção 11.1). The first is SameSite=Lax on the session cookies.
 *
 * Every state-changing request (anything but GET/HEAD/OPTIONS) must carry an `Origin`
 * header equal to APP_URL's origin. Browsers always send it on POST/PUT/PATCH/DELETE,
 * including same-origin fetches; a missing or `null` Origin is refused.
 *
 * GET routes must therefore never change state (the OAuth callback only reads its
 * one-time `state` cookie, which is the CSRF protection of that flow).
 */
import type { FastifyInstance } from 'fastify';
import { AppError } from '../lib/app-error';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function registerOriginCheck(app: FastifyInstance, appUrl: string): void {
  const allowed = new URL(appUrl).origin;

  app.addHook('onRequest', (req, _reply, done) => {
    if (SAFE_METHODS.has(req.method) || req.headers.origin === allowed) return done();
    done(new AppError('BAD_ORIGIN', 403, 'Origem da requisição não permitida'));
  });
}
