import { beforeAll, describe, expect, it } from 'vitest';
import { createFakeGoogle, TEST_CLIENT_ID, type FakeGoogle } from '../../test/fake-google';
import { createIdTokenVerifier, type IdTokenVerifier } from './id-token';

let google: FakeGoogle;
let verify: IdTokenVerifier;

beforeAll(async () => {
  google = await createFakeGoogle();
  verify = createIdTokenVerifier({ clientId: TEST_CLIENT_ID, jwks: google.jwks });
});

describe('ID token verification', () => {
  it('accepts a valid token and normalizes the identity', async () => {
    const token = await google.signIdToken({
      sub: 'abc',
      email: 'Fulano@Gmail.com',
      name: ' Fulano ',
    });
    await expect(verify(token)).resolves.toEqual({
      sub: 'abc',
      email: 'fulano@gmail.com',
      name: 'Fulano',
      picture: 'https://lh3.googleusercontent.com/a/test',
    });
  });

  it('accepts the legacy issuer without https', async () => {
    const token = await google.signIdToken({}, { iss: 'accounts.google.com' });
    await expect(verify(token)).resolves.toMatchObject({ sub: 'google-sub-123' });
  });

  it('falls back to the e-mail prefix when there is no name', async () => {
    const token = await google.signIdToken({ name: undefined, email: 'joao@gmail.com' });
    await expect(verify(token)).resolves.toMatchObject({ name: 'joao' });
  });

  it.each([
    ['another audience (token for a different app)', { aud: 'other-app' }],
    ['another issuer', { iss: 'https://evil.example' }],
    ['expired', { expiresIn: Math.floor(Date.now() / 1000) - 3600 }],
    ['signed with a foreign key', { key: 'foreign' as const }],
  ])('rejects a token with %s', async (_label, opts) => {
    const token = await google.signIdToken({}, opts);
    await expect(verify(token)).rejects.toMatchObject({ name: 'IdTokenError', reason: 'invalid' });
  });

  it('rejects garbage', async () => {
    await expect(verify('not.a.jwt')).rejects.toMatchObject({ reason: 'invalid' });
  });

  it('rejects unverified e-mails with a specific reason', async () => {
    const token = await google.signIdToken({ email_verified: false });
    await expect(verify(token)).rejects.toMatchObject({ reason: 'unverified' });
  });

  it('rejects a missing email_verified claim', async () => {
    const token = await google.signIdToken({ email_verified: undefined });
    await expect(verify(token)).rejects.toMatchObject({ reason: 'unverified' });
  });
});
