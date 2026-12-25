import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '@seorafa/shared';
import { buildIcs, escapeText, foldLine } from './ics';

const event: CalendarEvent = {
  title: 'Corte com João · SeoRafa',
  details: 'Serviço: Corte (30 min)\nValor: R$ 45,00',
  location: 'R. São Paulo, 116 - Vila Belvedere, Americana - SP, 13473-150',
  startsAt: '2027-01-05T13:00:00.000Z',
  endsAt: '2027-01-05T13:30:00.000Z',
};
const input = {
  uid: 'a1b2@seorafa.com.br',
  stamp: new Date('2027-01-04T12:00:00Z'),
  event,
  url: 'https://seorafa.com.br/minha-conta',
  cancelled: false,
};

/** RFC 5545 unfolding: CRLF followed by one space is removed. */
const unfold = (ics: string) => ics.replace(/\r\n /g, '');
const props = (ics: string) =>
  unfold(ics)
    .split('\r\n')
    .filter(Boolean)
    .map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1)] as const);

describe('escapeText', () => {
  it('escapes backslash, semicolon, comma and newlines', () => {
    expect(escapeText('a\\b; c, d\r\ne\nf')).toBe('a\\\\b\\; c\\, d\\ne\\nf');
  });
});

describe('foldLine', () => {
  it('keeps short lines', () => {
    expect(foldLine('SUMMARY:Corte')).toBe('SUMMARY:Corte');
  });

  it('folds at 75 octets without splitting UTF-8 characters, losslessly', () => {
    const line = `DESCRIPTION:${'ção·'.repeat(60)}`;
    const folded = foldLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    for (const p of parts.slice(1)) expect(p.startsWith(' ')).toBe(true);
    expect(folded).not.toContain('\uFFFD');
    expect(unfold(folded)).toBe(line);
  });
});

describe('buildIcs', () => {
  it('one VEVENT in UTC with escaped texts, CRLF and a 1h reminder', () => {
    const ics = buildIcs(input);
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/); // only CRLF line breaks
    const p = props(ics);
    expect(p[0]).toEqual(['BEGIN', 'VCALENDAR']);
    expect(p.at(-1)).toEqual(['END', 'VCALENDAR']);
    const get = (k: string) => p.filter(([key]) => key === k).map(([, v]) => v);
    expect(get('UID')).toEqual(['a1b2@seorafa.com.br']);
    expect(get('DTSTAMP')).toEqual(['20270104T120000Z']);
    expect(get('DTSTART')).toEqual(['20270105T130000Z']);
    expect(get('DTEND')).toEqual(['20270105T133000Z']);
    expect(get('SUMMARY')).toEqual(['Corte com João · SeoRafa']);
    expect(get('DESCRIPTION')[0]).toBe('Serviço: Corte (30 min)\\nValor: R$ 45\\,00');
    expect(get('LOCATION')).toEqual([
      'R. São Paulo\\, 116 - Vila Belvedere\\, Americana - SP\\, 13473-150',
    ]);
    expect(get('STATUS')).toEqual(['CONFIRMED']);
    expect(get('TRIGGER')).toEqual(['-PT1H']);
  });

  it('a cancelled appointment: STATUS:CANCELLED, higher SEQUENCE, no reminder', () => {
    const p = props(buildIcs({ ...input, cancelled: true }));
    expect(p).toContainEqual(['STATUS', 'CANCELLED']);
    expect(p).toContainEqual(['SEQUENCE', '1']);
    expect(p.map(([k]) => k)).not.toContain('TRIGGER');
  });
});
