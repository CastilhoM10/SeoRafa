import { describe, expect, it } from 'vitest';
import { SETTING_KEYS, settingsSchema, siteContentSchema } from '@seorafa/shared';
import {
  DEV_SERVICES,
  SEED_BARBERS,
  SEED_SETTINGS,
  SEED_SITE_CONTENT,
  SEED_WORKING_HOURS,
} from './seed-data';
import { timeOfDay } from '../src/lib/time';

describe('seed data', () => {
  it('settings match the shared schema and cover every key', () => {
    expect(() => settingsSchema.parse(SEED_SETTINGS)).not.toThrow();
    expect(Object.keys(SEED_SETTINGS).sort()).toEqual([...SETTING_KEYS].sort());
  });

  it('site content matches the shared schema', () => {
    expect(() => siteContentSchema.parse(SEED_SITE_CONTENT)).not.toThrow();
  });

  it('uses the business rules from seção 4.1', () => {
    expect(SEED_SETTINGS).toMatchObject({
      'booking.cancel_min_hours': 24,
      'booking.min_advance_minutes': 60,
      'booking.max_days_ahead': 30,
      'booking.max_active_per_client': 2,
      'booking.slot_step_minutes': 15,
      'booking.auto_confirm': true,
    });
  });

  it('working hours: Tue–Fri 09–19, Sat 08–17, closed Sun/Mon', () => {
    const byDay = Object.fromEntries(
      SEED_WORKING_HOURS.map((h) => [h.weekday, `${h.start}-${h.end}`]),
    );
    expect(byDay).toEqual({
      2: '09:00-19:00',
      3: '09:00-19:00',
      4: '09:00-19:00',
      5: '09:00-19:00',
      6: '08:00-17:00',
    });
    for (const h of SEED_WORKING_HOURS) {
      expect(timeOfDay(h.end).getTime()).toBeGreaterThan(timeOfDay(h.start).getTime());
    }
  });

  it('barbers have unique slugs and instagram handles without @', () => {
    expect(new Set(SEED_BARBERS.map((b) => b.slug)).size).toBe(SEED_BARBERS.length);
    for (const b of SEED_BARBERS) expect(b.instagram).not.toMatch(/^@/);
  });

  it('dev services are clearly marked and valid', () => {
    for (const s of DEV_SERVICES) {
      expect(s.name).toMatch(/^\[DEV\] /);
      expect(s.durationMin).toBeGreaterThan(0);
      expect(s.priceCents).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(s.priceCents)).toBe(true);
    }
  });
});
