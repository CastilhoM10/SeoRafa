import { z } from 'zod';

/** Home page sections, in their default order. */
export const SITE_SECTIONS = [
  'hero',
  'about',
  'services',
  'team',
  'gallery',
  'reviews',
  'contact',
] as const;
export type SiteSection = (typeof SITE_SECTIONS)[number];

const text = (max: number) => z.string().trim().min(1).max(max);

/**
 * Editable site texts stored in the `site_content` table, one row per key.
 * The value column is jsonb; this schema is the single source of truth for its shape.
 */
export const siteContentSchema = z.object({
  hero: z.object({
    title: text(80),
    subtitle: text(200),
    ctaLabel: text(40),
  }),
  about: z.object({
    title: text(80),
    paragraphs: z.array(text(1000)).min(1).max(6),
  }),
  contact: z.object({
    address: text(200),
    mapsUrl: z.url(),
    /** As shown on the site. */
    phone: text(30),
    /** E.164, for tel: and WhatsApp links. */
    phoneE164: z.string().regex(/^\+[1-9]\d{7,14}$/),
    /** Handle without the @. */
    instagram: z.string().regex(/^[A-Za-z0-9._]{1,30}$/),
  }),
  /** Opening hours as displayed (the booking rules come from working_hours). */
  hours: z
    .array(z.object({ label: text(40), value: text(40) }))
    .min(1)
    .max(7),
  /** Array order = display order. */
  sections: z
    .array(z.object({ id: z.enum(SITE_SECTIONS), enabled: z.boolean() }))
    .length(SITE_SECTIONS.length)
    .refine((s) => new Set(s.map((x) => x.id)).size === s.length, 'Seções duplicadas'),
});

export type SiteContent = z.infer<typeof siteContentSchema>;
export type SiteContentKey = keyof SiteContent;
