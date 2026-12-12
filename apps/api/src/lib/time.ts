/**
 * Prisma maps Postgres `time` columns to JS `Date` (on 1970-01-01, UTC).
 * These helpers convert between that representation and "HH:MM" wall-clock strings.
 *
 * The stored value is a wall-clock time in TZ_BUSINESS — not a UTC instant.
 * Only the availability calculation turns it into real instants.
 */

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
