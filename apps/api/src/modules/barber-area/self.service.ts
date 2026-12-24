/**
 * "Who am I as a barber": the barber record linked to the logged-in account (seção 3: the
 * owner links a Google account to a barber, which grants the `barber` role). Every barber
 * route acts on this record only.
 */
import type { z } from 'zod';
import type { BarberProfile, barberSelfUpdateSchema } from '@seorafa/shared';
import { AppError } from '../../lib/app-error';
import type { PrismaClient } from '../../lib/prisma';

export interface BarberSelfDeps {
  prisma: PrismaClient;
}

const profileSelect = {
  id: true,
  name: true,
  slug: true,
  bio: true,
  instagram: true,
  photoUrl: true,
  active: true,
} as const;

export function createBarberSelfService({ prisma }: BarberSelfDeps) {
  /**
   * 403 NOT_A_BARBER when the account has the role but no linked record (the link and the
   * role are changed together, so this only happens if they were edited by hand).
   */
  async function resolve(userId: string): Promise<string> {
    const b = await prisma.barber.findUnique({ where: { userId }, select: { id: true } });
    if (!b) {
      throw new AppError(
        'NOT_A_BARBER',
        403,
        'Sua conta não está vinculada a um barbeiro. Fale com o dono da barbearia.',
      );
    }
    return b.id;
  }

  async function getProfile(barberId: string): Promise<BarberProfile> {
    return prisma.barber.findUniqueOrThrow({ where: { id: barberId }, select: profileSelect });
  }

  async function updateProfile(
    barberId: string,
    input: z.output<typeof barberSelfUpdateSchema>,
  ): Promise<BarberProfile> {
    return prisma.barber.update({
      where: { id: barberId },
      data: { photoUrl: input.photoUrl },
      select: profileSelect,
    });
  }

  return { resolve, getProfile, updateProfile };
}

export type BarberSelfService = ReturnType<typeof createBarberSelfService>;
