import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  availabilityResponseSchema,
  publicBarberSchema,
  publicContentSchema,
  publicScheduleResponseSchema,
  publicServiceSchema,
  SITE_SECTIONS,
  type AvailabilityResponse,
  type PublicBarber,
  type PublicScheduleResponse,
  type PublicService,
} from '@seorafa/shared';
import { SEED_SITE_CONTENT } from '../../../prisma/seed-data';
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
import { apiError, browser } from '../../test/http';

const prisma = createTestPrisma();
let app: FastifyInstance;
const anon = () => browser(app);
/** Monday 04/01/2027 09:00 in São Paulo. */
let clock = new Date('2027-01-04T12:00:00Z');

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

/** A barber working Tue 09–19 who does a 30-min service. */
async function shop() {
  const barber = await createBarber(prisma, { name: 'Pardal' });
  const service = await createService(prisma, { name: 'Corte', durationMin: 30 });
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

describe('GET /api/public/content', () => {
  it('nothing stored → the legacy site texts, every section', async () => {
    const res = await anon().get('/api/public/content');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60');
    const body = publicContentSchema.parse(res.json());
    expect(body.hero).toEqual(SEED_SITE_CONTENT.hero);
    expect(body.sections).toEqual([...SITE_SECTIONS]);
  });

  it('stored texts win; disabled sections are left out, order kept; bad rows fall back', async () => {
    await prisma.siteContent.createMany({
      data: [
        { key: 'hero', value: { title: 'Novo título', subtitle: 'Sub', ctaLabel: 'Agendar' } },
        {
          key: 'sections',
          value: [
            { id: 'contact', enabled: true },
            { id: 'hero', enabled: true },
            { id: 'about', enabled: false },
            { id: 'services', enabled: true },
            { id: 'team', enabled: true },
            { id: 'gallery', enabled: false },
            { id: 'reviews', enabled: true },
          ],
        },
        { key: 'about', value: { title: '' } }, // invalid
      ],
    });
    const body = publicContentSchema.parse((await anon().get('/api/public/content')).json());
    expect(body.hero.title).toBe('Novo título');
    expect(body.sections).toEqual(['contact', 'hero', 'services', 'team', 'reviews']);
    expect(body.about).toEqual(SEED_SITE_CONTENT.about);
  });
});

describe('GET /api/public/services and /barbers', () => {
  it('services: only active ones, only public fields', async () => {
    await createService(prisma, { name: 'Corte' });
    await createService(prisma, { name: 'Antigo', active: false });
    const { items } = (await anon().get('/api/public/services')).json<{ items: PublicService[] }>();
    expect(items.map((s) => s.name)).toEqual(['Corte']);
    expect(Object.keys(items[0]!).sort()).toEqual(Object.keys(publicServiceSchema.shape).sort());
  });

  it('barbers: only active, active services only, never the linked account', async () => {
    const user = await createUser(prisma, { email: 'pardal.secreto@gmail.com', roles: ['barber'] });
    const b = await createBarber(prisma, { name: 'Pardal', userId: user.id });
    await createBarber(prisma, { name: 'Saiu', active: false });
    const on = await createService(prisma, { name: 'Corte' });
    const off = await createService(prisma, { name: 'Off', active: false });
    await prisma.barberService.createMany({
      data: [
        { barberId: b.id, serviceId: on.id },
        { barberId: b.id, serviceId: off.id },
      ],
    });

    const res = await anon().get('/api/public/barbers');
    const { items } = res.json<{ items: PublicBarber[] }>();
    expect(items.map((x) => x.name)).toEqual(['Pardal']);
    expect(items[0]!.serviceIds).toEqual([on.id]);
    expect(Object.keys(items[0]!).sort()).toEqual(Object.keys(publicBarberSchema.shape).sort());
    expect(res.body).not.toContain('pardal.secreto');
    expect(res.body).not.toContain(user.id);
  });
});

describe('GET /api/public/availability', () => {
  const get = (q: Record<string, string>) =>
    anon().get(`/api/public/availability?${new URLSearchParams(q).toString()}`);
  const startsSP = (res: { json: <T>() => T }) =>
    res.json<AvailabilityResponse>().slots.map((s) =>
      new Date(s.startsAt).toLocaleTimeString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        hour: '2-digit',
        minute: '2-digit',
      }),
    );

  it('the free slots of the day, as UTC instants, never cached', async () => {
    const { barber, service } = await shop();
    const res = await get({ barberId: barber.id, serviceId: service.id, date: '2027-01-05' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = availabilityResponseSchema.strict().parse(res.json());
    expect(body.slots[0]).toEqual({
      startsAt: '2027-01-05T12:00:00.000Z',
      endsAt: '2027-01-05T12:30:00.000Z',
    });
    expect(body.slots).toHaveLength(39);
  });

  it('appointments, blocks (barber and shop), lunch and settings from the database are applied', async () => {
    const { barber, service } = await shop();
    await createAppointment(
      prisma,
      { barberId: barber.id, serviceId: service.id },
      new Date('2027-01-05T13:00:00Z'),
    ); // 10:00
    await prisma.timeBlock.create({
      data: {
        barberId: null,
        startsAt: new Date('2027-01-05T17:00:00Z'),
        endsAt: new Date('2027-01-05T18:00:00Z'),
      }, // 14–15 shop
    });
    await prisma.recurringBlock.create({
      data: {
        barberId: barber.id,
        weekday: 2,
        startTime: timeOfDay('12:00'),
        endTime: timeOfDay('13:00'),
        validFrom: new Date('2027-01-01T00:00:00Z'),
      },
    });
    await prisma.setting.create({ data: { key: 'booking.slot_step_minutes', value: 30 } });

    const s = startsSP(
      await get({ barberId: barber.id, serviceId: service.id, date: '2027-01-05' }),
    );
    expect(s.slice(0, 3)).toEqual(['09:00', '09:30', '10:30']);
    for (const t of ['10:00', '12:00', '12:30', '14:00', '14:30']) expect(s).not.toContain(t);
    expect(s).toContain('13:00');
    expect(s).toContain('15:00');
  });

  it('a closed day, or a service the barber does not do → no slots', async () => {
    const { barber, service } = await shop();
    const other = await createService(prisma, { name: 'Barba' });
    expect(
      startsSP(await get({ barberId: barber.id, serviceId: other.id, date: '2027-01-05' })),
    ).toEqual([]);

    await prisma.closedDay.create({ data: { date: new Date('2027-01-05T00:00:00Z') } });
    expect(
      startsSP(await get({ barberId: barber.id, serviceId: service.id, date: '2027-01-05' })),
    ).toEqual([]);
  });

  it('404 for unknown or inactive barbers and services; 400 for bad input', async () => {
    const { barber, service } = await shop();
    const off = await createService(prisma, { active: false });
    const gone = await createBarber(prisma, { active: false });
    const ok = { barberId: barber.id, serviceId: service.id, date: '2027-01-05' };

    expect(apiError(await get({ ...ok, serviceId: off.id })).code).toBe('SERVICE_NOT_FOUND');
    expect(apiError(await get({ ...ok, barberId: gone.id })).code).toBe('BARBER_NOT_FOUND');
    expect((await get({ ...ok, date: '2027-02-30' })).statusCode).toBe(400);
    expect((await get({ barberId: barber.id, date: '2027-01-05' })).statusCode).toBe(400);
  });
});

describe('GET /api/public/schedule', () => {
  const get = (qs: string) => anon().get(`/api/public/schedule?${qs}`);
  const busyOf = (res: { json: <T>() => T }, barberId: string) =>
    res
      .json<PublicScheduleResponse>()
      .busy.filter((b) => b.barberId === barberId)
      .map((b) => [b.startsAt, b.endsAt]);

  it('only free/busy: merged intervals, nothing about who, what or why', async () => {
    const { barber, service } = await shop();
    const client = await createUser(prisma, {
      name: 'Cliente Secreto',
      email: 'cliente.secreto@gmail.com',
    });
    await createAppointment(
      prisma,
      { barberId: barber.id, serviceId: service.id, clientId: client.id },
      new Date('2027-01-05T13:00:00Z'),
    );
    await prisma.appointment.updateMany({
      data: { serviceName: 'Servico Secreto', clientNote: 'nota secreta' },
    });
    await prisma.timeBlock.create({
      data: {
        barberId: barber.id,
        startsAt: new Date('2027-01-05T13:30:00Z'),
        endsAt: new Date('2027-01-05T14:00:00Z'),
        reason: 'Motivo Secreto',
      },
    });

    const res = await get('from=2027-01-05&to=2027-01-05');
    expect(res.statusCode).toBe(200);
    const body = publicScheduleResponseSchema.parse(res.json());
    expect(busyOf(res, barber.id)).toEqual([
      ['2027-01-05T13:00:00.000Z', '2027-01-05T14:00:00.000Z'],
    ]);
    for (const item of body.busy)
      expect(Object.keys(item).sort()).toEqual(['barberId', 'endsAt', 'startsAt']);
    for (const secret of ['Secreto', 'secreta', 'cliente.secreto', client.id, service.id]) {
      expect(res.body).not.toContain(secret);
    }
  });

  it('shop-wide blocks and closed days show up for every active barber; cancelled appointments do not', async () => {
    const { barber: b1, service } = await shop();
    const b2 = await createBarber(prisma, { name: 'Miguel' });
    await createBarber(prisma, { name: 'Inativo', active: false });
    const cancelled = await createAppointment(
      prisma,
      { barberId: b1.id, serviceId: service.id },
      new Date('2027-01-05T15:00:00Z'),
    );
    await prisma.appointment.update({
      where: { id: cancelled.id },
      data: { status: 'cancelled_by_client' },
    });
    await prisma.timeBlock.create({
      data: {
        barberId: null,
        startsAt: new Date('2027-01-05T20:00:00Z'),
        endsAt: new Date('2027-01-05T21:00:00Z'),
      },
    });
    await prisma.closedDay.create({ data: { date: new Date('2027-01-06T00:00:00Z') } });

    const res = await get('from=2027-01-05&to=2027-01-06');
    const expected = [
      ['2027-01-05T20:00:00.000Z', '2027-01-05T21:00:00.000Z'],
      ['2027-01-06T03:00:00.000Z', '2027-01-07T03:00:00.000Z'], // 06/01 in São Paulo
    ];
    expect(busyOf(res, b1.id)).toEqual(expected);
    expect(busyOf(res, b2.id)).toEqual(expected);
    expect(new Set(res.json<PublicScheduleResponse>().busy.map((b) => b.barberId))).toEqual(
      new Set([b1.id, b2.id]),
    );
  });

  it('recurring blocks are expanded on their weekday, inside their validity', async () => {
    const { barber } = await shop();
    await prisma.recurringBlock.create({
      data: {
        barberId: barber.id,
        weekday: 2, // Tuesdays
        startTime: timeOfDay('12:00'),
        endTime: timeOfDay('13:00'),
        validFrom: new Date('2027-01-01T00:00:00Z'),
        validUntil: new Date('2027-01-12T00:00:00Z'),
      },
    });
    const res = await get(`from=2027-01-04&to=2027-01-20&barberId=${barber.id}`);
    expect(busyOf(res, barber.id)).toEqual([
      ['2027-01-05T15:00:00.000Z', '2027-01-05T16:00:00.000Z'],
      ['2027-01-12T15:00:00.000Z', '2027-01-12T16:00:00.000Z'],
    ]);
  });

  it('long blocks are clipped to the asked period', async () => {
    const { barber } = await shop();
    await prisma.timeBlock.create({
      data: {
        barberId: barber.id,
        startsAt: new Date('2026-12-20T00:00:00Z'),
        endsAt: new Date('2027-02-01T00:00:00Z'),
      },
    });
    const res = await get('from=2027-01-05&to=2027-01-05');
    expect(busyOf(res, barber.id)).toEqual([
      ['2027-01-05T03:00:00.000Z', '2027-01-06T03:00:00.000Z'],
    ]);
  });

  it('400 for a bad period, 404 for an unknown barber', async () => {
    await shop();
    expect((await get('from=2027-01-01&to=2027-02-01')).statusCode).toBe(400); // 32 days
    expect((await get('from=2027-01-05&to=2027-01-04')).statusCode).toBe(400);
    expect((await get('from=2027-01-05')).statusCode).toBe(400);
    expect((await get('from=2027-01-01&to=2027-01-31')).statusCode).toBe(200); // 31 days
    const res = await get(
      'from=2027-01-05&to=2027-01-05&barberId=00000000-0000-4000-8000-000000000000',
    );
    expect(apiError(res).code).toBe('BARBER_NOT_FOUND');
  });
});
