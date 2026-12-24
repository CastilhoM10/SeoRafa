import { describe, expect, it } from 'vitest';
import { canClientCancel } from './rules';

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
