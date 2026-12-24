import { describe, expect, it } from 'vitest';
import { firstFreeSlug, slugify } from './slug';

describe('slugify', () => {
  it.each([
    ['João', 'joao'],
    ['João Vitor', 'joao-vitor'],
    ['  Pardal  ', 'pardal'],
    ['Zé do Corte!!', 'ze-do-corte'],
    ['Çá-Ñõ', 'ca-no'],
    ['🔥🔥', 'barbeiro'],
  ])('%s → %s', (name, slug) => {
    expect(slugify(name)).toBe(slug);
  });

  it('caps at 40 chars without a trailing hyphen', () => {
    const slug = slugify('a'.repeat(39) + ' bcd');
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('firstFreeSlug', () => {
  it('keeps the base when free', () => {
    expect(firstFreeSlug('joao', new Set())).toBe('joao');
  });

  it('adds -2, -3…', () => {
    expect(firstFreeSlug('joao', new Set(['joao']))).toBe('joao-2');
    expect(firstFreeSlug('joao', new Set(['joao', 'joao-2']))).toBe('joao-3');
  });

  it('stays within 40 chars', () => {
    const base = 'x'.repeat(40);
    expect(firstFreeSlug(base, new Set([base])).length).toBeLessThanOrEqual(40);
  });
});
