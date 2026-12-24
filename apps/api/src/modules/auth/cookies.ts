import type { FastifyReply } from 'fastify';
import type { IssuedTokens } from '../security/sessions.service';

export const ACCESS_COOKIE = 'sr_at';
export const REFRESH_COOKIE = 'sr_rt';
export const OAUTH_COOKIE = 'oauth_tmp';

/** The refresh token is only ever sent to the auth endpoints (seção 10.2). */
export const REFRESH_COOKIE_PATH = '/api/auth';
export const OAUTH_COOKIE_PATH = '/api/auth/google';
export const OAUTH_COOKIE_MAX_AGE_SEC = 10 * 60;

/**
 * sr_at lives as long as the refresh token even though the access token inside expires in
 * ~15 min: the browser must keep sending it so the API can answer TOKEN_EXPIRED (→ the front
 * refreshes) instead of UNAUTHENTICATED (→ the front thinks the user logged out).
 */
export function setSessionCookies(reply: FastifyReply, tokens: IssuedTokens, secure: boolean) {
  const base = {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    expires: tokens.refreshExpiresAt,
  };
  reply.setCookie(ACCESS_COOKIE, tokens.accessToken, { ...base, path: '/' });
  reply.setCookie(REFRESH_COOKIE, tokens.refreshToken, { ...base, path: REFRESH_COOKIE_PATH });
}

export function clearSessionCookies(reply: FastifyReply, secure: boolean) {
  const base = { httpOnly: true, secure, sameSite: 'lax' as const };
  reply.clearCookie(ACCESS_COOKIE, { ...base, path: '/' });
  reply.clearCookie(REFRESH_COOKIE, { ...base, path: REFRESH_COOKIE_PATH });
}
