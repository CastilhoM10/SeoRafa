/**
 * Integration-test HTTP helpers: a logged-in "browser" that sends the session cookie and,
 * like a real browser, the Origin header on every request (the API refuses non-GET without it).
 */
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import type { ApiError, Role } from '@seorafa/shared';
import type { PrismaClient } from '../lib/prisma';
import { createUser } from './db';

/** testEnv() APP_URL. */
export const APP_ORIGIN = 'http://localhost:5173';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export function browser(app: FastifyInstance, cookies: Record<string, string> = {}) {
  const send = (method: Method, url: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      cookies,
      headers: { origin: APP_ORIGIN },
      ...(payload !== undefined && { payload: payload as object }),
    });
  return {
    get: (url: string) => send('GET', url),
    post: (url: string, body?: unknown) => send('POST', url, body ?? {}),
    patch: (url: string, body?: unknown) => send('PATCH', url, body ?? {}),
    put: (url: string, body?: unknown) => send('PUT', url, body ?? {}),
    delete: (url: string) => send('DELETE', url),
    send,
  };
}
export type Browser = ReturnType<typeof browser>;

/** Creates a user with `roles`, a real session, and a browser holding its cookie. */
export async function loginAs(
  app: FastifyInstance,
  prisma: PrismaClient,
  roles: Role[] = ['client'],
  data: { email?: string; name?: string } = {},
) {
  const user = await createUser(prisma, { roles, ...data });
  const t = await app.sessions.create(user.id);
  return { user, http: browser(app, { sr_at: t.accessToken }) };
}

export const apiError = (res: LightMyRequestResponse) => res.json<ApiError>().error;
