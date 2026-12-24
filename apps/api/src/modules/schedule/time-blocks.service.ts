/**
 * One-off blocks (time_blocks): a barber's day off, a doctor's appointment, the whole shop
 * closing early (`barberId: null`). Appointments already inside a new block are NOT
 * cancelled: the answer says how many there are, so the panel can warn the owner.
 *
 */
import type { z } from 'zod';
import type {
  AdminTimeBlock,
  TimeBlockResult,
  timeBlockCreateSchema,
  timeBlockListQuerySchema,
  timeBlockUpdateSchema,
} from '@seorafa/shared';
import { AppError } from '../../lib/app-error';
import type { PrismaClient } from '../../lib/prisma';
import { isForeignKeyViolation, isNotFound } from '../../lib/prisma-errors';
import { validationError } from '../../lib/validation';
import { countOverlappingAppointments } from './overlap';

export interface TimeBlocksDeps {
  prisma: PrismaClient;
}

const MAX_BLOCK_MS = 366 * 24 * 60 * 60 * 1000;

export const timeBlockNotFound = () => new AppError('NOT_FOUND', 404, 'Bloqueio não encontrado');
export const barberNotFoundForBlock = () =>
  new AppError('BARBER_NOT_FOUND', 404, 'Barbeiro não encontrado');

type Row = {
  id: string;
  barberId: string | null;
  startsAt: Date;
  endsAt: Date;
  reason: string | null;
  createdBy: string | null;
};

const toDto = (b: Row): AdminTimeBlock => ({
  id: b.id,
  barberId: b.barberId,
  startsAt: b.startsAt.toISOString(),
  endsAt: b.endsAt.toISOString(),
  reason: b.reason,
  createdBy: b.createdBy,
});

export function createTimeBlocksService({ prisma }: TimeBlocksDeps) {
  async function withOverlap(b: Row): Promise<TimeBlockResult> {
    return {
      ...toDto(b),
      overlappingAppointments: await countOverlappingAppointments(
        prisma,
        b.barberId,
        b.startsAt,
        b.endsAt,
      ),
    };
  }

  async function list(q: z.output<typeof timeBlockListQuerySchema>): Promise<AdminTimeBlock[]> {
    const rows = await prisma.timeBlock.findMany({
      where: {
        startsAt: { lt: new Date(q.to) },
        endsAt: { gt: new Date(q.from) },
        ...(q.barberId && { OR: [{ barberId: q.barberId }, { barberId: null }] }),
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toDto);
  }

  async function create(
    input: z.output<typeof timeBlockCreateSchema>,
    actorId: string,
  ): Promise<TimeBlockResult> {
    try {
      const b = await prisma.timeBlock.create({
        data: {
          barberId: input.barberId,
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
          reason: input.reason,
          createdBy: actorId,
        },
      });
      return await withOverlap(b);
    } catch (err) {
      if (isForeignKeyViolation(err)) throw barberNotFoundForBlock();
      throw err;
    }
  }

  async function update(
    id: string,
    input: z.output<typeof timeBlockUpdateSchema>,
  ): Promise<TimeBlockResult> {
    const current = await prisma.timeBlock.findUnique({ where: { id } });
    if (!current) throw timeBlockNotFound();

    const startsAt = input.startsAt ? new Date(input.startsAt) : current.startsAt;
    const endsAt = input.endsAt ? new Date(input.endsAt) : current.endsAt;
    if (endsAt <= startsAt) {
      throw validationError([{ path: 'endsAt', message: 'O fim precisa ser depois do início' }]);
    }
    if (endsAt.getTime() - startsAt.getTime() > MAX_BLOCK_MS) {
      throw validationError([{ path: 'endsAt', message: 'Bloqueio de no máximo 1 ano' }]);
    }

    try {
      const b = await prisma.timeBlock.update({
        where: { id },
        data: {
          startsAt,
          endsAt,
          ...(input.barberId !== undefined && { barberId: input.barberId }),
          ...(input.reason !== undefined && { reason: input.reason }),
        },
      });
      return await withOverlap(b);
    } catch (err) {
      if (isNotFound(err)) throw timeBlockNotFound();
      if (isForeignKeyViolation(err)) throw barberNotFoundForBlock();
      throw err;
    }
  }

  async function remove(id: string): Promise<void> {
    try {
      await prisma.timeBlock.delete({ where: { id } });
    } catch (err) {
      if (isNotFound(err)) throw timeBlockNotFound();
      throw err;
    }
  }

  /**
   * Barber area: only his own block. A shop-wide block or another barber's one looks the same
   * as one that does not exist.
   */
  async function removeForBarber(id: string, barberId: string): Promise<void> {
    const res = await prisma.timeBlock.deleteMany({ where: { id, barberId } });
    if (res.count === 0) throw timeBlockNotFound();
  }

  return { list, create, update, remove, removeForBarber };
}

export type TimeBlocksService = ReturnType<typeof createTimeBlocksService>;
