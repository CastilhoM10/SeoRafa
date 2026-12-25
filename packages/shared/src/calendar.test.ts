import { describe, expect, it } from 'vitest';
import { appointmentCalendarEvent, compactUtc, googleCalendarUrl } from './calendar';

const event = appointmentCalendarEvent(
  {
    serviceName: 'Corte',
    barberName: 'Pardal',
    priceCents: 4500,
    durationMin: 30,
    startsAt: '2027-01-05T13:00:00.000Z',
    endsAt: '2027-01-05T13:30:00.000Z',
  },
  { address: 'R. São Paulo, 116 - Americana - SP', phone: '(19) 99353-3123' },
  'https://seorafa.com.br/minha-conta',
);

describe('appointmentCalendarEvent', () => {
  it('describes the appointment in Portuguese, price formatted in BRL', () => {
    expect(event.title).toBe('Corte com Pardal · SeoRafa');
    expect(event.location).toBe('R. São Paulo, 116 - Americana - SP');
    expect(event.details.split('\n')).toEqual([
      'Serviço: Corte (30 min)',
      'Barbeiro: Pardal',
      'Valor: R$\u00a045,00',
      'Telefone da barbearia: (19) 99353-3123',
      'Ver ou cancelar: https://seorafa.com.br/minha-conta',
    ]);
  });
});

describe('compactUtc', () => {
  it('formats any offset as UTC', () => {
    expect(compactUtc('2027-01-05T13:00:00.000Z')).toBe('20270105T130000Z');
    expect(compactUtc('2027-01-05T10:00:00-03:00')).toBe('20270105T130000Z');
  });

  it('refuses invalid instants', () => {
    expect(() => compactUtc('ontem')).toThrow(RangeError);
  });
});

describe('googleCalendarUrl', () => {
  it('builds the template link of seção 12.2', () => {
    const url = new URL(googleCalendarUrl(event));
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      action: 'TEMPLATE',
      text: 'Corte com Pardal · SeoRafa',
      dates: '20270105T130000Z/20270105T133000Z',
      details: event.details,
      location: event.location,
    });
  });
});
