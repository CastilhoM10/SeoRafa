import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminBarberSchema, meResponseSchema, type AdminBarber } from '@seorafa/shared';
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
import { apiError, loginAs, type Browser } from '../../test/http';

const prisma = createTestPrisma();
let app: FastifyInstance;
let owner: Browser;

beforeAll(async () => {
  app = await buildApp(testEnv(), { google: null });
});
beforeEach(async () => {
  await resetDb(prisma);
  owner = (await loginAs(app, prisma, ['owner'])).http;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const url = (id: string, sub = '') => `/api/admin/barbers/${id}${sub}`;
const rolesOf = async (userId: string) =>
  (await prisma.userRole.findMany({ where: { userId } })).map((r) => r.role).sort();

describe('POST /api/admin/barbers', () => {
  it('201; slug from the name, accents removed; -2 when taken', async () => {
    const a = await owner.post('/api/admin/barbers', { name: 'João Vitor' });
    expect(a.statusCode).toBe(201);
    const first = adminBarberSchema.parse(a.json());
    expect(first).toMatchObject({
      slug: 'joao-vitor',
      active: true,
      user: null,
      serviceIds: [],
      workingHours: [],
    });

    const b = await owner.post('/api/admin/barbers', { name: 'João Vitor' });
    expect(b.json<AdminBarber>().slug).toBe('joao-vitor-2');
  });

  it('409 SLUG_TAKEN for an explicit slug already in use', async () => {
    await createBarber(prisma, { slug: 'pardal' });
    const res = await owner.post('/api/admin/barbers', { name: 'Outro', slug: 'pardal' });
    expect(res.statusCode).toBe(409);
    expect(apiError(res).code).toBe('SLUG_TAKEN');
  });

  it('normalises the Instagram handle and validates links', async () => {
    const ok = await owner.post('/api/admin/barbers', { name: 'Miguel', instagram: '@miguelmsvn' });
    expect(ok.json<AdminBarber>().instagram).toBe('miguelmsvn');

    for (const bad of [
      { instagram: 'not a handle!' },
      { photoUrl: 'http://insecure.example/x.jpg' },
      { slug: 'Com Espaço' },
    ]) {
      const res = await owner.post('/api/admin/barbers', { name: 'X', ...bad });
      expect(res.statusCode, JSON.stringify(bad)).toBe(400);
    }
  });
});

describe('PATCH / GET /api/admin/barbers/:id', () => {
  it('updates and reads back', async () => {
    const b = await createBarber(prisma, { name: 'Pardal' });
    const res = await owner.patch(url(b.id), { bio: 'Desde 2015', active: false });
    expect(res.json()).toMatchObject({ name: 'Pardal', bio: 'Desde 2015', active: false });
    expect((await owner.get(url(b.id))).json()).toMatchObject({ active: false });
  });

  it('409 SLUG_TAKEN when renaming the slug to an existing one', async () => {
    await createBarber(prisma, { slug: 'miguel' });
    const b = await createBarber(prisma);
    expect(apiError(await owner.patch(url(b.id), { slug: 'miguel' })).code).toBe('SLUG_TAKEN');
  });

  it('lists inactive barbers too', async () => {
    await createBarber(prisma, { active: false });
    const { items } = (await owner.get('/api/admin/barbers')).json<{ items: AdminBarber[] }>();
    expect(items).toHaveLength(1);
  });
});

describe('PUT /api/admin/barbers/:id/services', () => {
  it('replaces the set', async () => {
    const b = await createBarber(prisma);
    const [s1, s2, s3] = await Promise.all([1, 2, 3].map(() => createService(prisma)));
    await owner.put(url(b.id, '/services'), { serviceIds: [s1!.id, s2!.id] });
    const res = await owner.put(url(b.id, '/services'), { serviceIds: [s3!.id, s2!.id] });
    expect(res.json<AdminBarber>().serviceIds.sort()).toEqual([s2!.id, s3!.id].sort());
  });

  it('404 SERVICE_NOT_FOUND for an unknown service, without touching the current set', async () => {
    const b = await createBarber(prisma);
    const s = await createService(prisma);
    await owner.put(url(b.id, '/services'), { serviceIds: [s.id] });

    const res = await owner.put(url(b.id, '/services'), {
      serviceIds: [s.id, '00000000-0000-4000-8000-000000000000'],
    });
    expect(apiError(res).code).toBe('SERVICE_NOT_FOUND');
    expect((await owner.get(url(b.id))).json<AdminBarber>().serviceIds).toEqual([s.id]);
  });

  it('400 for a repeated service', async () => {
    const b = await createBarber(prisma);
    const s = await createService(prisma);
    const res = await owner.put(url(b.id, '/services'), { serviceIds: [s.id, s.id] });
    expect(res.statusCode).toBe(400);
  });
});

describe('PUT /api/admin/barbers/:id/working-hours', () => {
  it('replaces the week; returned sorted by day and time', async () => {
    const b = await createBarber(prisma);
    const hours = [
      { weekday: 6, startTime: '08:00', endTime: '17:00' },
      { weekday: 2, startTime: '14:00', endTime: '19:00' },
      { weekday: 2, startTime: '09:00', endTime: '12:00' },
    ];
    const res = await owner.put(url(b.id, '/working-hours'), { hours });
    expect(res.statusCode).toBe(200);
    expect(res.json<AdminBarber>().workingHours).toEqual([hours[2], hours[1], hours[0]]);

    const cleared = await owner.put(url(b.id, '/working-hours'), { hours: [] });
    expect(cleared.json<AdminBarber>().workingHours).toEqual([]);
  });

  it('400 for overlapping ranges on the same day, pointing at the field', async () => {
    const b = await createBarber(prisma);
    const res = await owner.put(url(b.id, '/working-hours'), {
      hours: [
        { weekday: 2, startTime: '09:00', endTime: '12:00' },
        { weekday: 2, startTime: '11:30', endTime: '19:00' },
      ],
    });
    expect(res.statusCode).toBe(400);
    expect(apiError(res).details).toContainEqual({
      path: ['hours', 1, 'startTime'],
      message: 'Faixas do mesmo dia não podem se sobrepor',
    });
  });

  it('400 when the end is not after the start, or the time is malformed', async () => {
    const b = await createBarber(prisma);
    for (const h of [
      { weekday: 3, startTime: '12:00', endTime: '12:00' },
      { weekday: 3, startTime: '9:00', endTime: '12:00' },
      { weekday: 7, startTime: '09:00', endTime: '12:00' },
    ]) {
      const res = await owner.put(url(b.id, '/working-hours'), { hours: [h] });
      expect(res.statusCode, JSON.stringify(h)).toBe(400);
    }
  });

  it('back-to-back ranges are fine', async () => {
    const b = await createBarber(prisma);
    const res = await owner.put(url(b.id, '/working-hours'), {
      hours: [
        { weekday: 4, startTime: '09:00', endTime: '12:00' },
        { weekday: 4, startTime: '12:00', endTime: '18:00' },
      ],
    });
    expect(res.statusCode).toBe(200);
  });
});

describe('PUT /api/admin/barbers/:id/user', () => {
  it('linking grants the barber role (seen by /me right away); unlinking removes it', async () => {
    const b = await createBarber(prisma);
    const { user, http: pardal } = await loginAs(app, prisma, ['client']);

    const linked = await owner.put(url(b.id, '/user'), { userId: user.id });
    expect(linked.json<AdminBarber>().user).toMatchObject({ id: user.id, email: user.email });
    const me = meResponseSchema.parse((await pardal.get('/api/auth/me')).json());
    expect(me.user.roles.sort()).toEqual(['barber', 'client']);

    const unlinked = await owner.put(url(b.id, '/user'), { userId: null });
    expect(unlinked.json<AdminBarber>().user).toBeNull();
    expect(await rolesOf(user.id)).toEqual(['client']);
  });

  it('relinking moves the role from the old account to the new one', async () => {
    const b = await createBarber(prisma);
    const [u1, u2] = await Promise.all([createUser(prisma), createUser(prisma)]);
    await owner.put(url(b.id, '/user'), { userId: u1.id });
    await owner.put(url(b.id, '/user'), { userId: u2.id });
    expect(await rolesOf(u1.id)).toEqual(['client']);
    expect(await rolesOf(u2.id)).toEqual(['barber', 'client']);
  });

  it('409 USER_ALREADY_LINKED: one account, one barber', async () => {
    const [b1, b2] = await Promise.all([createBarber(prisma), createBarber(prisma)]);
    const u = await createUser(prisma);
    await owner.put(url(b1.id, '/user'), { userId: u.id });
    const res = await owner.put(url(b2.id, '/user'), { userId: u.id });
    expect(res.statusCode).toBe(409);
    expect(apiError(res).code).toBe('USER_ALREADY_LINKED');
  });

  it('404 USER_NOT_FOUND for unknown or deleted accounts', async () => {
    const b = await createBarber(prisma);
    const gone = await createUser(prisma);
    await prisma.user.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
    for (const userId of [gone.id, '00000000-0000-4000-8000-000000000000']) {
      expect(apiError(await owner.put(url(b.id, '/user'), { userId })).code).toBe('USER_NOT_FOUND');
    }
  });

  it('an owner who also cuts hair keeps the owner role', async () => {
    const b = await createBarber(prisma);
    const { user } = await loginAs(app, prisma, ['client', 'owner']);
    await owner.put(url(b.id, '/user'), { userId: user.id });
    expect(await rolesOf(user.id)).toEqual(['barber', 'client', 'owner']);
  });
});

describe('DELETE /api/admin/barbers/:id', () => {
  it('204; the linked account loses the barber role; hours and services go too', async () => {
    const b = await createBarber(prisma);
    const u = await createUser(prisma);
    const s = await createService(prisma);
    await owner.put(url(b.id, '/user'), { userId: u.id });
    await owner.put(url(b.id, '/services'), { serviceIds: [s.id] });
    await owner.put(url(b.id, '/working-hours'), {
      hours: [{ weekday: 2, startTime: '09:00', endTime: '19:00' }],
    });

    expect((await owner.delete(url(b.id))).statusCode).toBe(204);
    expect(await rolesOf(u.id)).toEqual(['client']);
    expect(await prisma.workingHour.count()).toBe(0);
    expect(await prisma.barberService.count()).toBe(0);
    expect(await prisma.service.count()).toBe(1);
  });

  it('409 IN_USE once booked; barber and role stay', async () => {
    const b = await createBarber(prisma);
    const u = await createUser(prisma);
    await owner.put(url(b.id, '/user'), { userId: u.id });
    await createAppointment(prisma, {
      barberId: b.id,
      serviceId: (await createService(prisma)).id,
    });

    const res = await owner.delete(url(b.id));
    expect(apiError(res).code).toBe('IN_USE');
    expect(await prisma.barber.count()).toBe(1);
    expect(await rolesOf(u.id)).toEqual(['barber', 'client']);
  });

  it('404 for unknown barbers on every sub-route', async () => {
    const id = '00000000-0000-4000-8000-000000000000';
    for (const res of [
      await owner.get(url(id)),
      await owner.delete(url(id)),
      await owner.put(url(id, '/services'), { serviceIds: [] }),
      await owner.put(url(id, '/working-hours'), { hours: [] }),
      await owner.put(url(id, '/user'), { userId: null }),
    ]) {
      expect(res.statusCode).toBe(404);
    }
  });
});
