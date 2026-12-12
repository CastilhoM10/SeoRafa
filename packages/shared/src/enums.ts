export const ROLES = ['client', 'barber', 'owner', 'superadmin'] as const;
export type Role = (typeof ROLES)[number];

export const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'completed',
  'no_show',
  'cancelled_by_client',
  'cancelled_by_shop',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Statuses that occupy a slot (same set used by the exclusion constraint). */
export const BLOCKING_APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'completed',
  'no_show',
] as const satisfies readonly AppointmentStatus[];

export const REVIEW_STATUSES = ['pending', 'approved', 'hidden'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const MEDIA_KINDS = ['gallery', 'team', 'site'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];
