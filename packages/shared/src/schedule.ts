/**
 * Owner panel — schedule exceptions (seção 9.5): one-off blocks, recurring blocks (e.g. lunch
 * every Tuesday), closed days (holidays) and the booking rules (settings).
 *
 * `barberId: null` means the whole shop. Instants are ISO 8601 with an offset; calendar days
 * are "YYYY-MM-DD"; wall-clock times are "HH:MM" in the shop's time zone.
 */
import { z } from 'zod';
import { timeOfDaySchema } from './catalog';
import { settingsSchema } from './settings';

const nullableReason = z
  .string()
  .trim()
  .max(200)
  .transform((v) => (v === '' ? null : v))
  .nullable();

export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, 'Data inválida');

/** ISO 8601 instant with an explicit offset or Z ("2027-01-05T12:00:00-03:00"). */
export const instantSchema = z.iso.datetime({ offset: true });

const MAX_BLOCK_MS = 366 * 24 * 60 * 60 * 1000;
const MAX_LIST_RANGE_MS = 366 * 24 * 60 * 60 * 1000;
const after = (a: string, b: string) => new Date(a).getTime() > new Date(b).getTime();

// ── one-off blocks (time_blocks) ────────────────────────────────────────────

function checkBlockRange(v: { startsAt: string; endsAt: string }, ctx: z.RefinementCtx): void {
  if (!after(v.endsAt, v.startsAt)) {
    ctx.addIssue({
      code: 'custom',
      path: ['endsAt'],
      message: 'O fim precisa ser depois do início',
    });
  } else if (new Date(v.endsAt).getTime() - new Date(v.startsAt).getTime() > MAX_BLOCK_MS) {
    ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'Bloqueio de no máximo 1 ano' });
  }
}

export const timeBlockCreateSchema = z
  .object({
    barberId: z.uuid().nullable(),
    startsAt: instantSchema,
    endsAt: instantSchema,
    reason: nullableReason.optional().default(null),
  })
  .superRefine(checkBlockRange);
export type TimeBlockCreateInput = z.input<typeof timeBlockCreateSchema>;

