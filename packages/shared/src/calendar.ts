/**
 * "Adicionar ao Google Agenda" and the .ics download (ADR-003: a template link + a file; no
 * access to the client's calendar). One description of the event, used by both, so the
 * link the front builds and the file the API serves always say the same thing.
 */

export const SHOP_NAME = 'SeoRafa';

export interface CalendarEvent {
  title: string;
  /** Plain text, lines separated by "\n". */
  details: string;
  location: string;
  /** ISO 8601 instants. */
  startsAt: string;
  endsAt: string;
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function appointmentCalendarEvent(
  appointment: {
    serviceName: string;
    barberName: string;
    priceCents: number;
    durationMin: number;
    startsAt: string;
    endsAt: string;
  },
  shop: { address: string; phone: string },
  /** Where the client manages (and cancels) the appointment, e.g. `${APP_URL}/minha-conta`. */
  accountUrl: string,
): CalendarEvent {
  const a = appointment;
  return {
    title: `${a.serviceName} com ${a.barberName} · ${SHOP_NAME}`,
    details: [
      `Serviço: ${a.serviceName} (${a.durationMin} min)`,
      `Barbeiro: ${a.barberName}`,
      `Valor: ${brl.format(a.priceCents / 100)}`,
      `Telefone da barbearia: ${shop.phone}`,
      `Ver ou cancelar: ${accountUrl}`,
    ].join('\n'),
    location: shop.address,
    startsAt: a.startsAt,
    endsAt: a.endsAt,
  };
}

/** "2027-01-05T13:00:00.000Z" → "20270105T130000Z" (iCalendar / Google UTC form). */
export function compactUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new RangeError(`Invalid instant: ${iso}`);
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** Seção 12.2: https://calendar.google.com/calendar/render?action=TEMPLATE&… */
export function googleCalendarUrl(e: CalendarEvent): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${compactUtc(e.startsAt)}/${compactUtc(e.endsAt)}`,
    details: e.details,
    location: e.location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
