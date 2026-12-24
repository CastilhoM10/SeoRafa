import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, settingsSchema } from '@seorafa/shared';
import { buildApp } from '../../app';
import { createTestPrisma, resetDb } from '../../test/db';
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

describe('/api/admin/settings', () => {
  it('GET: the defaults of seção 4.1 when nothing is stored', async () => {
    const res = await owner.get('/api/admin/settings');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(DEFAULT_SETTINGS);
  });

  it('PUT updates only the given rules, persists them and answers the full set', async () => {
    const res = await owner.put('/api/admin/settings', {
      'booking.max_days_ahead': 45,
      'booking.auto_confirm': false,
    });
    expect(res.statusCode).toBe(200);
    const expected = {
      ...DEFAULT_SETTINGS,
      'booking.max_days_ahead': 45,
      'booking.auto_confirm': false,
    };
    expect(res.json()).toEqual(expected);
    expect((await owner.get('/api/admin/settings')).json()).toEqual(expected);
    expect(await prisma.setting.count()).toBe(2);
  });

  it('400 for unknown keys, invalid values or nothing to change', async () => {
    for (const body of [
      { 'booking.unknown': 1 },
      { 'booking.slot_step_minutes': 7 },
      { 'booking.cancel_min_hours': -1 },
      { 'booking.auto_confirm': 'yes' },
      {},
    ]) {
      const res = await owner.put('/api/admin/settings', body);
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(apiError(res).code).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.setting.count()).toBe(0);
  });

  it('a malformed stored value falls back to the default instead of breaking', async () => {
    await prisma.setting.create({ data: { key: 'booking.slot_step_minutes', value: 'abc' } });
    await prisma.setting.create({ data: { key: 'booking.max_days_ahead', value: 60 } });
    const res = settingsSchema.parse((await owner.get('/api/admin/settings')).json());
    expect(res['booking.slot_step_minutes']).toBe(DEFAULT_SETTINGS['booking.slot_step_minutes']);
    expect(res['booking.max_days_ahead']).toBe(60);
  });
});
