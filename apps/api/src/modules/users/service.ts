/**
 * User lookup for the owner panel: find the Google account to link to a barber.
 * Deleted (anonymised) accounts never show up.
 */
import type { z } from 'zod';
import type { AdminUserPage, adminUserSearchQuerySchema } from '@seorafa/shared';
import type { Prisma } from '../../generated/prisma/client';
import type { PrismaClient } from '../../lib/prisma';

export interface UsersDeps {
  prisma: PrismaClient;
}

export function createUsersService({ prisma }: UsersDeps) {
  async function search({
    search,
    page,
    pageSize,
  }: z.output<typeof adminUserSearchQuerySchema>): Promise<AdminUserPage> {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };
    const [total, rows] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          email: true,
          avatarUrl: true,
          roles: { select: { role: true } },
          barber: { select: { id: true } },
        },
      }),
    ]);
    return {
      items: rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        avatarUrl: u.avatarUrl,
        roles: u.roles.map((r) => r.role),
        barberId: u.barber?.id ?? null,
      })),
      page,
      pageSize,
      total,
    };
  }

  return { search };
}

export type UsersService = ReturnType<typeof createUsersService>;
