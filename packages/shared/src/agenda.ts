/**
 * The shop's side of the appointments (seção 9.4; the owner's view reuses it in item 1.13):
 * the agenda with the client's data and the status the shop records after the appointment.
 */
import { z } from 'zod';
import { APPOINTMENT_STATUSES } from './enums';
import { instantSchema } from './schedule';

const MAX_AGENDA_RANGE_MS = 31 * 24 * 60 * 60 * 1000;

/** Appointments intersecting [from, to). At most 31 days (a month view). */
export const agendaQuerySchema = z
  .object({ from: instantSchema, to: instantSchema })
  .strict()
  .refine((q) => new Date(q.to).getTime() > new Date(q.from).getTime(), {
    path: ['to'],
    message: '`to` precisa ser depois de `from`',
  })
  .refine((q) => new Date(q.to).getTime() - new Date(q.from).getTime() <= MAX_AGENDA_RANGE_MS, {
    path: ['to'],
    message: 'Período de no máximo 31 dias',
  });

/** What the shop marks once the appointment has started (seção 4.2). */
export const SHOP_RESULT_STATUSES = ['completed', 'no_show'] as const;
export type ShopResultStatus = (typeof SHOP_RESULT_STATUSES)[number];

export const appointmentStatusUpdateSchema = z
  .object({ status: z.enum(SHOP_RESULT_STATUSES) })
  .strict();

export const agendaAppointmentSchema = z.object({
  id: z.uuid(),
  barber: z.object({ id: z.uuid(), name: z.string() }),
  /** Seção 3: the barber sees the client's data only on his own agenda. */
  client: z.object({ id: z.uuid(), name: z.string(), phone: z.string().nullable() }),
  service: z.object({ id: z.uuid(), name: z.string() }),
  priceCents: z.number().int(),
  durationMin: z.number().int(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(APPOINTMENT_STATUSES),
  note: z.string().nullable(),
  cancelledAt: z.string().nullable(),
});
export type AgendaAppointment = z.infer<typeof agendaAppointmentSchema>;

/**
 * 409 codes of the status change:
 * - INVALID_STATUS_TRANSITION → cancelled, or already in that status
 * - APPOINTMENT_NOT_STARTED   → completed/no-show only after the start time
 */
export const AGENDA_ERROR_CODES = {
  invalidTransition: 'INVALID_STATUS_TRANSITION',
  notStarted: 'APPOINTMENT_NOT_STARTED',
} as const;
