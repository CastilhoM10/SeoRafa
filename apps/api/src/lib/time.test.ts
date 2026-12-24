import { describe, expect, it } from 'vitest';
import { formatTimeOfDay, timeOfDay, dateOnly, formatDateOnly, zonedDayRange } from './time';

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

describe('dateOnly / formatDateOnly', () => {
  it('round-trips a calendar day at 00:00 UTC', () => {
    expect(dateOnly('2027-01-05').toISOString()).toBe('2027-01-05T00:00:00.000Z');
    expect(formatDateOnly(dateOnly('2028-02-29'))).toBe('2028-02-29');
  });

  it.each(['2027-02-30', '2027-13-01', '2027-1-5', '05/01/2027', ''])('rejects %j', (s) => {
    expect(() => dateOnly(s)).toThrow();
  });
});

describe('zonedDayRange', () => {
  it('São Paulo (UTC-3, no DST since 2019)', () => {
    const { start, end } = zonedDayRange('2027-01-05', 'America/Sao_Paulo');
    expect(start.toISOString()).toBe('2027-01-05T03:00:00.000Z');
    expect(end.toISOString()).toBe('2027-01-06T03:00:00.000Z');
  });

  it('a DST day lasts 23 hours (New York, spring forward)', () => {
    const { start, end } = zonedDayRange('2027-03-14', 'America/New_York');
    expect((end.getTime() - start.getTime()) / 3_600_000).toBe(23);
  });
});
