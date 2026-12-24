/**
 * Barbers (owner panel): profile, the services each one does, the weekly working hours and
 * the linked Google account. Linking an account grants it the `barber` role; unlinking or
 * deleting the barber takes it away (seção 3: "O dono vincula o usuário a um cadastro de
 * barbeiro"). Roles are read on every request, so the change applies immediately.
 */
import type { z } from 'zod';
import type {
  AdminBarber,
  PublicBarber,
  barberCreateSchema,
  barberUpdateSchema,
  WorkingHour,
} from '@seorafa/shared';
import { AppError } from '../../lib/app-error';
import type { Prisma } from '../../generated/prisma/client';
import type { PrismaClient } from '../../lib/prisma';
import { isForeignKeyViolation, isNotFound, isUniqueViolation } from '../../lib/prisma-errors';
import { formatTimeOfDay, timeOfDay } from '../../lib/time';
import { firstFreeSlug, slugify } from './slug';

export interface BarbersDeps {
  prisma: PrismaClient;
}

export const barberNotFound = () => new AppError('NOT_FOUND', 404, 'Barbeiro não encontrado');
const slugTaken = () =>
  new AppError('SLUG_TAKEN', 409, 'Já existe um barbeiro com este endereço (slug)');

const barberInclude = {
  user: { select: { id: true, name: true, email: true, avatarUrl: true } },
  services: { select: { serviceId: true }, orderBy: { serviceId: 'asc' } },
  workingHours: {
    select: { weekday: true, startTime: true, endTime: true },
    orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
  },
} satisfies Prisma.BarberInclude;

type BarberRow = {
  id: string;
  name: string;
  slug: string;
  bio: string | null;
  instagram: string | null;
  photoUrl: string | null;
  displayOrder: number;
  active: boolean;
  user: { id: string; name: string; email: string; avatarUrl: string | null } | null;
  services: { serviceId: string }[];
  workingHours: { weekday: number; startTime: Date; endTime: Date }[];
};

const toAdminBarber = (b: BarberRow): AdminBarber => ({
  id: b.id,
  name: b.name,
  slug: b.slug,
  bio: b.bio,
  instagram: b.instagram,
  photoUrl: b.photoUrl,
  displayOrder: b.displayOrder,
  active: b.active,
  user: b.user,
  serviceIds: b.services.map((s) => s.serviceId),
  workingHours: b.workingHours.map((h) => ({
    weekday: h.weekday,
    startTime: formatTimeOfDay(h.startTime),
    endTime: formatTimeOfDay(h.endTime),
  })),
});

