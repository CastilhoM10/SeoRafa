/**
 * Free slots of one barber, for one service, on one calendar day (seção 4.3).
 *
 * Pure: no database, no clock. The caller loads the rows and passes `now`; the same function
 * lists the slots (GET /public/availability) and re-checks a booking on the server (item 1.11).
 *
 *   1. closed day                          → nothing
 *   2. working hours of that weekday, as instants in `timeZone`
 *   3. minus recurring blocks valid that day and one-off blocks (barber's and whole shop's)
 *   4. minus appointments holding a slot (pending | confirmed | completed | no_show)
 *   5. candidate starts every `slotStepMinutes`, on a grid that starts at each working range's
 *      start; [start, start + duration) must fit entirely in a free range
 *   6. not before now + minAdvanceMinutes; nothing after today + maxDaysAhead (shop's today)
 *   7. barber must do the service
 *
 * Wall-clock values ("YYYY-MM-DD", "HH:MM") are in `timeZone`; instants are UTC `Date`s.
 */
import { addDays, format } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { BLOCKING_APPOINTMENT_STATUSES, type AppointmentStatus } from '@seorafa/shared';
import { subtractIntervals, type Interval } from './intervals';

export interface WeeklyRange {
  /** 0 = domingo … 6 = sábado. */
  weekday: number;
  startTime: string;
  endTime: string;
}

export interface RecurringBlockInput extends WeeklyRange {
  validFrom: string;
  validUntil: string | null;
}

export interface AvailabilityInput {
  /** Calendar day in `timeZone`, "YYYY-MM-DD". */
  date: string;
  timeZone: string;
  now: Date;
  serviceDurationMin: number;
  barberDoesService: boolean;
  isClosedDay: boolean;
  /** The barber's ranges, any weekday (filtered here). */
  workingHours: readonly WeeklyRange[];
  /** The barber's and the whole shop's (filtered by weekday and validity here). */
  recurringBlocks: readonly RecurringBlockInput[];
  /** The barber's and the whole shop's; any that intersect the day. */
  timeBlocks: readonly { startsAt: Date; endsAt: Date }[];
  /** The barber's; any status (filtered here). */
  appointments: readonly { startsAt: Date; endsAt: Date; status: AppointmentStatus }[];
  rules: {
    slotStepMinutes: number;
    minAdvanceMinutes: number;
    maxDaysAhead: number;
  };
}

export interface Slot {
  startsAt: Date;
  endsAt: Date;
}

const MIN = 60_000;
const BLOCKING = new Set<AppointmentStatus>(BLOCKING_APPOINTMENT_STATUSES);

/** Weekday of a calendar day (time-zone independent). */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** "YYYY-MM-DD" of `instant` in `timeZone`. */
export function localDate(instant: Date, timeZone: string): string {
  return formatInTimeZone(instant, timeZone, 'yyyy-MM-dd');
}

function zoned(date: string, hhmm: string, timeZone: string): number {
  return fromZonedTime(`${date}T${hhmm}:00`, timeZone).getTime();
}

function lastBookableDay(now: Date, timeZone: string, maxDaysAhead: number): string {
  const today = localDate(now, timeZone);
  // noon avoids any DST edge when adding days to a calendar date
  return format(addDays(new Date(`${today}T12:00:00`), maxDaysAhead), 'yyyy-MM-dd');
}

export function availability(input: AvailabilityInput): Slot[] {
  const { date, timeZone, now, rules } = input;
  const durationMs = input.serviceDurationMin * MIN;
  const stepMs = rules.slotStepMinutes * MIN;

  if (!input.barberDoesService || input.isClosedDay) return [];
  if (date > lastBookableDay(now, timeZone, rules.maxDaysAhead)) return [];

  const weekday = weekdayOf(date);
  const toInterval = (r: WeeklyRange): Interval => ({
    start: zoned(date, r.startTime, timeZone),
    end: zoned(date, r.endTime, timeZone),
  });

  const working = input.workingHours.filter((h) => h.weekday === weekday).map(toInterval);
  if (working.length === 0) return [];

  const busy: Interval[] = [
    ...input.recurringBlocks
      .filter(
        (b) =>
          b.weekday === weekday &&
          b.validFrom <= date &&
          (b.validUntil === null || date <= b.validUntil),
      )
      .map(toInterval),
    ...input.timeBlocks.map((b) => ({ start: b.startsAt.getTime(), end: b.endsAt.getTime() })),
    ...input.appointments
      .filter((a) => BLOCKING.has(a.status))
      .map((a) => ({ start: a.startsAt.getTime(), end: a.endsAt.getTime() })),
  ];

  const earliest = now.getTime() + rules.minAdvanceMinutes * MIN;
  const starts = new Set<number>();

  for (const range of working) {
    const free = subtractIntervals([range], busy);
    for (let t = range.start; t + durationMs <= range.end; t += stepMs) {
      if (t < earliest) continue;
      if (free.some((f) => f.start <= t && t + durationMs <= f.end)) starts.add(t);
    }
  }

  return [...starts]
    .sort((a, b) => a - b)
    .map((t) => ({ startsAt: new Date(t), endsAt: new Date(t + durationMs) }));
}

/** Server-side re-check of a booking: is `startsAt` exactly one of the free slots? */
export function isSlotAvailable(input: AvailabilityInput, startsAt: Date): boolean {
  return availability(input).some((s) => s.startsAt.getTime() === startsAt.getTime());
}
