import { describe, expect, it } from 'vitest';
import { formatDuration, formatPrice, instagramUrl, whatsappUrl } from './format';

describe('format', () => {
  it('formatPrice: cents to BRL', () => {
    expect(formatPrice(4500)).toBe('R$\u00a045,00');
    expect(formatPrice(0)).toBe('R$\u00a00,00');
    expect(formatPrice(123456)).toBe('R$\u00a01.234,56');
  });

  it.each([
    [15, '15 min'],
    [30, '30 min'],
    [60, '1h'],
    [75, '1h 15min'],
    [120, '2h'],
  ])('formatDuration(%i) = %s', (min, text) => {
    expect(formatDuration(min)).toBe(text);
  });

  it('contact links', () => {
    expect(whatsappUrl('+5519993533123')).toBe('https://wa.me/5519993533123');
    expect(instagramUrl('seorafabarbearia')).toBe('https://www.instagram.com/seorafabarbearia/');
  });
});
