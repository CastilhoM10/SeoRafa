/**
 * Prisma maps Postgres `time` columns to JS `Date` (on 1970-01-01, UTC).
 * These helpers convert between that representation and "HH:MM" wall-clock strings.
 *
 * The stored value is a wall-clock time in TZ_BUSINESS — not a UTC instant.
 * Only the availability calculation turns it into real instants.
 */

import { fromZonedTime } from 'date-fns-tz';

const HH_MM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function timeOfDay(hhmm: string): Date {
  const match = HH_MM.exec(hhmm);
  if (!match) throw new Error(`Invalid time of day: "${hhmm}" (expected HH:MM)`);
  return new Date(Date.UTC(1970, 0, 1, Number(match[1]), Number(match[2])));
}

export function formatTimeOfDay(date: Date): string {
  const h = String(date.getUTCHours()).padStart(2, '0');
  const m = String(date.getUTCMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Postgres `date` columns come back as JS `Date` at 00:00 UTC. A "YYYY-MM-DD" string is a
 * calendar day, with no time zone.
 */
const YYYY_MM_DD = /^\d{4}-\d{2}-\d{2}$/;

export function dateOnly(ymd: string): Date {
  const d = new Date(`${ymd}T00:00:00Z`);
  if (!YYYY_MM_DD.test(ymd) || Number.isNaN(d.getTime()) || formatDateOnly(d) !== ymd) {
    throw new Error(`Invalid date: "${ymd}" (expected YYYY-MM-DD)`);
  }
  return d;
}

export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * The real instants [start, end) of calendar day `ymd` in time zone `tz`.
 * Handles DST (a day may last 23 or 25 hours).
 */
export function zonedDayRange(ymd: string, tz: string): { start: Date; end: Date } {
  const day = dateOnly(ymd);
  const next = formatDateOnly(new Date(day.getTime() + 24 * 60 * 60 * 1000));
  return {
    start: fromZonedTime(`${ymd}T00:00:00`, tz),
    end: fromZonedTime(`${next}T00:00:00`, tz),
  };
}
