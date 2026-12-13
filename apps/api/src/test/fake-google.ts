/**
 * Offline stand-in for Google: a local RSA key pair that signs ID tokens,
 * plus a fake OAuth client whose code exchange returns those tokens.
 */
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from 'jose';
import type { GoogleOAuthClient } from '../modules/auth/google';

export const TEST_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

export interface FakeIdentity {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

export interface FakeGoogle {
  jwks: JWTVerifyGetKey;
  signIdToken(
    claims?: FakeIdentity & Record<string, unknown>,
    opts?: { iss?: string; aud?: string; expiresIn?: string | number; key?: 'valid' | 'foreign' },
  ): Promise<string>;
  /** OAuth client: `exchangeCode(code)` returns the ID token registered for that code. */
  client: GoogleOAuthClient & {
    codes: Map<string, string | Error>;
    lastVerifier?: string;
  };
}

export async function createFakeGoogle(): Promise<FakeGoogle> {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const foreign = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'RS256' };
  const jwks = createLocalJWKSet({ keys: [jwk] });

  const signIdToken: FakeGoogle['signIdToken'] = async (claims = {}, opts = {}) => {
    const body = {
      email: 'cliente@gmail.com',
      email_verified: true,
      name: 'Cliente Teste',
      picture: 'https://lh3.googleusercontent.com/a/test',
      ...claims,
    };
    const { sub = 'google-sub-123', ...rest } = body;
    return new SignJWT(rest)
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setSubject(sub)
      .setIssuer(opts.iss ?? 'https://accounts.google.com')
      .setAudience(opts.aud ?? TEST_CLIENT_ID)
      .setIssuedAt()
      .setExpirationTime(opts.expiresIn ?? '1h')
      .sign(opts.key === 'foreign' ? foreign.privateKey : privateKey);
  };

  const codes = new Map<string, string | Error>();
  const client: FakeGoogle['client'] = {
    codes,
    authorizationUrl(state, codeVerifier) {
      client.lastVerifier = codeVerifier;
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.searchParams.set('state', state);
      url.searchParams.set('code_challenge_method', 'S256');
      url.searchParams.set('code_challenge', 'fake');
      return url;
    },
    async exchangeCode(code, codeVerifier) {
      // Like Google: the PKCE verifier must match the one used to start the flow.
      if (codeVerifier !== client.lastVerifier) throw new Error('invalid_grant (PKCE)');
      const result = codes.get(code);
      if (result === undefined) throw new Error('invalid_grant');
      if (result instanceof Error) throw result;
      return Promise.resolve(result);
    },
  };

  return { jwks, signIdToken, client };
}
