import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  myAppointmentPageSchema,
  myAppointmentSchema,
  type AvailabilityResponse,
  type MyAppointment,
} from '@seorafa/shared';
import { buildApp } from '../../app';
import { timeOfDay } from '../../lib/time';
import {
  createAppointment,
  createBarber,
  createService,
  createTestPrisma,
  resetDb,
} from '../../test/db';
import { testEnv } from '../../test/env';
import { apiError, browser, loginAs, type Browser } from '../../test/http';

const prisma = createTestPrisma();
let app: FastifyInstance;
/** Monday 04/01/2027 09:00 in São Paulo. */
let clock = new Date('2027-01-04T12:00:00Z');
const H = 3_600_000;

beforeAll(async () => {
  app = await buildApp(testEnv(), { google: null, now: () => clock });
});
beforeEach(async () => {
  await resetDb(prisma);
  clock = new Date('2027-01-04T12:00:00Z');
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

/** Tuesday 05/01 10:00 in São Paulo. */
const TEN = '2027-01-05T13:00:00.000Z';

/** Barber working Tue 09–19 doing a 30-min, R$ 45 "Corte". */
async function shop() {
  const barber = await createBarber(prisma, { name: 'Pardal' });
  const service = await createService(prisma, { name: 'Corte', priceCents: 4500, durationMin: 30 });
  await prisma.barberService.create({ data: { barberId: barber.id, serviceId: service.id } });
  await prisma.workingHour.create({
    data: {
      barberId: barber.id,
      weekday: 2,
      startTime: timeOfDay('09:00'),
      endTime: timeOfDay('19:00'),
    },
  });
  return { barber, service };
}

const book = (http: Browser, body: Record<string, unknown>) =>
  http.post('/api/me/appointments', body);
const client = async () => (await loginAs(app, prisma, ['client'])).http;
const code = (res: LightMyRequestResponse) => apiError(res).code;

describe('POST /api/me/appointments', () => {
  it('201: confirmed, with a snapshot of the service and an event', async () => {
    const { barber, service } = await shop();
    const { user, http } = await loginAs(app, prisma, ['client'], { name: 'Ana' });

    const res = await book(http, {
      barberId: barber.id,
      serviceId: service.id,
      startsAt: TEN,
      note: ' Degradê ',
    });
    expect(res.statusCode).toBe(201);
    const a = myAppointmentSchema.parse(res.json());
    expect(a).toMatchObject({
      barber: { id: barber.id, name: 'Pardal' },
      service: { id: service.id, name: 'Corte' },
      priceCents: 4500,
      durationMin: 30,
      startsAt: TEN,
      endsAt: '2027-01-05T13:30:00.000Z',
      status: 'confirmed',
      note: 'Degradê',
      canCancel: true,
    });

    const events = await prisma.appointmentEvent.findMany({ where: { appointmentId: a.id } });
    expect(events).toMatchObject([{ fromStatus: null, toStatus: 'confirmed', actorId: user.id }]);
  });

  it('the snapshot does not follow later price changes', async () => {
    const { barber, service } = await shop();
    const http = await client();
    await book(http, { barberId: barber.id, serviceId: service.id, startsAt: TEN });
    await prisma.service.update({
      where: { id: service.id },
      data: { priceCents: 9900, name: 'Corte novo' },
    });

    const [a] = myAppointmentPageSchema.parse(
      (await http.get('/api/me/appointments')).json(),
    ).items;
    expect(a).toMatchObject({ priceCents: 4500, service: { name: 'Corte' } });
  });

  it('starts as pending when auto-confirm is off', async () => {
    const { barber, service } = await shop();
    await prisma.setting.create({ data: { key: 'booking.auto_confirm', value: false } });
    const res = await book(await client(), {
      barberId: barber.id,
      serviceId: service.id,
      startsAt: TEN,
    });
    expect(res.json<MyAppointment>().status).toBe('pending');
  });

  it('409 SLOT_TAKEN for anything that is not a free slot (the server recalculates)', async () => {
    const { barber, service } = await shop();
    const ok = { barberId: barber.id, serviceId: service.id };
    await book(await client(), { ...ok, startsAt: TEN });
    const http = await client();

    for (const startsAt of [
      TEN, // taken
      '2027-01-05T13:05:00.000Z', // off the grid
      '2027-01-05T22:00:00.000Z', // 19:00, after closing
      '2027-01-05T21:45:00.000Z', // 18:45: would end after closing
      '2027-01-04T12:30:00.000Z', // today, inside the minimum advance
      '2027-01-04T15:00:00.000Z', // Monday: not a working day
    ]) {
      const res = await book(http, { ...ok, startsAt });
      expect(res.statusCode, startsAt).toBe(409);
      expect(code(res)).toBe('SLOT_TAKEN');
    }

    await prisma.closedDay.create({ data: { date: new Date('2027-01-05T00:00:00Z') } });
    expect(code(await book(http, { ...ok, startsAt: '2027-01-05T15:00:00.000Z' }))).toBe(
      'SLOT_TAKEN',
    );
  });

  it('a service the barber does not do is refused; inactive ones are 404', async () => {
    const { barber } = await shop();
    const other = await createService(prisma, { name: 'Barba' });
    const off = await createService(prisma, { name: 'Off', active: false });
    const http = await client();
    expect(
      code(await book(http, { barberId: barber.id, serviceId: other.id, startsAt: TEN })),
    ).toBe('SLOT_TAKEN');
    expect(code(await book(http, { barberId: barber.id, serviceId: off.id, startsAt: TEN }))).toBe(
      'SERVICE_NOT_FOUND',
    );
  });

  it('400 when the client tries to send price, status or other fields', async () => {
    const { barber, service } = await shop();
    const http = await client();
    for (const extra of [{ priceCents: 1 }, { status: 'completed' }, { clientId: barber.id }]) {
      const res = await book(http, {
        barberId: barber.id,
        serviceId: service.id,
        startsAt: TEN,
        ...extra,
      });
      expect(res.statusCode, JSON.stringify(extra)).toBe(400);
    }
  });

  it('409 BOOKING_LIMIT at max_active_per_client; cancelled and past ones do not count', async () => {
    const { barber, service } = await shop();
    const { user, http } = await loginAs(app, prisma, ['client']);
    const ok = { barberId: barber.id, serviceId: service.id };

    // a past appointment and a cancelled future one: neither counts
    await createAppointment(prisma, { ...ok, clientId: user.id }, new Date('2026-12-29T13:00:00Z'));
    const c = await createAppointment(
      prisma,
      { ...ok, clientId: user.id },
      new Date('2027-01-05T19:00:00Z'),
    );
    await prisma.appointment.update({
      where: { id: c.id },
      data: { status: 'cancelled_by_client' },
    });

    expect((await book(http, { ...ok, startsAt: TEN })).statusCode).toBe(201);
    expect((await book(http, { ...ok, startsAt: '2027-01-05T14:00:00.000Z' })).statusCode).toBe(
      201,
    );
    const third = await book(http, { ...ok, startsAt: '2027-01-05T15:00:00.000Z' });
    expect(third.statusCode).toBe(409);
    expect(code(third)).toBe('BOOKING_LIMIT');
  });

  it('401 without login', async () => {
    const { barber, service } = await shop();
    const res = await book(browser(app), {
      barberId: barber.id,
      serviceId: service.id,
      startsAt: TEN,
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('concurrency (seção 20)', () => {
  it('5 clients, same slot, at the same time → exactly one 201, the rest 409 SLOT_TAKEN', async () => {
    const { barber, service } = await shop();
    const clients = await Promise.all([1, 2, 3, 4, 5].map(() => client()));

    const results = await Promise.all(
      clients.map((http) =>
        book(http, { barberId: barber.id, serviceId: service.id, startsAt: TEN }),
      ),
    );
    const statuses = results.map((r) => r.statusCode).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    for (const r of results.filter((x) => x.statusCode === 409)) expect(code(r)).toBe('SLOT_TAKEN');
    expect(await prisma.appointment.count()).toBe(1);
  });

  it('one client, limit 1, two slots at the same time → one 201, one BOOKING_LIMIT', async () => {
    const { barber, service } = await shop();
    await prisma.setting.create({ data: { key: 'booking.max_active_per_client', value: 1 } });
    const http = await client();
    const ok = { barberId: barber.id, serviceId: service.id };

    const results = await Promise.all([
      book(http, { ...ok, startsAt: TEN }),
      book(http, { ...ok, startsAt: '2027-01-05T15:00:00.000Z' }),
      book(http, { ...ok, startsAt: '2027-01-05T17:00:00.000Z' }),
    ]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409, 409]);
    for (const r of results.filter((x) => x.statusCode === 409))
      expect(code(r)).toBe('BOOKING_LIMIT');
    expect(await prisma.appointment.count()).toBe(1);
  });
});

describe('POST /api/me/appointments/:id/cancel', () => {
  async function booked() {
    const s = await shop();
    const { user, http } = await loginAs(app, prisma, ['client']);
    const a = (
      await book(http, { barberId: s.barber.id, serviceId: s.service.id, startsAt: TEN })
    ).json<MyAppointment>();
    return { ...s, user, http, a };
  }

  it('≥ 24h before: cancelled, event recorded, slot free again', async () => {
    const { barber, service, user, http, a } = await booked();
    const res = await http.post(`/api/me/appointments/${a.id}/cancel`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: 'cancelled_by_client',
      cancelledAt: clock.toISOString(),
      canCancel: false,
    });
    const events = await prisma.appointmentEvent.findMany({
      where: { appointmentId: a.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(events.at(-1)).toMatchObject({
      fromStatus: 'confirmed',
      toStatus: 'cancelled_by_client',
      actorId: user.id,
    });

    const slots = (
      await browser(app).get(
        `/api/public/availability?barberId=${barber.id}&serviceId=${service.id}&date=2027-01-05`,
      )
    ).json<AvailabilityResponse>().slots;
    expect(slots.map((s) => s.startsAt)).toContain(TEN);
  });

  it('exactly 24h before is still allowed; 23h59 is not (409 CANCEL_TOO_LATE)', async () => {
    const { user, a } = await booked();
    /** A session opened at the current (moved) clock: the 15-min access token stays valid. */
    const fresh = async () =>
      browser(app, { sr_at: (await app.sessions.create(user.id)).accessToken });
    clock = new Date(new Date(TEN).getTime() - 24 * H - 60_000); // 24h01 before
    expect(
      (await (await fresh()).get('/api/me/appointments')).json<{ items: MyAppointment[] }>()
        .items[0]?.canCancel,
    ).toBe(true);

    clock = new Date(new Date(TEN).getTime() - 24 * H + 60_000); // 23h59 before
    const res = await (await fresh()).post(`/api/me/appointments/${a.id}/cancel`);
    expect(res.statusCode).toBe(409);
    expect(code(res)).toBe('CANCEL_TOO_LATE');

    clock = new Date(new Date(TEN).getTime() - 24 * H); // exactly 24h
    expect((await (await fresh()).post(`/api/me/appointments/${a.id}/cancel`)).statusCode).toBe(
      200,
    );
  });

  it("someone else's appointment is 404, like one that does not exist", async () => {
    const { a } = await booked();
    const other = await client();
    expect((await other.post(`/api/me/appointments/${a.id}/cancel`)).statusCode).toBe(404);
    expect(
      (await other.post('/api/me/appointments/00000000-0000-4000-8000-000000000000/cancel'))
        .statusCode,
    ).toBe(404);
    expect(await prisma.appointment.count({ where: { status: 'confirmed' } })).toBe(1);
  });

  it('twice → 409 NOT_CANCELLABLE', async () => {
    const { http, a } = await booked();
    await http.post(`/api/me/appointments/${a.id}/cancel`);
    expect(code(await http.post(`/api/me/appointments/${a.id}/cancel`))).toBe('NOT_CANCELLABLE');
  });
});

describe('GET /api/me/appointments', () => {
  it('upcoming (soonest first) and past (latest first), only mine', async () => {
    const { barber, service } = await shop();
    const { user, http } = await loginAs(app, prisma, ['client']);
    const refs = { barberId: barber.id, serviceId: service.id, clientId: user.id };
    await createAppointment(prisma, refs, new Date('2027-01-12T13:00:00Z'));
    await createAppointment(prisma, refs, new Date('2027-01-05T13:00:00Z'));
    await createAppointment(prisma, refs, new Date('2026-12-01T13:00:00Z'));
    await createAppointment(prisma, refs, new Date('2026-12-20T13:00:00Z'));
    await createAppointment(
      prisma,
      { barberId: barber.id, serviceId: service.id },
      new Date('2027-01-06T13:00:00Z'),
    ); // someone else

    const up = myAppointmentPageSchema.parse((await http.get('/api/me/appointments')).json());
    expect(up.items.map((a) => a.startsAt)).toEqual([
      '2027-01-05T13:00:00.000Z',
      '2027-01-12T13:00:00.000Z',
    ]);
    expect(up.total).toBe(2);

    const past = myAppointmentPageSchema.parse(
      (await http.get('/api/me/appointments?scope=past')).json(),
    );
    expect(past.items.map((a) => a.startsAt)).toEqual([
      '2026-12-20T13:00:00.000Z',
      '2026-12-01T13:00:00.000Z',
    ]);
    expect(past.items.every((a) => !a.canCancel)).toBe(true);
  });
});
