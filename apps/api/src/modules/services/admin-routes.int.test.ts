import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminServiceSchema, type AdminService } from '@seorafa/shared';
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

const valid = { name: 'Corte degradê', priceCents: 4500, durationMin: 40 };

describe('POST /api/admin/services', () => {
  it('201 with defaults (active, order 0, no description)', async () => {
    const res = await owner.post('/api/admin/services', valid);
    expect(res.statusCode).toBe(201);
    const s = adminServiceSchema.parse(res.json());
    expect(s).toMatchObject({ ...valid, description: null, displayOrder: 0, active: true });
  });

  it('trims text and turns an empty description into null', async () => {
    const res = await owner.post('/api/admin/services', {
      ...valid,
      name: '  Barba  ',
      description: '   ',
    });
    expect(res.json()).toMatchObject({ name: 'Barba', description: null });
  });

  it('400 VALIDATION_ERROR listing every bad field', async () => {
    const res = await owner.post('/api/admin/services', {
      name: '',
      priceCents: -1,
      durationMin: 2.5,
    });
    expect(res.statusCode).toBe(400);
    const err = apiError(res);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.details?.map((d) => d.path[0]).sort()).toEqual([
      'durationMin',
      'name',
      'priceCents',
    ]);
  });

  it('price is integer centavos: 45.9 is refused', async () => {
    const res = await owner.post('/api/admin/services', { ...valid, priceCents: 45.9 });
    expect(apiError(res).code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/admin/services', () => {
  it('lists inactive services too, by display order', async () => {
    await createService(prisma, { name: 'B' });
    await prisma.service.create({
      data: { name: 'A', priceCents: 1, durationMin: 10, displayOrder: 5, active: false },
    });
    const res = await owner.get('/api/admin/services');
    const { items } = res.json<{ items: AdminService[] }>();
    expect(items.map((s) => [s.name, s.active])).toEqual([
      ['B', true],
      ['A', false],
    ]);
  });
});

describe('PATCH /api/admin/services/:id', () => {
  it('updates only the given fields', async () => {
    const s = await createService(prisma, { name: 'Corte', priceCents: 4000 });
    const res = await owner.patch(`/api/admin/services/${s.id}`, {
      priceCents: 5000,
      active: false,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ name: 'Corte', priceCents: 5000, active: false });
  });

  it('400 with an empty body', async () => {
    const s = await createService(prisma);
    expect(apiError(await owner.patch(`/api/admin/services/${s.id}`, {})).code).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('404 for an unknown or malformed id', async () => {
    for (const id of ['00000000-0000-4000-8000-000000000000', 'nope']) {
      const res = await owner.patch(`/api/admin/services/${id}`, { name: 'X' });
      expect(res.statusCode, id).toBe(404);
    }
  });
});

describe('DELETE /api/admin/services/:id', () => {
  it('204, and the service leaves the barbers that did it', async () => {
    const s = await createService(prisma);
    const b = await createBarber(prisma);
    await prisma.barberService.create({ data: { barberId: b.id, serviceId: s.id } });

    expect((await owner.delete(`/api/admin/services/${s.id}`)).statusCode).toBe(204);
    expect(await prisma.service.count()).toBe(0);
    expect(await prisma.barberService.count()).toBe(0);
  });

  it('409 IN_USE once booked; the service stays', async () => {
    const s = await createService(prisma);
    const b = await createBarber(prisma);
    await createAppointment(prisma, { barberId: b.id, serviceId: s.id });

    const res = await owner.delete(`/api/admin/services/${s.id}`);
    expect(res.statusCode).toBe(409);
    expect(apiError(res).code).toBe('IN_USE');
    expect(await prisma.service.count()).toBe(1);
  });

  it('404 for an unknown id', async () => {
    const res = await owner.delete('/api/admin/services/00000000-0000-4000-8000-000000000000');
    expect(res.statusCode).toBe(404);
  });
});
