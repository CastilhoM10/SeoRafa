/**
 * Seed data migrated from the legacy static site (castilhom10/Seo_Rafa, index.html).
 * Pure data, validated against the shared schemas in seed-data.test.ts.
 */
import { DEFAULT_SETTINGS, SITE_SECTIONS, type SiteContent } from '@seorafa/shared';

export const SEED_SETTINGS = DEFAULT_SETTINGS;

export const SEED_SITE_CONTENT: SiteContent = {
  hero: {
    title: 'Bem-vindo ao SeoRafa!',
    subtitle:
      'Estilo, cuidado e tradição em cada corte. Barba, cabelo e bigode com atendimento de verdade.',
    ctaLabel: 'Agende seu horário',
  },
  about: {
    title: 'Nossa história',
    paragraphs: [
      'A Barbearia Seo Rafa nasceu da paixão por transformar visual e autoestima através do cuidado masculino. Com dedicação e respeito às tradições, começamos com um simples espaço e muita vontade de oferecer um atendimento diferenciado.',
      'Hoje, somos referência em cortes clássicos, barbas bem feitas e aquele papo que só uma barbearia de verdade tem. Aqui, cada cliente é parte da nossa história.',
    ],
  },
  contact: {
    address: 'R. São Paulo, 116 - Vila Belvedere, Americana - SP, 13473-150',
    mapsUrl: 'https://maps.app.goo.gl/93eMTaTEA6eHGNwr8',
    phone: '(19) 99353-3123',
    phoneE164: '+5519993533123',
    instagram: 'seorafabarbearia',
  },
  hours: [
    { label: 'Terça a sexta', value: '09h às 19h' },
    { label: 'Sábado', value: '08h às 17h' },
    { label: 'Domingo e segunda', value: 'Fechado' },
  ],
  sections: SITE_SECTIONS.map((id) => ({ id, enabled: true })),
};

export type SeedWorkingHour = { weekday: number; start: string; end: string };

/** Ter–Sex 09–19, Sáb 08–17 (0 = domingo … 6 = sábado). */
export const SEED_WORKING_HOURS: SeedWorkingHour[] = [
  { weekday: 2, start: '09:00', end: '19:00' },
  { weekday: 3, start: '09:00', end: '19:00' },
  { weekday: 4, start: '09:00', end: '19:00' },
  { weekday: 5, start: '09:00', end: '19:00' },
  { weekday: 6, start: '08:00', end: '17:00' },
];

export const SEED_BARBERS = [
  { slug: 'pardal', name: 'Pardal', instagram: 'rafa_lopes019', displayOrder: 1 },
  { slug: 'miguel', name: 'Miguel', instagram: 'miguelmsvn', displayOrder: 2 },
  { slug: 'joao', name: 'João', instagram: 'joaovitorignacio_', displayOrder: 3 },
] as const;

/**
 * Fictitious services for development only (the owner registers the real ones).
 * Never seeded when NODE_ENV=production.
 */
export const DEV_SERVICES = [
  { name: '[DEV] Corte', priceCents: 4000, durationMin: 30, displayOrder: 1 },
  { name: '[DEV] Barba', priceCents: 3000, durationMin: 30, displayOrder: 2 },
  { name: '[DEV] Corte + Barba', priceCents: 6500, durationMin: 60, displayOrder: 3 },
  { name: '[DEV] Pezinho', priceCents: 1500, durationMin: 15, displayOrder: 4 },
] as const;
