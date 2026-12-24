/**
 * Loads what `availability()` needs for (barber, service, day) and runs it. The booking
 * (item 1.11) uses `loadInput` + `isSlotAvailable` to re-check on the server.
 */
import { BLOCKING_APPOINTMENT_STATUSES, type Settings } from '@seorafa/shared';
import { AppError } from '../../lib/app-error';
import type { PrismaClient } from '../../lib/prisma';
import { dateOnly, formatDateOnly, formatTimeOfDay, zonedDayRange } from '../../lib/time';
import { availability, weekdayOf, type AvailabilityInput, type Slot } from './availability';

export interface AvailabilityDeps {
  prisma: PrismaClient;
  settings: { get(): Promise<Settings> };
  timeZone: string;
  now: () => Date;
}

export const barberNotFound = () =>
  new AppError('BARBER_NOT_FOUND', 404, 'Barbeiro não encontrado');
export const serviceNotFound = () =>
  new AppError('SERVICE_NOT_FOUND', 404, 'Serviço não encontrado');

export function createAvailabilityService({ prisma, settings, timeZone, now }: AvailabilityDeps) {
  /** 404 for unknown or inactive barbers/services (the public never sees inactive ones). */
  async function loadInput(
    barberId: string,
    serviceId: string,
    date: string,
  ): Promise<{
    input: AvailabilityInput;
    service: { id: string; name: string; priceCents: number; durationMin: number };
  }> {
    const [barber, service] = await Promise.all([
      prisma.barber.findFirst({
        where: { id: barberId, active: true },
        select: { id: true, services: { where: { serviceId }, select: { serviceId: true } } },
      }),
      prisma.service.findFirst({
        where: { id: serviceId, active: true },
        select: { id: true, name: true, priceCents: true, durationMin: true },
      }),
    ]);
    if (!barber) throw barberNotFound();
    if (!service) throw serviceNotFound();

    const { start, end } = zonedDayRange(date, timeZone);
    const weekday = weekdayOf(date);
    const day = dateOnly(date);
    const barberOrShop = { OR: [{ barberId }, { barberId: null }] };

    const [closed, workingHours, recurring, timeBlocks, appointments, rules] = await Promise.all([
      prisma.closedDay.findUnique({ where: { date: day }, select: { date: true } }),
      prisma.workingHour.findMany({ where: { barberId, weekday } }),
      prisma.recurringBlock.findMany({
        where: {
          weekday,
          validFrom: { lte: day },
          AND: [barberOrShop, { OR: [{ validUntil: null }, { validUntil: { gte: day } }] }],
        },
      }),
      prisma.timeBlock.findMany({
        where: { ...barberOrShop, startsAt: { lt: end }, endsAt: { gt: start } },
        select: { startsAt: true, endsAt: true },
      }),
      prisma.appointment.findMany({
        where: {
          barberId,
          status: { in: [...BLOCKING_APPOINTMENT_STATUSES] },
          startsAt: { lt: end },
          endsAt: { gt: start },
        },
        select: { startsAt: true, endsAt: true, status: true },
      }),
      settings.get(),
    ]);

    const toRange = (r: { weekday: number; startTime: Date; endTime: Date }) => ({
      weekday: r.weekday,
      startTime: formatTimeOfDay(r.startTime),
      endTime: formatTimeOfDay(r.endTime),
    });

    return {
      service,
      input: {
        date,
        timeZone,
        now: now(),
        serviceDurationMin: service.durationMin,
        barberDoesService: barber.services.length > 0,
        isClosedDay: closed !== null,
        workingHours: workingHours.map(toRange),
        recurringBlocks: recurring.map((r) => ({
          ...toRange(r),
          validFrom: formatDateOnly(r.validFrom),
          validUntil: r.validUntil ? formatDateOnly(r.validUntil) : null,
        })),
        timeBlocks,
        appointments,
        rules: {
          slotStepMinutes: rules['booking.slot_step_minutes'],
          minAdvanceMinutes: rules['booking.min_advance_minutes'],
          maxDaysAhead: rules['booking.max_days_ahead'],
        },
      },
    };
  }

  async function forDay(barberId: string, serviceId: string, date: string): Promise<Slot[]> {
    return availability((await loadInput(barberId, serviceId, date)).input);
  }

  return { loadInput, forDay };
}

export type AvailabilityService = ReturnType<typeof createAvailabilityService>;
