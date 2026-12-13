/**
 * `returnTo` must be an internal relative path (seção 10.1). Anything else becomes "/".
 * Blocks open redirects such as "//evil.com", "/\evil.com", "https://evil.com", "javascript:".
 */
const MAX_LENGTH = 512;

export function sanitizeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_LENGTH) return '/';
  if (!value.startsWith('/')) return '/';
  // "//host" and "/\host" are protocol-relative URLs for browsers
  if (value.startsWith('//') || value.startsWith('/\\')) return '/';
  // control characters (incl. tab/newline, which browsers strip before parsing)
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F\\]/.test(value)) return '/';

  // Final check: resolved against a dummy origin it must stay on that origin.
  const url = new URL(value, 'http://internal.invalid');
  if (url.origin !== 'http://internal.invalid') return '/';
  // The API itself is never a destination.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return '/';
  return url.pathname + url.search + url.hash;
}

/** Appends `login_error=<code>` to a (sanitized) internal path. */
export function withLoginError(returnTo: string, code: LoginErrorCode): string {
  const url = new URL(sanitizeReturnTo(returnTo), 'http://internal.invalid');
  url.searchParams.set('login_error', code);
  return url.pathname + url.search + url.hash;
}

/** Shown by the front as a friendly message after the redirect. */
export type LoginErrorCode =
  | 'cancelled' // user denied consent on Google
  | 'expired' // oauth_tmp cookie missing (took > 10 min, or cookies disabled)
  | 'invalid' // state mismatch, bad code, bad ID token
  | 'unverified' // Google e-mail not verified
  | 'blocked' // account blocked by an admin
  | 'unavailable'; // Google OAuth not configured / Google unreachable
