import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, settingsSchema } from './settings';

describe('settingsSchema', () => {
  it('accepts the defaults', () => {
    expect(settingsSchema.parse(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });

  it('rejects a slot step that does not divide an hour', () => {
    expect(
      settingsSchema.safeParse({ ...DEFAULT_SETTINGS, 'booking.slot_step_minutes': 7 }).success,
    ).toBe(false);
  });

  it('rejects negative or fractional values', () => {
    expect(
      settingsSchema.safeParse({ ...DEFAULT_SETTINGS, 'booking.cancel_min_hours': -1 }).success,
    ).toBe(false);
    expect(
      settingsSchema.safeParse({ ...DEFAULT_SETTINGS, 'booking.max_days_ahead': 1.5 }).success,
    ).toBe(false);
  });
});
