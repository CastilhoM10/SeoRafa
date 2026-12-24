/**
 * Client booking (seção 9.3 / 4.4): the logged-in user's own appointments.
 */
import { z } from 'zod';
import { paginated, paginationQuerySchema } from './catalog';
import { APPOINTMENT_STATUSES } from './enums';
import { instantSchema } from './schedule';

/** POST /me/appointments — price and duration come from the server, never from here. */
export const createAppointmentSchema = z
  .object({
    barberId: z.uuid(),
    serviceId: z.uuid(),
    /** Must be exactly one of the slots of GET /public/availability. */
    startsAt: instantSchema,
    note: z
      .string()
      .trim()
      .max(500)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional()
      .default(null),
  })
  .strict();
export type CreateAppointmentInput = z.input<typeof createAppointmentSchema>;

export const myAppointmentsQuerySchema = paginationQuerySchema.extend({
  /** upcoming: starts now or later, soonest first · past: already started, latest first. */
  scope: z.enum(['upcoming', 'past']).default('upcoming'),
});

export const myAppointmentSchema = z.object({
  id: z.uuid(),
  barber: z.object({ id: z.uuid(), name: z.string() }),
  /** Snapshot taken at booking time (seção 4.4, passo 5). */
  service: z.object({ id: z.uuid(), name: z.string() }),
  priceCents: z.number().int(),
  durationMin: z.number().int(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(APPOINTMENT_STATUSES),
  note: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  /** The 24h rule (booking.cancel_min_hours), evaluated by the server right now. */
  canCancel: z.boolean(),
});
export type MyAppointment = z.infer<typeof myAppointmentSchema>;

export const myAppointmentPageSchema = paginated(myAppointmentSchema);
export type MyAppointmentPage = z.infer<typeof myAppointmentPageSchema>;

/**
 * 409 codes of booking the front must tell apart:
 * - SLOT_TAKEN       → friendly message + reload the slots (seção 12.2)
 * - BOOKING_LIMIT    → already has booking.max_active_per_client upcoming appointments
 * - CANCEL_TOO_LATE  → less than booking.cancel_min_hours before the start
 * - NOT_CANCELLABLE  → already cancelled, completed or no-show
 */
export const BOOKING_ERROR_CODES = {
  slotTaken: 'SLOT_TAKEN',
  bookingLimit: 'BOOKING_LIMIT',
  cancelTooLate: 'CANCEL_TOO_LATE',
  notCancellable: 'NOT_CANCELLABLE',
} as const;
