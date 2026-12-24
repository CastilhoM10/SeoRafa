/**
 * Google ID token verification (seção 10.1, passo 3).
 *
 * The token arrives straight from Google's token endpoint over TLS, which OIDC already accepts
 * as proof of origin; we still verify the signature against Google's JWKS (defense in depth),
 * plus iss, aud, exp and email_verified.
 */
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';

const GOOGLE_JWKS_URL = new URL('https://www.googleapis.com/oauth2/v3/certs');
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}

export class IdTokenError extends Error {
  constructor(
    public readonly reason: 'invalid' | 'unverified',
    message: string,
  ) {
    super(message);
    this.name = 'IdTokenError';
  }
}

const claimsSchema = z.object({
  sub: z.string().min(1).max(255),
  email: z.email().max(320),
  email_verified: z.boolean().optional(),
  name: z.string().max(200).optional(),
  given_name: z.string().max(200).optional(),
  picture: z.url().max(2048).optional(),
});

export type IdTokenVerifier = (idToken: string) => Promise<GoogleIdentity>;

export function createIdTokenVerifier(opts: {
  clientId: string;
  /** Override for tests (local key pair). Defaults to Google's JWKS, cached by jose. */
  jwks?: JWTVerifyGetKey;
  clockToleranceSec?: number;
}): IdTokenVerifier {
  const jwks = opts.jwks ?? createRemoteJWKSet(GOOGLE_JWKS_URL);

  return async (idToken) => {
    let payload: unknown;
    try {
      ({ payload } = await jwtVerify(idToken, jwks, {
        issuer: GOOGLE_ISSUERS,
        audience: opts.clientId,
        algorithms: ['RS256'],
        clockTolerance: opts.clockToleranceSec ?? 30,
        requiredClaims: ['exp', 'iat', 'sub'],
      }));
    } catch (err) {
      const detail = err instanceof errors.JOSEError ? err.code : 'unknown';
      throw new IdTokenError('invalid', `ID token rejected (${detail})`);
    }

    const claims = claimsSchema.safeParse(payload);
    if (!claims.success) throw new IdTokenError('invalid', 'ID token claims are malformed');
    if (claims.data.email_verified !== true) {
      throw new IdTokenError('unverified', 'Google e-mail is not verified');
    }

    const { sub, email, name, given_name, picture } = claims.data;
    return {
      sub,
      email: email.toLowerCase(),
      name: (name ?? given_name ?? email.split('@')[0] ?? 'Cliente').trim(),
      picture: picture ?? null,
    };
  };
}
