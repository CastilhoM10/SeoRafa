import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  agendaAppointmentSchema,
  type AgendaAppointment,
  type MyAppointmentPage,
} from '@seorafa/shared';
import { buildApp } from '../../app';
import { timeOfDay } from '../../lib/time';
import {
  createAppointment,
  createBarber,
  createService,
  createTestPrisma,
  createUser,
  resetDb,
} from '../../test/db';
import { testEnv } from '../../test/env';
import { apiError, loginAs } from '../../test/http';

const prisma = createTestPrisma();
let app: FastifyInstance;
/** Monday 04/01/2027 09:00 in São Paulo. */
const MONDAY = new Date('2027-01-04T12:00:00Z');
let clock = MONDAY;

beforeAll(async () => {
  app = await buildApp(testEnv(), { google: null, now: () => clock });
});
beforeEach(async () => {
  await resetDb(prisma);
  clock = MONDAY;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const code = (res: LightMyRequestResponse) => apiError(res).code;
const owner = async () => loginAs(app, prisma, ['owner'], { name: 'Rafa' });

/** Tuesday 05/01 10:00 in São Paulo. */
const TEN = new Date('2027-01-05T13:00:00Z');
const TUESDAY = { from: '2027-01-05T00:00:00-03:00', to: '2027-01-06T00:00:00-03:00' };
const agendaUrl = (q: Record<string, string> = TUESDAY) =>
  `/api/admin/appointments?${new URLSearchParams(q).toString()}`;

async function twoBarbers() {
  const service = await createService(prisma);
  const pardal = await createBarber(prisma, { name: 'Pardal' });
  const miguel = await createBarber(prisma, { name: 'Miguel' });
  return { service, pardal, miguel };
}

describe('GET /api/admin/appointments', () => {
  it("every barber's appointments, soonest first, with the client's data", async () => {
    const { service, pardal, miguel } = await twoBarbers();
    const ana = await createUser(prisma, { name: 'Ana' });
    await prisma.user.update({ where: { id: ana.id }, data: { phone: '19999990000' } });
    const late = await createAppointment(
      prisma,
      { barberId: pardal.id, serviceId: service.id, clientId: ana.id },
      new Date('2027-01-05T18:00:00Z'),
    );
    const early = await createAppointment(
      prisma,
      { barberId: miguel.id, serviceId: service.id },
      TEN,
    );
    await createAppointment(
      prisma,
      { barberId: miguel.id, serviceId: service.id },
      new Date('2027-01-06T13:00:00Z'), // Wednesday: outside the range
    );

    const res = await (await owner()).http.get(agendaUrl());
    expect(res.statusCode).toBe(200);
    const items = res
      .json<{ items: unknown[] }>()
      .items.map((i) => agendaAppointmentSchema.strict().parse(i));
    expect(items.map((i) => i.id)).toEqual([early.id, late.id]);
    expect(items[1]).toMatchObject({
      barber: { id: pardal.id, name: 'Pardal' },
      client: { id: ana.id, name: 'Ana', phone: '19999990000' },
    });
  });

  it('filters by barber and by status', async () => {
    const { service, pardal, miguel } = await twoBarbers();
    const a = await createAppointment(prisma, { barberId: pardal.id, serviceId: service.id }, TEN);
    const b = await createAppointment(prisma, { barberId: miguel.id, serviceId: service.id }, TEN);
    await prisma.appointment.update({ where: { id: b.id }, data: { status: 'no_show' } });
    const { http } = await owner();

    const byBarber = await http.get(agendaUrl({ ...TUESDAY, barberId: pardal.id }));
    expect(byBarber.json<{ items: AgendaAppointment[] }>().items.map((i) => i.id)).toEqual([a.id]);

    const byStatus = await http.get(agendaUrl({ ...TUESDAY, status: 'no_show' }));
    expect(byStatus.json<{ items: AgendaAppointment[] }>().items.map((i) => i.id)).toEqual([b.id]);
  });

  it('400 for a reversed range, more than 31 days, an unknown status or filter', async () => {
    const { http } = await owner();
    const bad: Record<string, string>[] = [
      { from: TUESDAY.to, to: TUESDAY.from },
      { from: '2027-01-01T00:00:00Z', to: '2027-02-02T00:00:00Z' },
      { ...TUESDAY, status: 'lost' },
      { ...TUESDAY, clientId: '00000000-0000-4000-8000-000000000000' },
      { from: TUESDAY.from },
    ];
    for (const q of bad) {
      const res = await http.get(agendaUrl(q));
      expect(res.statusCode, JSON.stringify(q)).toBe(400);
      expect(code(res)).toBe('VALIDATION_ERROR');
    }
  });

  it('superadmins see it too', async () => {
    const { http } = await loginAs(app, prisma, ['superadmin']);
    expect((await http.get(agendaUrl())).statusCode).toBe(200);
  });
});

describe('POST /api/admin/appointments/:id/status', () => {
  it("marks any barber's appointment, with an event by the owner", async () => {
    const { service, miguel } = await twoBarbers();
    clock = new Date(TEN.getTime() + 60 * 60_000); // 11:00, after the start
    const { user, http } = await owner();
    const a = await createAppointment(prisma, { barberId: miguel.id, serviceId: service.id }, TEN);

    const res = await http.post(`/api/admin/appointments/${a.id}/status`, { status: 'no_show' });
    expect(res.statusCode).toBe(200);
    expect(res.json<AgendaAppointment>().status).toBe('no_show');
    expect(
      await prisma.appointmentEvent.findMany({
        select: { fromStatus: true, toStatus: true, actorId: true },
      }),
    ).toEqual([{ fromStatus: 'confirmed', toStatus: 'no_show', actorId: user.id }]);
  });

  it('same rules as the barber: not before the start, 404 for unknown ids', async () => {
    const { service, pardal } = await twoBarbers();
    const { http } = await owner();
    const a = await createAppointment(prisma, { barberId: pardal.id, serviceId: service.id }, TEN);

    const early = await http.post(`/api/admin/appointments/${a.id}/status`, {
      status: 'completed',
    });
    expect(early.statusCode).toBe(409);
    expect(code(early)).toBe('APPOINTMENT_NOT_STARTED');

    const missing = await http.post(
      '/api/admin/appointments/00000000-0000-4000-8000-000000000000/status',
      { status: 'completed' },
    );
    expect(missing.statusCode).toBe(404);
  });
});

describe('POST /api/admin/appointments/:id/cancel', () => {
  /** Barber working Tue 09–19 doing a 30-min service, so the slot can be booked again. */
  async function bookable() {
    const { service, pardal } = await twoBarbers();
    await prisma.barberService.create({ data: { barberId: pardal.id, serviceId: service.id } });
    await prisma.workingHour.create({
      data: {
        barberId: pardal.id,
        weekday: 2,
        startTime: timeOfDay('09:00'),
        endTime: timeOfDay('19:00'),
      },
    });
    return { service, pardal };
  }

  it('cancelled_by_shop with an event, even less than 24h before; the client sees it', async () => {
    const { service, pardal } = await bookable();
    clock = new Date(TEN.getTime() - 2 * 60 * 60_000); // 08:00 on the day
    const ana = await loginAs(app, prisma, ['client'], { name: 'Ana' });
    const { user, http } = await owner();
    const a = await createAppointment(
      prisma,
      { barberId: pardal.id, serviceId: service.id, clientId: ana.user.id },
      TEN,
    );

    const res = await http.post(`/api/admin/appointments/${a.id}/cancel`);
    expect(res.statusCode).toBe(200);
    expect(res.json<AgendaAppointment>()).toMatchObject({
      status: 'cancelled_by_shop',
      cancelledAt: clock.toISOString(),
    });
    const row = await prisma.appointment.findUniqueOrThrow({ where: { id: a.id } });
    expect(row.cancelledBy).toBe(user.id);
    expect(
      await prisma.appointmentEvent.findMany({
        select: { fromStatus: true, toStatus: true, actorId: true },
      }),
    ).toEqual([{ fromStatus: 'confirmed', toStatus: 'cancelled_by_shop', actorId: user.id }]);

    const mine = await ana.http.get('/api/me/appointments');
    expect(mine.json<MyAppointmentPage>().items[0]).toMatchObject({
      id: a.id,
      status: 'cancelled_by_shop',
      canCancel: false,
    });
  });

  it('frees the slot at once', async () => {
    const { service, pardal } = await bookable();
    const { http } = await owner();
    const a = await createAppointment(prisma, { barberId: pardal.id, serviceId: service.id }, TEN);
    const other = await loginAs(app, prisma, ['client']);
    const body = { barberId: pardal.id, serviceId: service.id, startsAt: TEN.toISOString() };

    expect(code(await other.http.post('/api/me/appointments', body))).toBe('SLOT_TAKEN');
    expect((await http.post(`/api/admin/appointments/${a.id}/cancel`)).statusCode).toBe(200);
    expect((await other.http.post('/api/me/appointments', body)).statusCode).toBe(201);
  });

  it('409 NOT_CANCELLABLE for cancelled, completed and no-show appointments', async () => {
    const { service, pardal } = await twoBarbers();
    const { http } = await owner();
    const finals = ['cancelled_by_client', 'cancelled_by_shop', 'completed', 'no_show'] as const;
    for (const [i, status] of finals.entries()) {
      // One hour apart: completed/no-show rows still hold their slot.
      const startsAt = new Date(TEN.getTime() + i * 60 * 60_000);
      const a = await createAppointment(
        prisma,
        { barberId: pardal.id, serviceId: service.id },
        startsAt,
      );
      await prisma.appointment.update({ where: { id: a.id }, data: { status } });
      const res = await http.post(`/api/admin/appointments/${a.id}/cancel`);
      expect(res.statusCode, status).toBe(409);
      expect(code(res)).toBe('NOT_CANCELLABLE');
    }
    expect(await prisma.appointmentEvent.count()).toBe(0);
  });

  it('404 for unknown or malformed ids', async () => {
    const { http } = await owner();
    for (const id of ['00000000-0000-4000-8000-000000000000', 'nope']) {
      expect((await http.post(`/api/admin/appointments/${id}/cancel`)).statusCode).toBe(404);
    }
  });
});