/** Partial; the start/end order is checked against the stored block on the server. */
export const timeBlockUpdateSchema = z
  .object({
    barberId: z.uuid().nullable(),
    startsAt: instantSchema,
    endsAt: instantSchema,
    reason: nullableReason,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo');
export type TimeBlockUpdateInput = z.input<typeof timeBlockUpdateSchema>;

export const timeBlockListQuerySchema = z
  .object({
    from: instantSchema,
    to: instantSchema,
    /** The barber's blocks plus the whole-shop ones (both affect his agenda). */
    barberId: z.uuid().optional(),
  })
  .refine((q) => after(q.to, q.from), {
    path: ['to'],
    message: '`to` precisa ser depois de `from`',
  })
  .refine((q) => new Date(q.to).getTime() - new Date(q.from).getTime() <= MAX_LIST_RANGE_MS, {
    path: ['to'],
    message: 'Período de no máximo 1 ano',
  });

export const adminTimeBlockSchema = z.object({
  id: z.uuid(),
  barberId: z.uuid().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  reason: z.string().nullable(),
  createdBy: z.uuid().nullable(),
});
export type AdminTimeBlock = z.infer<typeof adminTimeBlockSchema>;

/**
 * Create/update answer: the block + how many active appointments fall inside it.
 * They are NOT cancelled automatically; the panel warns the owner.
 */
export const timeBlockResultSchema = adminTimeBlockSchema.extend({
  overlappingAppointments: z.number().int(),
});
export type TimeBlockResult = z.infer<typeof timeBlockResultSchema>;

// ── recurring blocks ────────────────────────────────────────────────────────

const recurringFields = {
  barberId: z.uuid().nullable(),
  /** 0 = domingo … 6 = sábado. */
  weekday: z.number().int().min(0).max(6),
  startTime: timeOfDaySchema,
  endTime: timeOfDaySchema,
  validFrom: dateOnlySchema,
  /** null = no end. */
  validUntil: dateOnlySchema.nullable(),
  reason: nullableReason,
};

export const recurringBlockCreateSchema = z
  .object({
    ...recurringFields,
    validUntil: recurringFields.validUntil.optional().default(null),
    reason: recurringFields.reason.optional().default(null),
  })
  .superRefine((v, ctx) => checkRecurring(v, ctx));
export type RecurringBlockCreateInput = z.input<typeof recurringBlockCreateSchema>;

export const recurringBlockUpdateSchema = z
  .object(recurringFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo');
export type RecurringBlockUpdateInput = z.input<typeof recurringBlockUpdateSchema>;

export const recurringBlockListQuerySchema = z.object({ barberId: z.uuid().optional() });

export const adminRecurringBlockSchema = z.object({
  id: z.uuid(),
  barberId: z.uuid().nullable(),
  weekday: z.number().int(),
  startTime: z.string(),
  endTime: z.string(),
  validFrom: z.string(),
  validUntil: z.string().nullable(),
  reason: z.string().nullable(),
});
export type AdminRecurringBlock = z.infer<typeof adminRecurringBlockSchema>;

/** Shared by the schema and by the server after merging a partial update. */
export function recurringBlockIssues(v: {
  startTime: string;
  endTime: string;
  validFrom: string;
  validUntil: string | null;
}): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  if (v.endTime <= v.startTime) {
    issues.push({ path: 'endTime', message: 'O fim precisa ser depois do início' });
  }
  if (v.validUntil !== null && v.validUntil < v.validFrom) {
    issues.push({ path: 'validUntil', message: 'O fim da vigência precisa ser depois do início' });
  }
  return issues;
}

function checkRecurring(v: Parameters<typeof recurringBlockIssues>[0], ctx: z.RefinementCtx): void {
  for (const issue of recurringBlockIssues(v)) {
    ctx.addIssue({ code: 'custom', path: [issue.path], message: issue.message });
  }
}

// ── closed days ─────────────────────────────────────────────────────────────

export const closedDayCreateSchema = z.object({
  date: dateOnlySchema,
  reason: nullableReason.optional().default(null),
});
export type ClosedDayCreateInput = z.input<typeof closedDayCreateSchema>;

export const closedDayUpdateSchema = z.object({ reason: nullableReason });

export const closedDayListQuerySchema = z.object({
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
});

export const adminClosedDaySchema = z.object({
  date: z.string(),
  reason: z.string().nullable(),
});
export type AdminClosedDay = z.infer<typeof adminClosedDaySchema>;

/** Create answer: active appointments already booked that day (not cancelled automatically). */
export const closedDayResultSchema = adminClosedDaySchema.extend({
  overlappingAppointments: z.number().int(),
});
export type ClosedDayResult = z.infer<typeof closedDayResultSchema>;

// ── settings ────────────────────────────────────────────────────────────────

/** PUT /admin/settings: any subset of the keys; unknown keys are refused. */
export const settingsUpdateSchema = settingsSchema
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos uma regra');
export type SettingsUpdateInput = z.input<typeof settingsUpdateSchema>;

// ── the barber's own blocks (seção 9.4) ─────────────────────────────────────
// No `barberId` here: the server always uses the caller's own barber. Strict, so a request
// that tries to name another barber is refused instead of silently ignored.

export const barberTimeBlockCreateSchema = z
  .object({
    startsAt: instantSchema,
    endsAt: instantSchema,
    reason: nullableReason.optional().default(null),
  })
  .strict()
  .superRefine(checkBlockRange);
export type BarberTimeBlockCreateInput = z.input<typeof barberTimeBlockCreateSchema>;

export const barberTimeBlockListQuerySchema = z
  .object({ from: instantSchema, to: instantSchema })
  .strict()
  .refine((q) => after(q.to, q.from), {
    path: ['to'],
    message: '`to` precisa ser depois de `from`',
  })
  .refine((q) => new Date(q.to).getTime() - new Date(q.from).getTime() <= MAX_LIST_RANGE_MS, {
    path: ['to'],
    message: 'Período de no máximo 1 ano',
  });

export const barberRecurringBlockCreateSchema = z
  .object({
    weekday: recurringFields.weekday,
    startTime: recurringFields.startTime,
    endTime: recurringFields.endTime,
    validFrom: recurringFields.validFrom,
    validUntil: recurringFields.validUntil.optional().default(null),
    reason: recurringFields.reason.optional().default(null),
  })
  .strict()
  .superRefine((v, ctx) => checkRecurring(v, ctx));
export type BarberRecurringBlockCreateInput = z.input<typeof barberRecurringBlockCreateSchema>;
