/**
 * Booking rules (seção 4.1), one `settings` row per key. Reading always yields a complete,
 * valid object: a missing or malformed row falls back to DEFAULT_SETTINGS for that key, so a
 * bad manual edit in the database cannot break booking. Booking (item 1.11) and availability
 * read the rules through this service.
 */
import {
  DEFAULT_SETTINGS,
  SETTING_KEYS,
  settingsSchema,
  type SettingKey,
  type Settings,
  type SettingsUpdateInput,
} from '@seorafa/shared';
import type { Prisma } from '../../generated/prisma/client';
import type { PrismaClient } from '../../lib/prisma';

export interface SettingsDeps {
  prisma: PrismaClient;
}

export function createSettingsService({ prisma }: SettingsDeps) {
  async function get(): Promise<Settings> {
    const rows = await prisma.setting.findMany({ where: { key: { in: SETTING_KEYS } } });
    const result: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      const parsed = settingsSchema.shape[row.key as SettingKey].safeParse(row.value);
      if (parsed.success) result[row.key] = parsed.data;
    }
    return settingsSchema.parse(result);
  }

  /** `input` was validated by settingsUpdateSchema (known keys, valid values). */
  async function update(input: SettingsUpdateInput): Promise<Settings> {
    const entries = Object.entries(input) as [SettingKey, Prisma.InputJsonValue][];
    await prisma.$transaction(
      entries.map(([key, value]) =>
        prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } }),
      ),
    );
    return get();
  }

  return { get, update };
}

export type SettingsService = ReturnType<typeof createSettingsService>;
