/**
 * Booking rules that depend only on values (seção 4.1 / 4.2). Pure, unit-tested.
 */
import type { AppointmentStatus, ShopResultStatus } from '@seorafa/shared';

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

/**
 * Results the shop may record (seção 4.2: confirmed → completed | no_show). A wrong mark can
 * be corrected (completed ↔ no_show); cancelled appointments are final.
 */
const SHOP_TRANSITIONS: Record<AppointmentStatus, readonly ShopResultStatus[]> = {
  pending: ['completed', 'no_show'],
  confirmed: ['completed', 'no_show'],
  completed: ['no_show'],
  no_show: ['completed'],
  cancelled_by_client: [],
  cancelled_by_shop: [],
};

export function canShopMark(from: AppointmentStatus, to: ShopResultStatus): boolean {
  return SHOP_TRANSITIONS[from].includes(to);
}

/** Completed / no-show only make sense once the appointment has started. */
export function hasStarted(appointment: { startsAt: Date }, now: Date): boolean {
  return appointment.startsAt.getTime() <= now.getTime();
}