export function createBarbersService({ prisma }: BarbersDeps) {
  async function get(id: string): Promise<AdminBarber> {
    const b = await prisma.barber.findUnique({ where: { id }, include: barberInclude });
    if (!b) throw barberNotFound();
    return toAdminBarber(b);
  }

  async function list(): Promise<AdminBarber[]> {
    const rows = await prisma.barber.findMany({
      include: barberInclude,
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toAdminBarber);
  }

  async function freeSlugFor(name: string): Promise<string> {
    const base = slugify(name);
    const taken = await prisma.barber.findMany({
      where: { slug: { startsWith: base } },
      select: { slug: true },
    });
    return firstFreeSlug(base, new Set(taken.map((t) => t.slug)));
  }

  async function create(input: z.output<typeof barberCreateSchema>): Promise<AdminBarber> {
    const slug = input.slug ?? (await freeSlugFor(input.name));
    try {
      const b = await prisma.barber.create({
        data: { ...input, slug },
        include: barberInclude,
      });
      return toAdminBarber(b);
    } catch (err) {
      if (isUniqueViolation(err)) throw slugTaken();
      throw err;
    }
  }

  async function update(
    id: string,
    input: z.output<typeof barberUpdateSchema>,
  ): Promise<AdminBarber> {
    try {
      const b = await prisma.barber.update({ where: { id }, data: input, include: barberInclude });
      return toAdminBarber(b);
    } catch (err) {
      if (isNotFound(err)) throw barberNotFound();
      if (isUniqueViolation(err)) throw slugTaken();
      throw err;
    }
  }

  /** Appointments keep a FK to the barber: once booked, he can only be deactivated. */
  async function remove(id: string): Promise<void> {
    try {
      await prisma.$transaction(async (tx) => {
        const b = await tx.barber.delete({ where: { id }, select: { userId: true } });
        if (b.userId) {
          await tx.userRole.deleteMany({ where: { userId: b.userId, role: 'barber' } });
        }
      });
    } catch (err) {
      if (isNotFound(err)) throw barberNotFound();
      if (isForeignKeyViolation(err)) {
        throw new AppError(
          'IN_USE',
          409,
          'Este barbeiro já tem agendamentos. Desative-o em vez de excluir.',
        );
      }
      throw err;
    }
  }

  async function assertExists(tx: Pick<PrismaClient, 'barber'>, id: string): Promise<void> {
    const found = await tx.barber.findUnique({ where: { id }, select: { id: true } });
    if (!found) throw barberNotFound();
  }

  /** Replaces the set of services the barber does. */
  async function setServices(id: string, serviceIds: string[]): Promise<AdminBarber> {
    await prisma.$transaction(async (tx) => {
      await assertExists(tx, id);
      const found = await tx.service.count({ where: { id: { in: serviceIds } } });
      if (found !== serviceIds.length) {
        throw new AppError('SERVICE_NOT_FOUND', 404, 'Serviço não encontrado');
      }
      await tx.barberService.deleteMany({ where: { barberId: id } });
      await tx.barberService.createMany({
        data: serviceIds.map((serviceId) => ({ barberId: id, serviceId })),
      });
    });
    return get(id);
  }

  /**
   * Replaces the whole week. Existing appointments are not touched: a booking outside the
   * new hours stays valid (the owner cancels it if needed).
   */
  async function setWorkingHours(id: string, hours: WorkingHour[]): Promise<AdminBarber> {
    await prisma.$transaction(async (tx) => {
      await assertExists(tx, id);
      await tx.workingHour.deleteMany({ where: { barberId: id } });
      await tx.workingHour.createMany({
        data: hours.map((h) => ({
          barberId: id,
          weekday: h.weekday,
          startTime: timeOfDay(h.startTime),
          endTime: timeOfDay(h.endTime),
        })),
      });
    });
    return get(id);
  }

  /** Links (or, with null, unlinks) the barber's Google account and moves the `barber` role. */
  async function linkUser(id: string, userId: string | null): Promise<AdminBarber> {
    try {
      await prisma.$transaction(async (tx) => {
        const barber = await tx.barber.findUnique({ where: { id }, select: { userId: true } });
        if (!barber) throw barberNotFound();
        const previous = barber.userId;
        if (previous === userId) return;

        if (userId) {
          const user = await tx.user.findUnique({
            where: { id: userId },
            select: { deletedAt: true, barber: { select: { id: true } } },
          });
          if (!user || user.deletedAt) {
            throw new AppError('USER_NOT_FOUND', 404, 'Usuário não encontrado');
          }
          if (user.barber) throw alreadyLinked();
        }

        await tx.barber.update({ where: { id }, data: { userId } });
        if (previous) {
          await tx.userRole.deleteMany({ where: { userId: previous, role: 'barber' } });
        }
        if (userId) {
          await tx.userRole.upsert({
            where: { userId_role: { userId, role: 'barber' } },
            create: { userId, role: 'barber' },
            update: {},
          });
        }
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw alreadyLinked(); // concurrent link of the same user
      throw err;
    }
    return get(id);
  }

  /**
   * Active barbers with the ACTIVE services each one does. Never the linked account
   * (e-mail, user id): this goes to /api/public.
   */
  async function listPublic(): Promise<PublicBarber[]> {
    const rows = await prisma.barber.findMany({
      where: { active: true },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        bio: true,
        instagram: true,
        photoUrl: true,
        services: {
          where: { service: { active: true } },
          select: { serviceId: true },
          orderBy: { serviceId: 'asc' },
        },
      },
    });
    return rows.map(({ services, ...b }) => ({
      ...b,
      serviceIds: services.map((s) => s.serviceId),
    }));
  }

  return { list, listPublic, get, create, update, remove, setServices, setWorkingHours, linkUser };
}

const alreadyLinked = () =>
  new AppError('USER_ALREADY_LINKED', 409, 'Esta conta já está vinculada a outro barbeiro');

export type BarbersService = ReturnType<typeof createBarbersService>;
