import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  agendaAppointmentSchema,
  barberProfileSchema,
  type AdminRecurringBlock,
  type AdminTimeBlock,
  type AgendaAppointment,
  type TimeBlockResult,
} from '@seorafa/shared';
import { buildApp } from '../../app';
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
/** Tuesday 05/01/2027 11:00 in São Paulo: after the 10:00 appointments of the fixtures. */
const NOW = new Date('2027-01-05T14:00:00Z');
let clock = NOW;

beforeAll(async () => {
  app = await buildApp(testEnv(), { google: null, now: () => clock });
});
beforeEach(async () => {
  await resetDb(prisma);
  clock = NOW;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const code = (res: LightMyRequestResponse) => apiError(res).code;

/** A logged-in user with the barber role, linked to a barber record. */
async function asBarber(name: string) {
  const { user, http } = await loginAs(app, prisma, ['client', 'barber'], { name });
  const barber = await createBarber(prisma, { name, userId: user.id });
  return { user, barber, http };
}

/** Tuesday 05/01 10:00 in São Paulo (the fixture default). */
const TEN = new Date('2027-01-05T13:00:00Z');
const DAY = { from: '2027-01-05T00:00:00-03:00', to: '2027-01-06T00:00:00-03:00' };
const agendaUrl = (q = DAY) =>
  `/api/barber/appointments?from=${encodeURIComponent(q.from)}&to=${encodeURIComponent(q.to)}`;

describe('/api/barber guard', () => {
  it('401 for visitors', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/barber/profile' });
    expect(res.statusCode).toBe(401);
  });

  it('403 for clients, owners and superadmins (no one implies barber)', async () => {
    for (const roles of [['client'], ['owner'], ['superadmin']] as const) {
      const { http } = await loginAs(app, prisma, [...roles]);
      const res = await http.get('/api/barber/profile');
      expect(res.statusCode, roles[0]).toBe(403);
      expect(code(res)).toBe('FORBIDDEN');
    }
  });

  it('403 NOT_A_BARBER when the role has no linked barber record', async () => {
    const { http } = await loginAs(app, prisma, ['barber']);
    const res = await http.get('/api/barber/profile');
    expect(res.statusCode).toBe(403);
    expect(code(res)).toBe('NOT_A_BARBER');
  });
});

describe('/api/barber/profile', () => {
  it('returns my own barber record', async () => {
    const { barber, http } = await asBarber('Pardal');
    await createBarber(prisma, { name: 'Miguel' });
    const res = await http.get('/api/barber/profile');
    expect(res.statusCode).toBe(200);
    const p = barberProfileSchema.strict().parse(res.json());
    expect(p).toMatchObject({ id: barber.id, name: 'Pardal', photoUrl: null });
  });

  it('PATCH changes my photo, and only mine', async () => {
    const { barber, http } = await asBarber('Pardal');
    const other = await createBarber(prisma, { name: 'Miguel' });

    const res = await http.patch('/api/barber/profile', {
      photoUrl: 'https://cdn.example.com/pardal.webp',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json<{ photoUrl: string }>().photoUrl).toBe('https://cdn.example.com/pardal.webp');

    const rows = await prisma.barber.findMany({ select: { id: true, photoUrl: true } });
    expect(rows).toContainEqual({ id: barber.id, photoUrl: 'https://cdn.example.com/pardal.webp' });
    expect(rows).toContainEqual({ id: other.id, photoUrl: null });

    const removed = await http.patch('/api/barber/profile', { photoUrl: '' });
    expect(removed.json<{ photoUrl: string | null }>().photoUrl).toBeNull();
  });

  it('400 for anything but the photo (name, Instagram, active…) and for http:// photos', async () => {
    const { http } = await asBarber('Pardal');
    for (const body of [
      { name: 'Outro' },
      { instagram: 'pardal' },
      { active: false },
      { photoUrl: 'https://x.com/a.webp', name: 'Outro' },
      { photoUrl: 'http://x.com/a.webp' },
    ]) {
      const res = await http.patch('/api/barber/profile', body);
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await prisma.barber.findFirstOrThrow()).name).toBe('Pardal');
  });
});

describe('GET /api/barber/appointments', () => {
  it("only my appointments, with the client's name and phone", async () => {
    const service = await createService(prisma);
    const me = await asBarber('Pardal');
    const other = await createBarber(prisma, { name: 'Miguel' });
    const ana = await createUser(prisma, { name: 'Ana' });
    await prisma.user.update({ where: { id: ana.id }, data: { phone: '19999990000' } });

    const mine = await createAppointment(
      prisma,
      { barberId: me.barber.id, serviceId: service.id, clientId: ana.id },
      TEN,
    );
    await createAppointment(prisma, { barberId: other.id, serviceId: service.id }, TEN);

    const res = await me.http.get(agendaUrl());
    expect(res.statusCode).toBe(200);
    const { items } = res.json<{ items: AgendaAppointment[] }>();
    expect(items).toHaveLength(1);
    const a = agendaAppointmentSchema.strict().parse(items[0]);
    expect(a).toMatchObject({
      id: mine.id,
      barber: { id: me.barber.id, name: 'Pardal' },
      client: { id: ana.id, name: 'Ana', phone: '19999990000' },
      status: 'confirmed',
    });
    // Client data is name + phone only.
    expect(Object.keys(a.client).sort()).toEqual(['id', 'name', 'phone']);
  });

  it('includes cancelled appointments, soonest first, only inside [from, to)', async () => {
    const service = await createService(prisma);
    const me = await asBarber('Pardal');
    const ref = { barberId: me.barber.id, serviceId: service.id };
    const late = await createAppointment(prisma, ref, new Date('2027-01-05T20:00:00Z'));
    const early = await createAppointment(prisma, ref, TEN);
    await prisma.appointment.update({
      where: { id: early.id },
      data: { status: 'cancelled_by_client' },
    });
    await createAppointment(prisma, ref, new Date('2027-01-06T13:00:00Z')); // next day

    const { items } = (await me.http.get(agendaUrl())).json<{ items: AgendaAppointment[] }>();
    expect(items.map((i) => [i.id, i.status])).toEqual([
      [early.id, 'cancelled_by_client'],
      [late.id, 'confirmed'],
    ]);
  });

  it('400 when asking for another barber, a reversed range or more than 31 days', async () => {
    const me = await asBarber('Pardal');
    const other = await createBarber(prisma, { name: 'Miguel' });
    for (const url of [
      `${agendaUrl()}&barberId=${other.id}`,
      agendaUrl({ from: DAY.to, to: DAY.from }),
      agendaUrl({ from: '2027-01-01T00:00:00Z', to: '2027-02-02T00:00:00Z' }),
      '/api/barber/appointments',
    ]) {
      const res = await me.http.get(url);
      expect(res.statusCode, url).toBe(400);
      expect(code(res)).toBe('VALIDATION_ERROR');
    }
  });
});

describe('POST /api/barber/appointments/:id/status', () => {
  const mark = (http: Awaited<ReturnType<typeof asBarber>>['http'], id: string, status: string) =>
    http.post(`/api/barber/appointments/${id}/status`, { status });

  it('completed / no_show on my appointment, with an event', async () => {
    const service = await createService(prisma);
    const me = await asBarber('Pardal');
    const a = await createAppointment(
      prisma,
      { barberId: me.barber.id, serviceId: service.id },
      TEN,
    );

    const res = await mark(me.http, a.id, 'completed');
    expect(res.statusCode).toBe(200);
    expect(res.json<AgendaAppointment>().status).toBe('completed');

    // A wrong mark can be corrected.
    const fixed = await mark(me.http, a.id, 'no_show');
    expect(fixed.json<AgendaAppointment>().status).toBe('no_show');

    const events = await prisma.appointmentEvent.findMany({
      where: { appointmentId: a.id },
      orderBy: { createdAt: 'asc' },
      select: { fromStatus: true, toStatus: true, actorId: true },
    });
    expect(events).toEqual([
      { fromStatus: 'confirmed', toStatus: 'completed', actorId: me.user.id },
      { fromStatus: 'completed', toStatus: 'no_show', actorId: me.user.id },
    ]);
  });

  it("404 for another barber's appointment, which stays untouched", async () => {
    const service = await createService(prisma);
    const me = await asBarber('Pardal');
    const other = await createBarber(prisma, { name: 'Miguel' });
    const theirs = await createAppointment(
      prisma,
      { barberId: other.id, serviceId: service.id },
      TEN,
    );

    const res = await mark(me.http, theirs.id, 'no_show');
    expect(res.statusCode).toBe(404);
    expect(code(res)).toBe('NOT_FOUND');
    expect((await prisma.appointment.findUniqueOrThrow({ where: { id: theirs.id } })).status).toBe(
      'confirmed',
    );
    expect(await prisma.appointmentEvent.count()).toBe(0);
  });

  it('409 APPOINTMENT_NOT_STARTED before the start time', async () => {
    const service = await createService(prisma);
    clock = new Date(TEN.getTime() - 60_000); // 09:59
    const me = await asBarber('Pardal');
    const a = await createAppointment(
      prisma,
      { barberId: me.barber.id, serviceId: service.id },
      TEN,
    );

    const res = await mark(me.http, a.id, 'no_show');
    expect(res.statusCode).toBe(409);
    expect(code(res)).toBe('APPOINTMENT_NOT_STARTED');

    clock = TEN; // 10:00 sharp
    expect((await mark(me.http, a.id, 'no_show')).statusCode).toBe(200);
  });

  it('409 INVALID_STATUS_TRANSITION for cancelled appointments and the same status', async () => {
    const service = await createService(prisma);
    const me = await asBarber('Pardal');
    const ref = { barberId: me.barber.id, serviceId: service.id };
    const cancelled = await createAppointment(prisma, ref, TEN);
    await prisma.appointment.update({
      where: { id: cancelled.id },
      data: { status: 'cancelled_by_client' },
    });
    const done = await createAppointment(prisma, ref, new Date('2027-01-05T12:00:00Z'));
    await prisma.appointment.update({ where: { id: done.id }, data: { status: 'completed' } });

    for (const [id, status] of [
      [cancelled.id, 'completed'],
      [done.id, 'completed'],
    ] as const) {
      const res = await mark(me.http, id, status);
      expect(res.statusCode).toBe(409);
      expect(code(res)).toBe('INVALID_STATUS_TRANSITION');
    }
  });

  it('400 for statuses the barber cannot set', async () => {
    const service = await createService(prisma);
    const me = await asBarber('Pardal');
    const a = await createAppointment(
      prisma,
      { barberId: me.barber.id, serviceId: service.id },
      TEN,
    );
    for (const status of ['cancelled_by_shop', 'confirmed', 'pending', 'x']) {
      const res = await mark(me.http, a.id, status);
      expect(res.statusCode, status).toBe(400);
    }
  });
});

describe('/api/barber/blocks', () => {
  const block = { startsAt: '2027-01-08T12:00:00-03:00', endsAt: '2027-01-08T13:00:00-03:00' };
  const listUrl = '/api/barber/blocks?from=2027-01-04T00:00:00-03:00&to=2027-01-11T00:00:00-03:00';

  it('creates a block for me, whatever the request says', async () => {
    const me = await asBarber('Pardal');
    const res = await me.http.post('/api/barber/blocks', { ...block, reason: 'Dentista' });
    expect(res.statusCode).toBe(201);
    const b = res.json<TimeBlockResult>();
    expect(b).toMatchObject({
      barberId: me.barber.id,
      createdBy: me.user.id,
      reason: 'Dentista',
      overlappingAppointments: 0,
    });
  });

  it("400 when the body names a barber (mine, another one's or the whole shop)", async () => {
    const me = await asBarber('Pardal');
    const other = await createBarber(prisma, { name: 'Miguel' });
    for (const barberId of [other.id, me.barber.id, null]) {
      const res = await me.http.post('/api/barber/blocks', { ...block, barberId });
      expect(res.statusCode).toBe(400);
    }
    expect(await prisma.timeBlock.count()).toBe(0);
  });

  it("lists mine and the whole-shop ones, never another barber's", async () => {
    const me = await asBarber('Pardal');
    const other = await createBarber(prisma, { name: 'Miguel' });
    const at = (h: number) => ({
      startsAt: new Date(`2027-01-08T${h}:00:00-03:00`),
      endsAt: new Date(`2027-01-08T${h + 1}:00:00-03:00`),
    });
    const mine = await prisma.timeBlock.create({ data: { barberId: me.barber.id, ...at(10) } });
    const shop = await prisma.timeBlock.create({ data: { barberId: null, ...at(12) } });
    await prisma.timeBlock.create({ data: { barberId: other.id, ...at(14) } });

    const res = await me.http.get(listUrl);
    expect(res.statusCode).toBe(200);
    expect(res.json<{ items: AdminTimeBlock[] }>().items.map((b) => b.id)).toEqual([
      mine.id,
      shop.id,
    ]);
  });

  it("deletes mine; another barber's and the whole-shop ones are 404", async () => {
    const me = await asBarber('Pardal');
    const other = await createBarber(prisma, { name: 'Miguel' });
    const range = { startsAt: new Date(block.startsAt), endsAt: new Date(block.endsAt) };
    const mine = await prisma.timeBlock.create({ data: { barberId: me.barber.id, ...range } });
    const theirs = await prisma.timeBlock.create({ data: { barberId: other.id, ...range } });
    const shop = await prisma.timeBlock.create({ data: { barberId: null, ...range } });

    for (const id of [theirs.id, shop.id]) {
      const res = await me.http.delete(`/api/barber/blocks/${id}`);
      expect(res.statusCode).toBe(404);
    }
    expect((await me.http.delete(`/api/barber/blocks/${mine.id}`)).statusCode).toBe(204);
    expect(
      (await prisma.timeBlock.findMany({ select: { id: true } })).map((b) => b.id).sort(),
    ).toEqual([theirs.id, shop.id].sort());
  });
});

describe('/api/barber/recurring-blocks', () => {
  const lunch = { weekday: 2, startTime: '12:00', endTime: '13:00', validFrom: '2027-01-01' };

  it('creates a recurring block for me; 400 when the body names a barber', async () => {
    const me = await asBarber('Pardal');
    const res = await me.http.post('/api/barber/recurring-blocks', { ...lunch, reason: 'Almoço' });
    expect(res.statusCode).toBe(201);
    expect(res.json<AdminRecurringBlock>()).toMatchObject({
      barberId: me.barber.id,
      weekday: 2,
      startTime: '12:00',
      reason: 'Almoço',
    });

    const bad = await me.http.post('/api/barber/recurring-blocks', { ...lunch, barberId: null });
    expect(bad.statusCode).toBe(400);
    expect(await prisma.recurringBlock.count()).toBe(1);
  });

  it("lists mine and the shop's; deletes only mine", async () => {
    const me = await asBarber('Pardal');
    const other = await createBarber(prisma, { name: 'Miguel' });
    const data = {
      weekday: 2,
      startTime: new Date('1970-01-01T12:00:00Z'),
      endTime: new Date('1970-01-01T13:00:00Z'),
      validFrom: new Date('2027-01-01T00:00:00Z'),
    };
    const mine = await prisma.recurringBlock.create({ data: { ...data, barberId: me.barber.id } });
    const shop = await prisma.recurringBlock.create({
      data: { ...data, barberId: null, weekday: 3 },
    });
    const theirs = await prisma.recurringBlock.create({ data: { ...data, barberId: other.id } });

    const list = await me.http.get('/api/barber/recurring-blocks');
    expect(list.json<{ items: AdminRecurringBlock[] }>().items.map((b) => b.id)).toEqual([
      mine.id,
      shop.id,
    ]);

    for (const id of [theirs.id, shop.id]) {
      expect((await me.http.delete(`/api/barber/recurring-blocks/${id}`)).statusCode).toBe(404);
    }
    expect((await me.http.delete(`/api/barber/recurring-blocks/${mine.id}`)).statusCode).toBe(204);
    expect(await prisma.recurringBlock.count()).toBe(2);
  });
});
