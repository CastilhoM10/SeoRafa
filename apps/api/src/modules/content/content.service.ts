/**
 * Site texts (`site_content`, one row per key). The public read always yields a complete,
 * valid object: a missing or malformed key falls back to the legacy site's text (the seed),
 * so a bad edit can never take the home page down.
 */
import { siteContentSchema, type PublicContent, type SiteContentKey } from '@seorafa/shared';
import { SEED_SITE_CONTENT } from '../../../prisma/seed-data';
import type { PrismaClient } from '../../lib/prisma';

export interface ContentDeps {
  prisma: PrismaClient;
  /** Told about keys that fell back to the default. */
  onInvalid?: (key: string) => void;
}

const KEYS = Object.keys(siteContentSchema.shape) as SiteContentKey[];

export function createContentService({ prisma, onInvalid }: ContentDeps) {
  async function getPublic(): Promise<PublicContent> {
    const rows = await prisma.siteContent.findMany({ where: { key: { in: KEYS } } });
    const byKey = new Map(rows.map((r) => [r.key, r.value]));

    const content: Record<string, unknown> = {};
    for (const key of KEYS) {
      const parsed = siteContentSchema.shape[key].safeParse(byKey.get(key));
      if (parsed.success) content[key] = parsed.data;
      else {
        content[key] = SEED_SITE_CONTENT[key];
        onInvalid?.(key);
      }
    }
    const full = siteContentSchema.parse(content);
    return {
      ...full,
      sections: full.sections.filter((s) => s.enabled).map((s) => s.id),
    };
  }

  return { getPublic };
}

export type ContentService = ReturnType<typeof createContentService>;
