/**
 * Public API (seção 9.2): no login, so NEVER client data, reasons of blocks or linked
 * accounts (seção 4.5, ADR-002). Each schema lists exactly what may leave the server.
 */
import { z } from 'zod';
import { SITE_SECTIONS, siteContentSchema } from './content';
import { dateOnlySchema } from './schedule';

/** GET /public/content — texts plus the enabled sections, in display order. */
export const publicContentSchema = siteContentSchema
  .omit({ sections: true })
  .extend({ sections: z.array(z.enum(SITE_SECTIONS)) });
export type PublicContent = z.infer<typeof publicContentSchema>;

/** GET /public/services — active services. */
export const publicServiceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  priceCents: z.number().int(),
  durationMin: z.number().int(),
});
export type PublicService = z.infer<typeof publicServiceSchema>;

/** GET /public/barbers — active barbers, with the active services each one does. */
export const publicBarberSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  bio: z.string().nullable(),
  instagram: z.string().nullable(),
  photoUrl: z.string().nullable(),
  serviceIds: z.array(z.uuid()),
});
export type PublicBarber = z.infer<typeof publicBarberSchema>;

/** GET /public/availability?barberId&serviceId&date */
export const availabilityQuerySchema = z.object({
  barberId: z.uuid(),
  serviceId: z.uuid(),
  /** Calendar day in the shop's time zone. */
  date: dateOnlySchema,
});

export const slotSchema = z.object({ startsAt: z.string(), endsAt: z.string() });
export type PublicSlot = z.infer<typeof slotSchema>;

export const availabilityResponseSchema = z.object({
  date: z.string(),
  slots: z.array(slotSchema),
});
export type AvailabilityResponse = z.infer<typeof availabilityResponseSchema>;

export const PUBLIC_SCHEDULE_MAX_DAYS = 31;

/** GET /public/schedule?from&to&barberId? — calendar days (inclusive) in the shop's time zone. */
export const publicScheduleQuerySchema = z
  .object({
    from: dateOnlySchema,
    to: dateOnlySchema,
    barberId: z.uuid().optional(),
  })
  .refine((q) => q.to >= q.from, { path: ['to'], message: '`to` não pode ser antes de `from`' })
  .refine(
    (q) =>
      (new Date(`${q.to}T00:00:00Z`).getTime() - new Date(`${q.from}T00:00:00Z`).getTime()) /
        86_400_000 <
      PUBLIC_SCHEDULE_MAX_DAYS,
    { path: ['to'], message: `Período de no máximo ${PUBLIC_SCHEDULE_MAX_DAYS} dias` },
  );

/** Busy time of one barber (appointments and blocks merged). Nothing else, ever. */
export const busyIntervalSchema = z
  .object({ barberId: z.uuid(), startsAt: z.string(), endsAt: z.string() })
  .strict();
export type BusyInterval = z.infer<typeof busyIntervalSchema>;

export const publicScheduleResponseSchema = z.object({
  from: z.string(),
  to: z.string(),
  busy: z.array(busyIntervalSchema),
});
export type PublicScheduleResponse = z.infer<typeof publicScheduleResponseSchema>;
