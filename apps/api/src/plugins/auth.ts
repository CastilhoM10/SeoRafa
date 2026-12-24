/**
 * Request authentication and authorization (seções 3, 10.2 e 11.1).
 *
 *   app.get('/x', { preHandler: authenticate }, (req) => requireAuth(req).user.id)
 *   app.get('/admin/x', { preHandler: requireRole('owner') }, handler)
 *
 * Ownership checks ("the barber only touches his own agenda") live in each module's service:
 * they need the resource, which this layer does not load.
 */
import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import type { Role } from '@seorafa/shared';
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

const unauthenticated = () => new AppError('UNAUTHENTICATED', 401, 'Faça login para continuar');

/** preHandler: 401 UNAUTHENTICATED / TOKEN_EXPIRED, otherwise fills `req.auth`. */
export async function authenticate(req: FastifyRequest): Promise<void> {
  if (req.auth) return; // already done by an earlier preHandler
  const token = req.cookies[ACCESS_COOKIE];
  if (!token) throw unauthenticated();
  req.auth = await req.server.sessions.authenticate(token);
}

/** Use inside handlers behind `authenticate`. */
export function requireAuth(req: FastifyRequest): AuthContext {
  if (!req.auth) throw unauthenticated();
  return req.auth;
}

/**
 * Roles a role also grants. Seção 3: the superadmin can do everything the owner can.
 * `barber` is not implied by anyone: barber routes act on the caller's own barber record,
 * which an owner may not have.
 */
const IMPLIED: Partial<Record<Role, readonly Role[]>> = {
  superadmin: ['owner'],
};

export function effectiveRoles(roles: readonly Role[]): Set<Role> {
  return new Set(roles.flatMap((r) => [r, ...(IMPLIED[r] ?? [])]));
}

export function hasAnyRole(roles: readonly Role[], allowed: readonly Role[]): boolean {
  const mine = effectiveRoles(roles);
  return allowed.some((r) => mine.has(r));
}

/**
 * preHandler: authenticates, then 403 FORBIDDEN unless the user has one of `allowed`.
 *   requireRole('owner')            → owner or superadmin
 *   requireRole('barber', 'owner')  → any of them
 */
export function requireRole(...allowed: [Role, ...Role[]]): preHandlerAsyncHookHandler {
  return async function requireRoleHandler(req) {
    await authenticate(req);
    if (!hasAnyRole(requireAuth(req).user.roles, allowed)) {
      throw new AppError('FORBIDDEN', 403, 'Você não tem permissão para isso');
    }
  };
}
