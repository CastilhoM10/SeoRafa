/**
 * Owner panel catalog (seção 9.5): services, barbers, their services, working hours and the
 * linked Google account. Shared by the API (validation) and the front (forms).
 */
import { z } from 'zod';
import { ROLES } from './enums';

// ── helpers ─────────────────────────────────────────────────────────────────

/** Optional free text: trimmed, '' becomes null (clears the field). */
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable();

export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use o formato HH:MM');

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const paginated = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  });

const atLeastOneField = (v: object) => Object.keys(v).length > 0;
const NOTHING_TO_UPDATE = 'Informe ao menos um campo';

// ── services ────────────────────────────────────────────────────────────────

const serviceFields = {
  name: z.string().trim().min(1).max(80),
  description: nullableText(500),
  /** Centavos. */
  priceCents: z.number().int().min(0).max(1_000_000),
  durationMin: z.number().int().min(5).max(480),
  displayOrder: z.number().int().min(0).max(10_000),
  active: z.boolean(),
};

export const serviceCreateSchema = z.object({
  ...serviceFields,
  description: serviceFields.description.optional().default(null),
  displayOrder: serviceFields.displayOrder.optional().default(0),
  active: serviceFields.active.optional().default(true),
});
export type ServiceCreateInput = z.input<typeof serviceCreateSchema>;

export const serviceUpdateSchema = z
  .object(serviceFields)
  .partial()
  .refine(atLeastOneField, NOTHING_TO_UPDATE);
export type ServiceUpdateInput = z.input<typeof serviceUpdateSchema>;

export const adminServiceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  priceCents: z.number().int(),
  durationMin: z.number().int(),
  displayOrder: z.number().int(),
  active: z.boolean(),
});
export type AdminService = z.infer<typeof adminServiceSchema>;

// ── barbers ─────────────────────────────────────────────────────────────────

export const SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const barberFields = {
  name: z.string().trim().min(1).max(60),
  slug: z.string().trim().max(40).regex(SLUG_REGEX, 'Use só letras minúsculas, números e hífens'),
  bio: nullableText(500),
  /** Instagram handle, with or without the leading @. */
  instagram: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@/, ''))
    .pipe(z.union([z.literal(''), z.string().regex(/^[A-Za-z0-9._]{1,30}$/, 'Usuário inválido')]))
    .transform((v) => (v === '' ? null : v))
    .nullable(),
  photoUrl: z
    .union([z.literal(''), z.url({ protocol: /^https$/ })])
    .transform((v) => v || null)
    .nullable(),
  displayOrder: z.number().int().min(0).max(10_000),
  active: z.boolean(),
};

export const barberCreateSchema = z.object({
  name: barberFields.name,
  /** Generated from the name when omitted. */
  slug: barberFields.slug.optional(),
  bio: barberFields.bio.optional().default(null),
  instagram: barberFields.instagram.optional().default(null),
  photoUrl: barberFields.photoUrl.optional().default(null),
  displayOrder: barberFields.displayOrder.optional().default(0),
  active: barberFields.active.optional().default(true),
});
export type BarberCreateInput = z.input<typeof barberCreateSchema>;

export const barberUpdateSchema = z
  .object(barberFields)
  .partial()
  .refine(atLeastOneField, NOTHING_TO_UPDATE);
export type BarberUpdateInput = z.input<typeof barberUpdateSchema>;

export const workingHourSchema = z.object({
  /** 0 = domingo … 6 = sábado. */
  weekday: z.number().int().min(0).max(6),
  startTime: timeOfDaySchema,
  endTime: timeOfDaySchema,
});
export type WorkingHour = z.infer<typeof workingHourSchema>;

/** PUT /admin/barbers/:id/working-hours — replaces the whole week. */
export const workingHoursInputSchema = z
  .object({ hours: z.array(workingHourSchema).max(42) })
  .superRefine(({ hours }, ctx) => {
    hours.forEach((h, i) => {
      if (h.endTime <= h.startTime) {
        ctx.addIssue({
          code: 'custom',
          path: ['hours', i, 'endTime'],
          message: 'O fim precisa ser depois do início',
        });
      }
    });
    // "HH:MM" strings compare correctly as text
    const sorted = hours
      .map((h, i) => ({ ...h, i }))
      .sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime));
    for (let k = 1; k < sorted.length; k++) {
      const prev = sorted[k - 1];
      const cur = sorted[k];
      if (prev && cur && prev.weekday === cur.weekday && cur.startTime < prev.endTime) {
        ctx.addIssue({
          code: 'custom',
          path: ['hours', cur.i, 'startTime'],
          message: 'Faixas do mesmo dia não podem se sobrepor',
        });
      }
    }
  });
export type WorkingHoursInput = z.input<typeof workingHoursInputSchema>;

/** PUT /admin/barbers/:id/services — replaces the set. */
export const barberServicesInputSchema = z.object({
  serviceIds: z
    .array(z.uuid())
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, 'Serviço repetido'),
});
export type BarberServicesInput = z.input<typeof barberServicesInputSchema>;

/** PUT /admin/barbers/:id/user — null unlinks. */
export const barberUserInputSchema = z.object({ userId: z.uuid().nullable() });
export type BarberUserInput = z.input<typeof barberUserInputSchema>;

export const linkedUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  avatarUrl: z.string().nullable(),
});

export const adminBarberSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  bio: z.string().nullable(),
  instagram: z.string().nullable(),
  photoUrl: z.string().nullable(),
  displayOrder: z.number().int(),
  active: z.boolean(),
  user: linkedUserSchema.nullable(),
  serviceIds: z.array(z.uuid()),
  workingHours: z.array(workingHourSchema),
});
export type AdminBarber = z.infer<typeof adminBarberSchema>;

// ── users (to link a barber) ────────────────────────────────────────────────

export const adminUserSearchQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
});

export const adminUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  avatarUrl: z.string().nullable(),
  roles: z.array(z.enum(ROLES)),
  /** Barber record this account is linked to, if any. */
  barberId: z.uuid().nullable(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

export const adminUserPageSchema = paginated(adminUserSchema);
export type AdminUserPage = z.infer<typeof adminUserPageSchema>;

// ── the barber's own profile (seção 9.4) ────────────────────────────────────

/**
 * What a barber may change about himself. Decided with the owner (2026-12-24): the photo.
 * Instagram is still "a confirmar" (Pendências), so it is not here yet.
 */
export const barberSelfUpdateSchema = z.object({ photoUrl: barberFields.photoUrl }).strict();
export type BarberSelfUpdateInput = z.input<typeof barberSelfUpdateSchema>;

export const barberProfileSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  bio: z.string().nullable(),
  instagram: z.string().nullable(),
  photoUrl: z.string().nullable(),
  active: z.boolean(),
});
export type BarberProfile = z.infer<typeof barberProfileSchema>;
