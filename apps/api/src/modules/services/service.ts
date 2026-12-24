/**
 * Services catalog (owner panel). Prices in centavos.
 */
import type { z } from 'zod';
import type {
  AdminService,
  PublicService,
  serviceCreateSchema,
  serviceUpdateSchema,
} from '@seorafa/shared';
import { AppError } from '../../lib/app-error';
import type { PrismaClient } from '../../lib/prisma';
import { isForeignKeyViolation, isNotFound } from '../../lib/prisma-errors';

export interface ServicesDeps {
  prisma: PrismaClient;
}

type ServiceRow = {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  durationMin: number;
  displayOrder: number;
  active: boolean;
};

export const toAdminService = (s: ServiceRow): AdminService => ({
  id: s.id,
  name: s.name,
  description: s.description,
  priceCents: s.priceCents,
  durationMin: s.durationMin,
  displayOrder: s.displayOrder,
  active: s.active,
});

export const serviceNotFound = () => new AppError('NOT_FOUND', 404, 'Serviço não encontrado');

export function createServicesService({ prisma }: ServicesDeps) {
  async function list(): Promise<AdminService[]> {
    const rows = await prisma.service.findMany({
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toAdminService);
  }

  async function create(input: z.output<typeof serviceCreateSchema>): Promise<AdminService> {
    return toAdminService(await prisma.service.create({ data: input }));
  }

  async function update(
    id: string,
    input: z.output<typeof serviceUpdateSchema>,
  ): Promise<AdminService> {
    try {
      return toAdminService(await prisma.service.update({ where: { id }, data: input }));
    } catch (err) {
      if (isNotFound(err)) throw serviceNotFound();
      throw err;
    }
  }

  /** Appointments keep a FK to the service: once booked, it can only be deactivated. */
  async function remove(id: string): Promise<void> {
    try {
      await prisma.service.delete({ where: { id } });
    } catch (err) {
      if (isNotFound(err)) throw serviceNotFound();
      if (isForeignKeyViolation(err)) {
        throw new AppError(
          'IN_USE',
          409,
          'Este serviço já tem agendamentos. Desative-o em vez de excluir.',
        );
      }
      throw err;
    }
  }

  /** Active services only, without admin fields. */
  async function listPublic(): Promise<PublicService[]> {
    return prisma.service.findMany({
      where: { active: true },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, description: true, priceCents: true, durationMin: true },
    });
  }

  return { list, listPublic, create, update, remove };
}

export type ServicesService = ReturnType<typeof createServicesService>;
