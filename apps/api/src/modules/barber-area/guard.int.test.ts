/**
 * Every /api/barber route — discovered from the router, not listed by hand — must refuse
 * visitors (401), clients, owners and superadmins (403: nobody implies `barber`) and accounts
 * with the role but no linked barber (403 NOT_A_BARBER). A new barber route that skips the
 * guard breaks this test.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app';
import { createBarber, createTestPrisma, resetDb } from '../../test/db';
import { testEnv } from '../../test/env';
import { apiError, browser, loginAs } from '../../test/http';

const prisma = createTestPrisma();
let app: FastifyInstance;
const routes: { method: string; url: string }[] = [];
const SOME_ID = '00000000-0000-4000-8000-000000000000';

beforeAll(async () => {
  app = await buildApp(testEnv(), {
    google: null,
    onRoute: ({ method, url }) => {
      if (!url.startsWith('/api/barber')) return;
      for (const m of [method].flat()) {
        if (m === 'HEAD') continue;
        routes.push({ method: m, url: url.replace(/:id/g, SOME_ID) });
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

const send = (http: ReturnType<typeof browser>, r: { method: string; url: string }) =>
  http.send(r.method as 'GET', r.url, r.method === 'GET' ? undefined : {});

describe('/api/barber guard', () => {
  it('discovers the barber routes', () => {
    expect(routes.length).toBeGreaterThanOrEqual(10);
    expect(routes).toContainEqual({
      method: 'POST',
      url: `/api/barber/appointments/${SOME_ID}/status`,
    });
  });

  it('401 for visitors on every barber route', async () => {
    for (const r of routes) {
      expect((await send(browser(app), r)).statusCode, `${r.method} ${r.url}`).toBe(401);
    }
  });

  it('403 for clients, owners and superadmins on every barber route', async () => {
    for (const roles of [['client'], ['owner'], ['superadmin']] as const) {
      const { http } = await loginAs(app, prisma, [...roles]);
      for (const r of routes) {
        const res = await send(http, r);
        expect(res.statusCode, `${roles[0]} ${r.method} ${r.url}`).toBe(403);
        expect(apiError(res).code).toBe('FORBIDDEN');
      }
    }
  });

  it('403 NOT_A_BARBER for the role without a linked barber; linked barbers get through', async () => {
    const unlinked = await loginAs(app, prisma, ['barber']);
    const linked = await loginAs(app, prisma, ['barber']);
    await createBarber(prisma, { userId: linked.user.id });
    for (const r of routes) {
      const res = await send(unlinked.http, r);
      expect(res.statusCode, `${r.method} ${r.url}`).toBe(403);
      expect(apiError(res).code).toBe('NOT_A_BARBER');
      expect([401, 403], `linked ${r.method} ${r.url}`).not.toContain(
        (await send(linked.http, r)).statusCode,
      );
    }
  });
});
