import { describe, expect, it } from 'vitest';
import { sanitizeReturnTo, withLoginError } from './return-to';

describe('sanitizeReturnTo', () => {
  it.each([
    ['/agendar', '/agendar'],
    [
      '/agendar?service=abc&barber=def&date=2027-01-05&time=10:00',
      '/agendar?service=abc&barber=def&date=2027-01-05&time=10:00',
    ],
    ['/minha-conta#agendamentos', '/minha-conta#agendamentos'],
    ['/', '/'],
  ])('keeps internal path %s', (input, expected) => {
    expect(sanitizeReturnTo(input)).toBe(expected);
  });

  it.each([
    undefined,
    null,
    42,
    '',
    'agendar',
    'https://evil.com',
    'http://localhost:5173/agendar',
    '//evil.com',
    '//evil.com/agendar',
    '/\\evil.com',
    '/\\/evil.com',
    'javascript:alert(1)',
    '/\t/evil.com',
    '/\n/evil.com',
    '/api/auth/logout',
    '/api',
    '/' + 'a'.repeat(600),
  ])('falls back to "/" for %j', (input) => {
    expect(sanitizeReturnTo(input)).toBe('/');
  });

  it('normalizes dot segments without leaving the site', () => {
    expect(sanitizeReturnTo('/a/../../agendar')).toBe('/agendar');
  });

  it.each(['/%0a/evil.com', '/%2F%2Fevil.com', '/%5C%5Cevil.com', '/.%2E/evil.com'])(
    'percent-encoded tricks stay on the site: %s',
    (input) => {
      const site = 'https://seorafa.example';
      expect(new URL(sanitizeReturnTo(input), site).origin).toBe(site);
    },
  );
});

describe('withLoginError', () => {
  it('adds the error code, keeping existing query params', () => {
    expect(withLoginError('/agendar?service=x', 'cancelled')).toBe(
      '/agendar?service=x&login_error=cancelled',
    );
    expect(withLoginError('/', 'blocked')).toBe('/?login_error=blocked');
  });

  it('never produces an external URL', () => {
    expect(withLoginError('//evil.com', 'invalid')).toBe('/?login_error=invalid');
  });
});
