/**
 * Google OAuth login (seção 10.1).
 *
 *   GET /api/auth/google?returnTo=/agendar  → 302 to Google (state + PKCE in a 10-min cookie)
 *   GET /api/auth/google/callback           → session cookies + 302 to APP_URL + returnTo
 *
 * Failures never show an API error page: the user is sent back to the site with
 * `?login_error=<code>` so the front can show a friendly message.
 */
import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { Env } from '../../config/env';
import {
  OAUTH_COOKIE,
  OAUTH_COOKIE_MAX_AGE_SEC,
  OAUTH_COOKIE_PATH,
  setSessionCookies,
} from './cookies';
import {
  generateCodeVerifier,
  generateState,
  isGoogleUnreachable,
  type GoogleOAuthClient,
} from './google';
import { IdTokenError, type IdTokenVerifier } from './id-token';
import { sanitizeReturnTo, withLoginError, type LoginErrorCode } from './return-to';
import { LoginError, type AuthService } from './service';

export interface AuthRoutesDeps {
  env: Env;
  /** null when GOOGLE_* are not configured (dev without credentials). */
  google: GoogleOAuthClient | null;
  verifyIdToken: IdTokenVerifier;
  auth: AuthService;
}

const LOGIN_RATE_LIMIT = { max: 10, timeWindow: '1 minute' } as const;

const startQuery = z.object({ returnTo: z.string().optional() });
const callbackQuery = z.object({
  code: z.string().max(2048).optional(),
  state: z.string().max(256).optional(),
  error: z.string().max(256).optional(),
});
const oauthTmp = z.object({
  state: z.string().min(1).max(256),
  verifier: z.string().min(43).max(128),
  returnTo: z.string(),
});

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function parseOauthCookie(raw: string | undefined) {
  if (!raw) return null;
  try {
    const parsed = oauthTmp.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function authRoutes(app: FastifyInstance, deps: AuthRoutesDeps): void {
  const { env, google, verifyIdToken, auth } = deps;
  const secure = env.COOKIE_SECURE;

  const toApp = (reply: FastifyReply, path: string) =>
    reply.redirect(new URL(sanitizeReturnTo(path), env.APP_URL).toString(), 302);
  const fail = (reply: FastifyReply, returnTo: string, code: LoginErrorCode) =>
    reply.redirect(new URL(withLoginError(returnTo, code), env.APP_URL).toString(), 302);

  app.get('/auth/google', { config: { rateLimit: LOGIN_RATE_LIMIT } }, (req, reply) => {
    const query = startQuery.safeParse(req.query);
    const returnTo = sanitizeReturnTo(query.success ? query.data.returnTo : undefined);

    if (!google) {
      req.log.warn('Google OAuth is not configured (GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI)');
      return fail(reply, returnTo, 'unavailable');
    }

    const state = generateState();
    const verifier = generateCodeVerifier();
    reply.setCookie(OAUTH_COOKIE, JSON.stringify({ state, verifier, returnTo }), {
      httpOnly: true,
      secure,
      sameSite: 'lax', // must survive the top-level redirect back from accounts.google.com
      path: OAUTH_COOKIE_PATH,
      maxAge: OAUTH_COOKIE_MAX_AGE_SEC,
    });
    return reply.redirect(google.authorizationUrl(state, verifier).toString(), 302);
  });

  app.get(
    '/auth/google/callback',
    { config: { rateLimit: LOGIN_RATE_LIMIT } },
    async (req, reply) => {
      // Single use: always clear the temporary cookie.
      const tmp = parseOauthCookie(req.cookies[OAUTH_COOKIE]);
      reply.clearCookie(OAUTH_COOKIE, {
        path: OAUTH_COOKIE_PATH,
        httpOnly: true,
        secure,
        sameSite: 'lax',
      });

      if (!tmp) return fail(reply, '/', 'expired');
      const returnTo = sanitizeReturnTo(tmp.returnTo);

      const query = callbackQuery.safeParse(req.query);
      if (!query.success) return fail(reply, returnTo, 'invalid');
      const { code, state, error } = query.data;

      if (error) return fail(reply, returnTo, error === 'access_denied' ? 'cancelled' : 'invalid');
      if (!google) return fail(reply, returnTo, 'unavailable');
      if (!code || !state || !safeEqual(state, tmp.state)) {
        req.log.warn('OAuth state mismatch');
        return fail(reply, returnTo, 'invalid');
      }

      let idToken: string;
      try {
        idToken = await google.exchangeCode(code, tmp.verifier);
      } catch (err) {
        const unreachable = isGoogleUnreachable(err);
        req.log.warn({ err: { message: (err as Error).message } }, 'Google code exchange failed');
        return fail(reply, returnTo, unreachable ? 'unavailable' : 'invalid');
      }

      let tokens;
      try {
        const identity = await verifyIdToken(idToken);
        tokens = await auth.loginWithGoogle(identity, {
          userAgent: req.headers['user-agent'] ?? null,
          ip: req.ip,
        });
      } catch (err) {
        if (err instanceof IdTokenError || err instanceof LoginError) {
          req.log.warn({ reason: err.reason }, err.message);
          return fail(reply, returnTo, err.reason);
        }
        throw err;
      }

      setSessionCookies(reply, tokens, secure);
      return toApp(reply, returnTo);
    },
  );
}
