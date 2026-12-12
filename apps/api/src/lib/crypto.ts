import { createHash, randomBytes } from 'node:crypto';

/** Opaque random token (256 bits), URL/cookie safe. Only its hash is ever stored (ADR-004). */
export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 hex digest. Tokens have 256 bits of entropy, so no salt/KDF is needed. */
export function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}
