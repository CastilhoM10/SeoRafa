import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SEED_SITE_CONTENT } from '../../../prisma/seed-data';
import { buildApp } from '../../app';
import {
  createAppointment,
  createBarber,
  createService,
  createTestPrisma,
  resetDb,
} from '../../test/db';
import { testEnv } from '../../test/env';
import { apiError, loginAs } from '../../test/http';

const prisma = createTestPrisma();
let app: FastifyInstance;
const NOW = new Date('2027-01-04T12:00:00Z');

beforeAll(async () => {
  app = await buildApp(testEnv(), { google: null, now: () => NOW });
});
beforeEach(() => resetDb(prisma));
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

/** Tuesday 05/01 10:00 in São Paulo. */
const TEN = new Date('2027-01-05T13:00:00Z');

/** RFC 5545 unfolding, then NAME → value. */
function props(ics: string): Map<string, string> {
  const lines = ics.replace(/\r\n /g, '').split('\r\n').filter(Boolean);
  const out = new Map<string, string>();
  for (const l of lines) {
    const key = l.slice(0, l.indexOf(':'));
    if (!out.has(key)) out.set(key, l.slice(l.indexOf(':') + 1));
  }
  return out;
}

async function myAppointment() {
  const service = await createService(prisma, { name: 'Corte', priceCents: 4500 });
  const barber = await createBarber(prisma, { name: 'Pardal' });
  const me = await loginAs(app, prisma, ['client']);
  const a = await createAppointment(
    prisma,
    { barberId: barber.id, serviceId: service.id, clientId: me.user.id },
    TEN,
  );
  return { ...me, a };
}

describe('GET /api/me/appointments/:id/ics', () => {
  it('a text/calendar attachment describing my appointment', async () => {
    const { http, a } = await myAppointment();
    const res = await http.get(`/api/me/appointments/${a.id}/ics`);

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/calendar; charset=utf-8');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="seorafa-2027-01-05-10h00.ics"',
    );
    expect(res.headers['cache-control']).toBe('no-store');

    const p = props(res.body);
    expect(p.get('UID')).toBe(`${a.id}@localhost`);
    expect(p.get('DTSTAMP')).toBe('20270104T120000Z');
    expect(p.get('DTSTART')).toBe('20270105T130000Z');
    expect(p.get('DTEND')).toBe('20270105T133000Z');
    expect(p.get('SUMMARY')).toBe('Corte com Pardal · SeoRafa');
    expect(p.get('STATUS')).toBe('CONFIRMED');
    expect(p.get('URL')).toBe('http://localhost:5173/minha-conta');
    // No site_content rows: the legacy site's address (the seed fallback).
    expect(p.get('LOCATION')).toBe(SEED_SITE_CONTENT.contact.address.replace(/,/g, '\\,'));
  });

  it('uses the address the owner edited', async () => {
    const { http, a } = await myAppointment();
    await prisma.siteContent.create({
      data: {
        key: 'contact',
        value: { ...SEED_SITE_CONTENT.contact, address: 'Rua Nova 10 - Americana' },
      },
    });
    const p = props((await http.get(`/api/me/appointments/${a.id}/ics`)).body);
    expect(p.get('LOCATION')).toBe('Rua Nova 10 - Americana');
  });

  it('a cancelled appointment comes as STATUS:CANCELLED', async () => {
    const { http, a } = await myAppointment();
    await prisma.appointment.update({
      where: { id: a.id },
      data: { status: 'cancelled_by_shop' },
    });
    expect(props((await http.get(`/api/me/appointments/${a.id}/ics`)).body).get('STATUS')).toBe(
      'CANCELLED',
    );
  });

  it("404 for someone else's appointment and for unknown ids; 401 for visitors", async () => {
    const { a } = await myAppointment();
    const other = await loginAs(app, prisma, ['client']);
    for (const id of [a.id, '00000000-0000-4000-8000-000000000000', 'nope']) {
      const res = await other.http.get(`/api/me/appointments/${id}/ics`);
      expect(res.statusCode, id).toBe(404);
      expect(apiError(res).code).toBe('NOT_FOUND');
    }
    const anon = await app.inject({ method: 'GET', url: `/api/me/appointments/${a.id}/ics` });
    expect(anon.statusCode).toBe(401);
  });
});
