import { ArcticFetchError, Google } from 'arctic';

export { generateCodeVerifier, generateState } from 'arctic';

/** Scopes are non-sensitive on purpose: no Google app verification needed (ADR-003). */
export const GOOGLE_SCOPES = ['openid', 'email', 'profile'];

/** The two calls the login flow needs; swapped for a fake in tests. */
export interface GoogleOAuthClient {
  authorizationUrl(state: string, codeVerifier: string): URL;
  /** Exchanges the authorization code (PKCE) and returns the raw ID token. */
  exchangeCode(code: string, codeVerifier: string): Promise<string>;
}

export function createGoogleOAuthClient(opts: {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): GoogleOAuthClient {
  const google = new Google(opts.clientId, opts.clientSecret, opts.redirectUri);
  return {
    authorizationUrl(state, codeVerifier) {
      const url = google.createAuthorizationURL(state, codeVerifier, GOOGLE_SCOPES);
      url.searchParams.set('prompt', 'select_account');
      return url;
    },
    async exchangeCode(code, codeVerifier) {
      const tokens = await google.validateAuthorizationCode(code, codeVerifier);
      return tokens.idToken();
    },
  };
}

/** Network failure talking to Google (vs. Google rejecting the code). */
export function isGoogleUnreachable(err: unknown): boolean {
  return err instanceof ArcticFetchError;
}
