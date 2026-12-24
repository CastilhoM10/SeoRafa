import { describe, expect, it } from 'vitest';
import { canClientCancel, canShopMark, hasStarted } from './rules';

const start = new Date('2027-01-05T13:00:00Z');
const hoursBefore = (h: number) => new Date(start.getTime() - h * 3_600_000);

describe('canClientCancel (regra das 24h)', () => {
  it.each([
    ['48h before', 48, true],
    ['exactly 24h before', 24, true],
    ['23h59 before', 24 - 1 / 60, false],
    ['1h before', 1, false],
    ['after the start', -1, false],
  ])('%s', (_label, h, ok) => {
    expect(canClientCancel({ startsAt: start, status: 'confirmed' }, hoursBefore(h), 24)).toBe(ok);
  });

  it('uses the configured hours', () => {
    expect(canClientCancel({ startsAt: start, status: 'confirmed' }, hoursBefore(5), 4)).toBe(true);
    expect(canClientCancel({ startsAt: start, status: 'confirmed' }, hoursBefore(5), 6)).toBe(
      false,
    );
  });

  it('pending can be cancelled too', () => {
    expect(canClientCancel({ startsAt: start, status: 'pending' }, hoursBefore(48), 24)).toBe(true);
  });

  it.each(['completed', 'no_show', 'cancelled_by_client', 'cancelled_by_shop'] as const)(
    '%s can never be cancelled',
    (status) => {
      expect(canClientCancel({ startsAt: start, status }, hoursBefore(48), 24)).toBe(false);
    },
  );
});

describe('canShopMark (seção 4.2)', () => {
  it.each([
    ['confirmed', 'completed', true],
    ['confirmed', 'no_show', true],
    ['pending', 'completed', true],
    ['pending', 'no_show', true],
    ['completed', 'no_show', true], // correcting a wrong mark
    ['no_show', 'completed', true],
    ['completed', 'completed', false],
    ['no_show', 'no_show', false],
    ['cancelled_by_client', 'completed', false],
    ['cancelled_by_client', 'no_show', false],
    ['cancelled_by_shop', 'completed', false],
    ['cancelled_by_shop', 'no_show', false],
  ] as const)('%s → %s: %s', (from, to, expected) => {
    expect(canShopMark(from, to)).toBe(expected);
  });
});

describe('hasStarted', () => {
  it('is true from the start time on', () => {
    expect(hasStarted({ startsAt: start }, start)).toBe(true);
    expect(hasStarted({ startsAt: start }, new Date(start.getTime() + 1))).toBe(true);
    expect(hasStarted({ startsAt: start }, new Date(start.getTime() - 1))).toBe(false);
  });
});
