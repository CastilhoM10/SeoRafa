/**
 * Every /api/admin route — discovered from the router, not listed by hand — must refuse
 * visitors (401) and clients/barbers (403), and let owners and superadmins through.
 * A new admin route that skips the guard breaks this test.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app';
import { createTestPrisma, resetDb } from '../test/db';
import { testEnv } from '../test/env';
import { apiError, browser, loginAs } from '../test/http';

const prisma = createTestPrisma();
let app: FastifyInstance;
const routes: { method: string; url: string }[] = [];
const SOME_ID = '00000000-0000-4000-8000-000000000000';

beforeAll(async () => {
  app = await buildApp(testEnv(), {
    google: null,
    onRoute: ({ method, url }) => {
      if (!url.startsWith('/api/admin')) return;
      for (const m of [method].flat()) {
        if (m === 'HEAD') continue;
        routes.push({
          method: m,
          url: url.replace(/:id/g, SOME_ID).replace(/:date/g, '2027-01-05'),
        });
      }
    },
  });
  await app.ready();
});
beforeEach(() => resetDb(prisma));
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('/api/admin guard', () => {
  it('discovers the admin routes', () => {
    expect(routes.length).toBeGreaterThanOrEqual(30);
    expect(routes).toContainEqual({ method: 'DELETE', url: '/api/admin/closed-days/2027-01-05' });
    expect(routes).toContainEqual({ method: 'PUT', url: `/api/admin/barbers/${SOME_ID}/user` });
    expect(routes).toContainEqual({
      method: 'POST',
      url: `/api/admin/appointments/${SOME_ID}/cancel`,
    });
  });

  it('401 for visitors on every admin route', async () => {
    const anon = browser(app);
    for (const r of routes) {
      const res = await anon.send(r.method as 'GET', r.url, r.method === 'GET' ? undefined : {});
      expect(res.statusCode, `${r.method} ${r.url}`).toBe(401);
    }
  });

  it('403 for clients and barbers on every admin route', async () => {
    for (const roles of [['client'], ['client', 'barber']] as const) {
      const { http } = await loginAs(app, prisma, [...roles]);
      for (const r of routes) {
        const res = await http.send(r.method as 'GET', r.url, r.method === 'GET' ? undefined : {});
        expect(res.statusCode, `${roles.join('+')} ${r.method} ${r.url}`).toBe(403);
        expect(apiError(res).code).toBe('FORBIDDEN');
      }
    }
  });

  it('owners and superadmins get past the guard', async () => {
    for (const roles of [['owner'], ['superadmin']] as const) {
      const { http } = await loginAs(app, prisma, [...roles]);
      for (const r of routes) {
        const res = await http.send(r.method as 'GET', r.url, r.method === 'GET' ? undefined : {});
        expect([401, 403], `${roles[0]} ${r.method} ${r.url}`).not.toContain(res.statusCode);
      }
    }
  });
});
