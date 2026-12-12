import { z } from 'zod';

/**
 * Business rules stored in the `settings` table, one row per key (seção 4.1).
 * The value column is jsonb; this schema is the single source of truth for its shape.
 */
export const settingsSchema = z.object({
  /** Client may cancel up to N hours before the start. */
  'booking.cancel_min_hours': z.number().int().min(0).max(168),
  /** Earliest bookable slot = now + N minutes. */
  'booking.min_advance_minutes': z
    .number()
    .int()
    .min(0)
    .max(7 * 24 * 60),
  /** Latest bookable day = today + N days. */
  'booking.max_days_ahead': z.number().int().min(1).max(365),
  /** Future active appointments allowed per client. */
  'booking.max_active_per_client': z.number().int().min(1).max(20),
  /** Distance between candidate slot starts, in minutes. */
  'booking.slot_step_minutes': z.union([
    z.literal(5),
    z.literal(10),
    z.literal(15),
    z.literal(20),
    z.literal(30),
    z.literal(60),
  ]),
  /** true → new appointments start as `confirmed`; false → `pending`. */
  'booking.auto_confirm': z.boolean(),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;

export const DEFAULT_SETTINGS: Settings = {
  'booking.cancel_min_hours': 24,
  'booking.min_advance_minutes': 60,
  'booking.max_days_ahead': 30,
  'booking.max_active_per_client': 2,
  'booking.slot_step_minutes': 15,
  'booking.auto_confirm': true,
};

export const SETTING_KEYS = Object.keys(settingsSchema.shape) as SettingKey[];
