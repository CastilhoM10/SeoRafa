/**
 * iCalendar file (RFC 5545) for one appointment: the "Baixar .ics" of seção 12.2. Pure.
 *
 * - times in UTC (no VTIMEZONE needed); CRLF line endings; lines folded at 75 octets
 *   without splitting a UTF-8 character; TEXT values escaped
 * - UID = the appointment id, so re-downloading after a cancellation (STATUS:CANCELLED,
 *   higher SEQUENCE) updates the event a calendar app already imported
 * - a reminder 1 hour before
 */
import { compactUtc, SHOP_NAME, type CalendarEvent } from '@seorafa/shared';

export interface IcsInput {
  uid: string;
  /** When the file is generated (DTSTAMP). */
  stamp: Date;
  event: CalendarEvent;
  url: string;
  cancelled: boolean;
}

/** RFC 5545 §3.3.11 TEXT. */
export function escapeText(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

const encoder = new TextEncoder();

/** RFC 5545 §3.1: at most 75 octets per line; continuation lines start with a space. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // the leading space counts
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

export function buildIcs({ uid, stamp, event, url, cancelled }: IcsInput): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//Castilho Solutions//${SHOP_NAME}//PT-BR`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${compactUtc(stamp.toISOString())}`,
    `DTSTART:${compactUtc(event.startsAt)}`,
    `DTEND:${compactUtc(event.endsAt)}`,
    `SUMMARY:${escapeText(event.title)}`,
    `DESCRIPTION:${escapeText(event.details)}`,
    `LOCATION:${escapeText(event.location)}`,
    `URL:${url}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    `SEQUENCE:${cancelled ? 1 : 0}`,
    ...(cancelled
      ? []
      : [
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${escapeText(event.title)}`,
          'TRIGGER:-PT1H',
          'END:VALARM',
        ]),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
