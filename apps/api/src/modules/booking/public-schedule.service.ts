/**
 * Public agenda (seção 4.5, ADR-002): for each active barber, ONLY the busy intervals —
 * appointments holding a slot, one-off and recurring blocks (his and the whole shop's) and
 * closed days, merged. Never who, what or why. Clipped to the asked period.
 */
import { addDays, format } from 'date-fns';
import { fromZonedTime } from 'date-fns-tz';
import {
  BLOCKING_APPOINTMENT_STATUSES,
  type BusyInterval,
  type PublicScheduleResponse,
} from '@seorafa/shared';
import type { PrismaClient } from '../../lib/prisma';
import { dateOnly, formatDateOnly, formatTimeOfDay, zonedDayRange } from '../../lib/time';
import { weekdayOf } from './availability';
import { barberNotFound } from './availability.service';
import { mergeIntervals, type Interval } from './intervals';

export interface PublicScheduleDeps {
  prisma: PrismaClient;
  timeZone: string;
}

function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = new Date(`${from}T12:00:00`); format(d, 'yyyy-MM-dd') <= to; d = addDays(d, 1)) {
    days.push(format(d, 'yyyy-MM-dd'));
  }
  return days;
}

export function createPublicScheduleService({ prisma, timeZone }: PublicScheduleDeps) {
  async function busy(q: {
    from: string;
    to: string;
    barberId?: string | undefined;
  }): Promise<PublicScheduleResponse> {
    const rangeStart = zonedDayRange(q.from, timeZone).start;
    const rangeEnd = zonedDayRange(q.to, timeZone).end;

    const barbers = await prisma.barber.findMany({
      where: { active: true, ...(q.barberId && { id: q.barberId }) },
      select: { id: true },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });
    if (q.barberId && barbers.length === 0) throw barberNotFound();
    const ids = barbers.map((b) => b.id);
    const barberOrShop = { OR: [{ barberId: { in: ids } }, { barberId: null }] };
    const overlaps = { startsAt: { lt: rangeEnd }, endsAt: { gt: rangeStart } };

    const [appointments, timeBlocks, recurring, closedDays] = await Promise.all([
      prisma.appointment.findMany({
        where: {
          barberId: { in: ids },
          status: { in: [...BLOCKING_APPOINTMENT_STATUSES] },
          ...overlaps,
        },
        select: { barberId: true, startsAt: true, endsAt: true },
      }),
      prisma.timeBlock.findMany({
        where: { ...barberOrShop, ...overlaps },
        select: { barberId: true, startsAt: true, endsAt: true },
      }),
      prisma.recurringBlock.findMany({
        where: {
          validFrom: { lte: dateOnly(q.to) },
          AND: [
            barberOrShop,
            { OR: [{ validUntil: null }, { validUntil: { gte: dateOnly(q.from) } }] },
          ],
        },
      }),
      prisma.closedDay.findMany({
        where: { date: { gte: dateOnly(q.from), lte: dateOnly(q.to) } },
        select: { date: true },
      }),
    ]);

    /** barberId null = applies to every barber. */
    const pieces: { barberId: string | null; interval: Interval }[] = [];
    const add = (barberId: string | null, start: Date, end: Date) =>
      pieces.push({ barberId, interval: { start: start.getTime(), end: end.getTime() } });

    for (const a of appointments) add(a.barberId, a.startsAt, a.endsAt);
    for (const b of timeBlocks) add(b.barberId, b.startsAt, b.endsAt);
    for (const c of closedDays) {
      const { start, end } = zonedDayRange(formatDateOnly(c.date), timeZone);
      add(null, start, end);
    }
    for (const day of daysBetween(q.from, q.to)) {
      const weekday = weekdayOf(day);
      for (const r of recurring) {
        const from = formatDateOnly(r.validFrom);
        const until = r.validUntil ? formatDateOnly(r.validUntil) : null;
        if (r.weekday !== weekday || day < from || (until !== null && day > until)) continue;
        add(
          r.barberId,
          fromZonedTime(`${day}T${formatTimeOfDay(r.startTime)}:00`, timeZone),
          fromZonedTime(`${day}T${formatTimeOfDay(r.endTime)}:00`, timeZone),
        );
      }
    }

    const clip = { start: rangeStart.getTime(), end: rangeEnd.getTime() };
    const result: BusyInterval[] = [];
    for (const id of ids) {
      const mine = pieces
        .filter((p) => p.barberId === id || p.barberId === null)
        .map((p) => ({
          start: Math.max(p.interval.start, clip.start),
          end: Math.min(p.interval.end, clip.end),
        }));
      for (const i of mergeIntervals(mine)) {
        result.push({
          barberId: id,
          startsAt: new Date(i.start).toISOString(),
          endsAt: new Date(i.end).toISOString(),
        });
      }
    }
    return { from: q.from, to: q.to, busy: result };
  }

  return { busy };
}

export type PublicScheduleService = ReturnType<typeof createPublicScheduleService>;
