/**
 * Booking rules that depend only on values (seção 4.1 / 4.2). Pure, unit-tested.
 */
import type { AppointmentStatus } from '@seorafa/shared';

/** Statuses a client may still cancel (seção 4.2). */
export const CANCELLABLE_STATUSES = [
  'pending',
  'confirmed',
] as const satisfies readonly AppointmentStatus[];

export function isCancellableStatus(status: AppointmentStatus): boolean {
  return (CANCELLABLE_STATUSES as readonly AppointmentStatus[]).includes(status);
}

/** Client cancellation: allowed while at least `minHours` remain before the start (≥, inclusive). */
export function canClientCancel(
  appointment: { startsAt: Date; status: AppointmentStatus },
  now: Date,
  minHours: number,
): boolean {
  return (
    isCancellableStatus(appointment.status) &&
    appointment.startsAt.getTime() - now.getTime() >= minHours * 60 * 60 * 1000
  );
}
