/**
 * The client's .ics download (seção 9.3: GET /me/appointments/:id/ics). Only the client's own
 * appointment: someone else's looks the same as one that does not exist (404). The texts come
 * from `appointmentCalendarEvent`, the same function the front uses for the Google link.
 */
import { formatInTimeZone } from 'date-fns-tz';
import { appointmentCalendarEvent } from '@seorafa/shared';
import type { PrismaClient } from '../../lib/prisma';
import type { ContentService } from '../content/content.service';
import { appointmentNotFound } from './appointments.service';
import { buildIcs } from './ics';

export interface CalendarDeps {
  prisma: PrismaClient;
  content: Pick<ContentService, 'getPublic'>;
  /** The front's URL (APP_URL): the link back to "Minha conta" and the UID's domain. */
  appUrl: string;
  timeZone: string;
  now: () => Date;
}

export function createCalendarService({ prisma, content, appUrl, timeZone, now }: CalendarDeps) {
  const accountUrl = new URL('/minha-conta', appUrl).toString();
  const uidDomain = new URL(appUrl).hostname;

  async function icsForClient(
    clientId: string,
    id: string,
  ): Promise<{ filename: string; body: string }> {
    const a = await prisma.appointment.findFirst({
      where: { id, clientId },
      include: { barber: { select: { name: true } } },
    });
    if (!a) throw appointmentNotFound();
    const { contact } = await content.getPublic();

    const event = appointmentCalendarEvent(
      {
        serviceName: a.serviceName,
        barberName: a.barber.name,
        priceCents: a.priceCents,
        durationMin: a.durationMin,
        startsAt: a.startsAt.toISOString(),
        endsAt: a.endsAt.toISOString(),
      },
      contact,
      accountUrl,
    );
    const body = buildIcs({
      uid: `${a.id}@${uidDomain}`,
      stamp: now(),
      event,
      url: accountUrl,
      cancelled: a.status === 'cancelled_by_client' || a.status === 'cancelled_by_shop',
    });
    const when = formatInTimeZone(a.startsAt, timeZone, "yyyy-MM-dd-HH'h'mm");
    return { filename: `seorafa-${when}.ics`, body };
  }

  return { icsForClient };
}

export type CalendarService = ReturnType<typeof createCalendarService>;
