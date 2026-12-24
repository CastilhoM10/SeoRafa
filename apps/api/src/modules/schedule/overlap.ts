import { BLOCKING_APPOINTMENT_STATUSES } from '@seorafa/shared';
import type { PrismaClient } from '../../lib/prisma';

/**
 * Active appointments (the ones holding a slot) intersecting [start, end).
 * `barberId: null` = any barber (a whole-shop block or a closed day).
 */
export function countOverlappingAppointments(
  prisma: Pick<PrismaClient, 'appointment'>,
  barberId: string | null,
  start: Date,
  end: Date,
): Promise<number> {
  return prisma.appointment.count({
    where: {
      ...(barberId && { barberId }),
      status: { in: [...BLOCKING_APPOINTMENT_STATUSES] },
      startsAt: { lt: end },
      endsAt: { gt: start },
    },
  });
}
