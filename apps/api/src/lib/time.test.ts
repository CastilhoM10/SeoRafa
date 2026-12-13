import { describe, expect, it } from 'vitest';
import { formatTimeOfDay, timeOfDay } from './time';

describe('timeOfDay', () => {
  it('maps HH:MM to 1970-01-01 in UTC (no timezone shift)', () => {
    expect(timeOfDay('09:00').toISOString()).toBe('1970-01-01T09:00:00.000Z');
    expect(timeOfDay('23:59').toISOString()).toBe('1970-01-01T23:59:00.000Z');
  });

  it('round-trips through formatTimeOfDay', () => {
    for (const t of ['00:00', '08:15', '12:30', '19:00']) {
      expect(formatTimeOfDay(timeOfDay(t))).toBe(t);
    }
  });

  it.each(['9:00', '24:00', '12:60', '12:00:00', ''])('rejects %j', (bad) => {
    expect(() => timeOfDay(bad)).toThrow(/Invalid time of day/);
  });
});
