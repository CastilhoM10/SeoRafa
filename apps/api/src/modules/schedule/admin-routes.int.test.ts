import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  adminRecurringBlockSchema,
  closedDayResultSchema,
  timeBlockResultSchema,
  type AdminClosedDay,
  type AdminRecurringBlock,
  type AdminTimeBlock,
} from '@seorafa/shared';
import { buildApp } from '../../app';
import {
  createAppointment,
  createBarber,
  createService,
  createTestPrisma,
  resetDb,
} from '../../test/db';
import { testEnv } from '../../test/env';
import { apiError, loginAs, type Browser } from '../../test/http';

const prisma = createTestPrisma();
let app: FastifyInstance;
let owner: Browser;
let ownerId: string;

beforeAll(async () => {
  app = await buildApp(testEnv(), { google: null });
});
beforeEach(async () => {
  await resetDb(prisma);
  const o = await loginAs(app, prisma, ['owner']);
  owner = o.http;
  ownerId = o.user.id;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const UNKNOWN = '00000000-0000-4000-8000-000000000000';

/** An appointment of `barberId` at `startsAt` (30 min). */
async function bookAt(barberId: string, startsAt: string, status?: 'cancelled_by_client') {
  const service = await createService(prisma);
  const a = await createAppointment(
    prisma,
    { barberId, serviceId: service.id },
    new Date(startsAt),
  );
  if (status) await prisma.appointment.update({ where: { id: a.id }, data: { status } });
}

describe('one-off blocks', () => {
  const block = (barberId: string | null, startsAt: string, endsAt: string, reason?: string) =>
    owner.post('/api/admin/blocks', { barberId, startsAt, endsAt, reason });

  it('201: offsets are normalised to UTC; the author is recorded', async () => {
    const b = await createBarber(prisma);
    const res = await block(
      b.id,
      '2027-01-05T12:00:00-03:00',
      '2027-01-05T14:00:00-03:00',
      'Médico',
    );
    expect(res.statusCode).toBe(201);
    expect(timeBlockResultSchema.parse(res.json())).toMatchObject({
      barberId: b.id,
      startsAt: '2027-01-05T15:00:00.000Z',
      endsAt: '2027-01-05T17:00:00.000Z',
      reason: 'Médico',
      createdBy: ownerId,
      overlappingAppointments: 0,
    });
  });

  it("counts the barber's active appointments inside it (not cancelled, not outside, not others)", async () => {
    const [b1, b2] = await Promise.all([createBarber(prisma), createBarber(prisma)]);
    await bookAt(b1.id, '2027-01-05T15:00:00Z'); // inside
    await bookAt(b1.id, '2027-01-05T16:45:00Z'); // starts inside, ends after
    await bookAt(b1.id, '2027-01-05T16:00:00Z', 'cancelled_by_client');
    await bookAt(b1.id, '2027-01-05T14:30:00Z'); // ends exactly at the start: outside
    await bookAt(b2.id, '2027-01-05T15:00:00Z'); // another barber

    const res = await block(b1.id, '2027-01-05T15:00:00Z', '2027-01-05T17:00:00Z');
    expect(res.json<{ overlappingAppointments: number }>().overlappingAppointments).toBe(2);

    // whole-shop block: every barber counts
    const shop = await block(null, '2027-01-05T15:00:00Z', '2027-01-05T17:00:00Z');
    expect(shop.json<{ overlappingAppointments: number }>().overlappingAppointments).toBe(3);
    // and the appointments are untouched
    expect(await prisma.appointment.count({ where: { status: 'confirmed' } })).toBe(4);
  });

  it('400 for a bad range or a missing barberId (null must be explicit)', async () => {
    const b = await createBarber(prisma);
    for (const body of [
      { barberId: b.id, startsAt: '2027-01-05T15:00:00Z', endsAt: '2027-01-05T15:00:00Z' },
      { barberId: b.id, startsAt: '2027-01-05T15:00:00Z', endsAt: '2028-02-05T15:00:00Z' },
      { barberId: b.id, startsAt: '2027-01-05 15:00', endsAt: '2027-01-05T16:00:00Z' },
      { barberId: b.id, startsAt: '2027-01-05T15:00:00', endsAt: '2027-01-05T16:00:00' },
      { startsAt: '2027-01-05T15:00:00Z', endsAt: '2027-01-05T16:00:00Z' },
    ]) {
      const res = await owner.post('/api/admin/blocks', body);
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
    }
  });

  it('404 BARBER_NOT_FOUND for an unknown barber', async () => {
    const res = await block(UNKNOWN, '2027-01-05T15:00:00Z', '2027-01-05T16:00:00Z');
    expect(apiError(res).code).toBe('BARBER_NOT_FOUND');
  });

  it("GET: blocks intersecting the period; a barber's filter includes the shop-wide ones", async () => {
    const [b1, b2] = await Promise.all([createBarber(prisma), createBarber(prisma)]);
    await block(b1.id, '2027-01-05T10:00:00Z', '2027-01-05T11:00:00Z', 'b1');
    await block(b2.id, '2027-01-05T10:30:00Z', '2027-01-05T11:00:00Z', 'b2');
    await block(null, '2027-01-04T22:00:00Z', '2027-01-05T02:00:00Z', 'shop'); // starts before
    await block(b1.id, '2027-01-07T10:00:00Z', '2027-01-07T11:00:00Z', 'later');

    const list = async (qs: string) =>
      (await owner.get(`/api/admin/blocks?${qs}`))
        .json<{ items: AdminTimeBlock[] }>()
        .items.map((x) => x.reason);
    const day = 'from=2027-01-05T00:00:00Z&to=2027-01-06T00:00:00Z';
    expect(await list(day)).toEqual(['shop', 'b1', 'b2']);
    expect(await list(`${day}&barberId=${b1.id}`)).toEqual(['shop', 'b1']);

    expect((await owner.get('/api/admin/blocks')).statusCode).toBe(400);
    expect(
      (await owner.get('/api/admin/blocks?from=2027-01-06T00:00:00Z&to=2027-01-05T00:00:00Z'))
        .statusCode,
    ).toBe(400);
  });

  it('PATCH checks the merged range; reason alone is fine', async () => {
    const b = await createBarber(prisma);
    const created = await block(b.id, '2027-01-05T15:00:00Z', '2027-01-05T17:00:00Z');
    const { id } = created.json<AdminTimeBlock>();

    const bad = await owner.patch(`/api/admin/blocks/${id}`, { endsAt: '2027-01-05T14:00:00Z' });
    expect(apiError(bad).details).toEqual([
      { path: ['endsAt'], message: 'O fim precisa ser depois do início' },
    ]);

    const ok = await owner.patch(`/api/admin/blocks/${id}`, { reason: 'Folga', barberId: null });
    expect(ok.json()).toMatchObject({
      reason: 'Folga',
      barberId: null,
      endsAt: '2027-01-05T17:00:00.000Z',
    });
  });

  it('DELETE 204, then 404', async () => {
    const b = await createBarber(prisma);
    const { id } = (
      await block(b.id, '2027-01-05T15:00:00Z', '2027-01-05T16:00:00Z')
    ).json<AdminTimeBlock>();
    expect((await owner.delete(`/api/admin/blocks/${id}`)).statusCode).toBe(204);
    expect((await owner.delete(`/api/admin/blocks/${id}`)).statusCode).toBe(404);
    expect((await owner.patch(`/api/admin/blocks/${UNKNOWN}`, { reason: 'x' })).statusCode).toBe(
      404,
    );
  });
});

describe('recurring blocks', () => {
  const lunch = (barberId: string | null, extra: Record<string, unknown> = {}) =>
    owner.post('/api/admin/recurring-blocks', {
      barberId,
      weekday: 2,
      startTime: '12:00',
      endTime: '13:00',
      validFrom: '2027-01-01',
      ...extra,
    });

  it('201 with no end date by default', async () => {
    const b = await createBarber(prisma);
    const res = await lunch(b.id, { reason: 'Almoço' });
    expect(res.statusCode).toBe(201);
    expect(adminRecurringBlockSchema.parse(res.json())).toMatchObject({
      weekday: 2,
      startTime: '12:00',
      endTime: '13:00',
      validFrom: '2027-01-01',
      validUntil: null,
      reason: 'Almoço',
    });
  });

  it('400 for reversed times, an end before the start, or an impossible date', async () => {
    const b = await createBarber(prisma);
    for (const extra of [
      { startTime: '13:00', endTime: '12:00' },
      { validUntil: '2026-12-31' },
      { validFrom: '2027-02-30' },
      { weekday: 7 },
    ]) {
      expect((await lunch(b.id, extra)).statusCode, JSON.stringify(extra)).toBe(400);
    }
  });

  it("GET by barber includes the shop's, sorted by day and time", async () => {
    const [b1, b2] = await Promise.all([createBarber(prisma), createBarber(prisma)]);
    await lunch(b1.id, { weekday: 5, reason: 'b1 sex' });
    await lunch(b2.id, { reason: 'b2' });
    await lunch(null, { weekday: 2, startTime: '08:00', endTime: '09:00', reason: 'shop' });
    await lunch(b1.id, { reason: 'b1 ter' });

    const { items } = (await owner.get(`/api/admin/recurring-blocks?barberId=${b1.id}`)).json<{
      items: AdminRecurringBlock[];
    }>();
    expect(items.map((i) => i.reason)).toEqual(['shop', 'b1 ter', 'b1 sex']);
  });

  it('PATCH validates against the stored values; can clear the end date', async () => {
    const b = await createBarber(prisma);
    const { id } = (await lunch(b.id, { validUntil: '2027-06-30' })).json<AdminRecurringBlock>();

    const bad = await owner.patch(`/api/admin/recurring-blocks/${id}`, { endTime: '11:00' });
    expect(apiError(bad).details?.[0]?.path).toEqual(['endTime']);

    const ok = await owner.patch(`/api/admin/recurring-blocks/${id}`, {
      validUntil: null,
      startTime: '12:30',
    });
    expect(ok.json()).toMatchObject({ validUntil: null, startTime: '12:30', endTime: '13:00' });
  });

  it('DELETE 204, then 404', async () => {
    const { id } = (await lunch(null)).json<AdminRecurringBlock>();
    expect((await owner.delete(`/api/admin/recurring-blocks/${id}`)).statusCode).toBe(204);
    expect((await owner.delete(`/api/admin/recurring-blocks/${id}`)).statusCode).toBe(404);
  });
});

describe('closed days', () => {
  it('201: counts the appointments of that day in São Paulo time, of every barber', async () => {
    const [b1, b2] = await Promise.all([createBarber(prisma), createBarber(prisma)]);
    await bookAt(b1.id, '2027-01-05T02:00:00Z'); // 04/01 23:00 in SP → not that day
    await bookAt(b1.id, '2027-01-05T13:00:00Z'); // 05/01 10:00
    await bookAt(b2.id, '2027-01-06T02:00:00Z'); // 05/01 23:00
    await bookAt(b2.id, '2027-01-06T01:00:00Z'); // 05/01 22:00 (in UTC it would be the 6th)
    await bookAt(b1.id, '2027-01-06T03:00:00Z'); // 06/01 00:00 → next day

    const res = await owner.post('/api/admin/closed-days', {
      date: '2027-01-05',
      reason: 'Feriado',
    });
    expect(res.statusCode).toBe(201);
    expect(closedDayResultSchema.parse(res.json())).toEqual({
      date: '2027-01-05',
      reason: 'Feriado',
      overlappingAppointments: 3,
    });
  });

  it('409 ALREADY_CLOSED for the same day twice', async () => {
    await owner.post('/api/admin/closed-days', { date: '2027-04-21' });
    const res = await owner.post('/api/admin/closed-days', { date: '2027-04-21' });
    expect(res.statusCode).toBe(409);
    expect(apiError(res).code).toBe('ALREADY_CLOSED');
  });

  it('GET filters by period, in date order', async () => {
    for (const date of ['2027-12-25', '2027-04-21', '2027-11-15', '2026-12-25']) {
      await owner.post('/api/admin/closed-days', { date });
    }
    const list = async (qs: string) =>
      (await owner.get(`/api/admin/closed-days?${qs}`))
        .json<{ items: AdminClosedDay[] }>()
        .items.map((d) => d.date);
    expect(await list('')).toEqual(['2026-12-25', '2027-04-21', '2027-11-15', '2027-12-25']);
    expect(await list('from=2027-01-01&to=2027-11-15')).toEqual(['2027-04-21', '2027-11-15']);
    expect((await owner.get('/api/admin/closed-days?from=2027-13-01')).statusCode).toBe(400);
  });

  it('PATCH the reason; DELETE; bad or unknown dates are 404', async () => {
    await owner.post('/api/admin/closed-days', { date: '2027-04-21', reason: 'x' });
    const res = await owner.patch('/api/admin/closed-days/2027-04-21', { reason: 'Tiradentes' });
    expect(res.json()).toEqual({ date: '2027-04-21', reason: 'Tiradentes' });

    expect((await owner.delete('/api/admin/closed-days/2027-04-21')).statusCode).toBe(204);
    expect((await owner.delete('/api/admin/closed-days/2027-04-21')).statusCode).toBe(404);
    expect((await owner.delete('/api/admin/closed-days/2027-02-30')).statusCode).toBe(404);
    expect((await owner.patch('/api/admin/closed-days/amanha', { reason: null })).statusCode).toBe(
      404,
    );
  });
});
