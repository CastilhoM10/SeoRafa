import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createGoogleOAuthClient, generateCodeVerifier, generateState } from './google';

describe('createGoogleOAuthClient (real arctic client, no network)', () => {
  const client = createGoogleOAuthClient({
    clientId: 'abc.apps.googleusercontent.com',
    clientSecret: 'secret',
    redirectUri: 'http://localhost:3333/api/auth/google/callback',
  });

  it('builds the Google authorization URL with PKCE S256 and minimal scopes', () => {
    const state = generateState();
    const verifier = generateCodeVerifier();
    const url = client.authorizationUrl(state, verifier);
    const p = url.searchParams;

    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(p.get('response_type')).toBe('code');
    expect(p.get('client_id')).toBe('abc.apps.googleusercontent.com');
    expect(p.get('redirect_uri')).toBe('http://localhost:3333/api/auth/google/callback');
    expect(p.get('state')).toBe(state);
    expect(p.get('scope')?.split(' ').sort()).toEqual(['email', 'openid', 'profile']);
    expect(p.get('prompt')).toBe('select_account');
    expect(p.get('code_challenge_method')).toBe('S256');

    const expectedChallenge = createHash('sha256').update(verifier).digest('base64url');
    expect(p.get('code_challenge')).toBe(expectedChallenge);
    // the secret never goes to the browser
    expect(url.toString()).not.toContain('secret');
  });
});
