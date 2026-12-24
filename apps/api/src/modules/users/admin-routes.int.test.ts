import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUserPageSchema } from '@seorafa/shared';
import { buildApp } from '../../app';
import { createBarber, createTestPrisma, createUser, resetDb } from '../../test/db';
import { testEnv } from '../../test/env';
import { loginAs, type Browser } from '../../test/http';

const prisma = createTestPrisma();
let app: FastifyInstance;
let owner: Browser;

beforeAll(async () => {
  app = await buildApp(testEnv(), { google: null });
});
beforeEach(async () => {
  await resetDb(prisma);
  owner = (await loginAs(app, prisma, ['owner'], { name: 'Dono', email: 'dono@test.local' })).http;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const search = async (qs: string) =>
  adminUserPageSchema.parse((await owner.get(`/api/admin/users?${qs}`)).json());

describe('GET /api/admin/users', () => {
  it('finds by part of the name or e-mail, ignoring case', async () => {
    await createUser(prisma, { name: 'Rafael Lopes', email: 'rafa@gmail.com' });
    await createUser(prisma, { name: 'Miguel', email: 'MIGUEL.S@gmail.com' });

    expect((await search('search=LOPES')).items.map((u) => u.name)).toEqual(['Rafael Lopes']);
    expect((await search('search=miguel.s')).items.map((u) => u.name)).toEqual(['Miguel']);
    expect((await search('search=gmail')).total).toBe(2);
  });

  it('shows roles and the linked barber', async () => {
    const u = await createUser(prisma, { name: 'Pardal' });
    const b = await createBarber(prisma, { userId: u.id });
    const [item] = (await search('search=pardal')).items;
    expect(item).toMatchObject({ id: u.id, roles: ['client'], barberId: b.id });
  });

  it('never lists deleted accounts', async () => {
    const u = await createUser(prisma, { name: 'Apagado' });
    await prisma.user.update({ where: { id: u.id }, data: { deletedAt: new Date() } });
    expect((await search('search=apagado')).total).toBe(0);
  });

  it('paginates by name', async () => {
    for (const name of ['Carla', 'Ana', 'Bruno']) await createUser(prisma, { name });
    const page = await search('pageSize=2&page=2'); // Ana, Bruno | Carla, Dono
    expect(page).toMatchObject({ page: 2, pageSize: 2, total: 4 });
    expect(page.items.map((u) => u.name)).toEqual(['Carla', 'Dono']);
  });

  it('400 for pageSize above 100', async () => {
    expect((await owner.get('/api/admin/users?pageSize=101')).statusCode).toBe(400);
  });
});
