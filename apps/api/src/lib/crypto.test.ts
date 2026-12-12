import { describe, expect, it } from 'vitest';
import { generateToken, sha256 } from './crypto';

describe('generateToken', () => {
  it('returns 32 random bytes as base64url (43 chars, no padding)', () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
  });

  it('never repeats', () => {
    const tokens = new Set(Array.from({ length: 1000 }, generateToken));
    expect(tokens.size).toBe(1000);
  });
});

describe('sha256', () => {
  it('matches a known vector', () => {
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('is deterministic and differs from the input', () => {
    const token = generateToken();
    expect(sha256(token)).toBe(sha256(token));
    expect(sha256(token)).not.toContain(token);
  });
});
