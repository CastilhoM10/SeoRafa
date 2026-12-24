/**
 * Recurring blocks: the same weekly time range off, within a validity period
 * (seção 4.1: "Almoço não é fixo → bloqueio recorrente ou avulso"). `barberId: null` = shop.
 * Times are wall-clock "HH:MM" in TZ_BUSINESS; the availability calculation (item 1.9)
 * turns them into instants.
 */
import type { z } from 'zod';
import {
  recurringBlockIssues,
  type AdminRecurringBlock,
  type recurringBlockCreateSchema,
  type recurringBlockListQuerySchema,
  type recurringBlockUpdateSchema,
} from '@seorafa/shared';
import { AppError } from '../../lib/app-error';
import type { PrismaClient } from '../../lib/prisma';
import { isForeignKeyViolation, isNotFound } from '../../lib/prisma-errors';
import { dateOnly, formatDateOnly, formatTimeOfDay, timeOfDay } from '../../lib/time';
import { validationError } from '../../lib/validation';
import { barberNotFoundForBlock } from './time-blocks.service';

export interface RecurringBlocksDeps {
  prisma: PrismaClient;
}

export const recurringBlockNotFound = () =>
  new AppError('NOT_FOUND', 404, 'Bloqueio recorrente não encontrado');

type Row = {
  id: string;
  barberId: string | null;
  weekday: number;
  startTime: Date;
  endTime: Date;
  validFrom: Date;
  validUntil: Date | null;
  reason: string | null;
};

const toDto = (b: Row): AdminRecurringBlock => ({
  id: b.id,
  barberId: b.barberId,
  weekday: b.weekday,
  startTime: formatTimeOfDay(b.startTime),
  endTime: formatTimeOfDay(b.endTime),
  validFrom: formatDateOnly(b.validFrom),
  validUntil: b.validUntil ? formatDateOnly(b.validUntil) : null,
  reason: b.reason,
});

export function createRecurringBlocksService({ prisma }: RecurringBlocksDeps) {
  async function list(
    q: z.output<typeof recurringBlockListQuerySchema>,
  ): Promise<AdminRecurringBlock[]> {
    const rows = await prisma.recurringBlock.findMany({
      where: q.barberId ? { OR: [{ barberId: q.barberId }, { barberId: null }] } : {},
      orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toDto);
  }

  async function create(
    input: z.output<typeof recurringBlockCreateSchema>,
  ): Promise<AdminRecurringBlock> {
    try {
      const b = await prisma.recurringBlock.create({
        data: {
          barberId: input.barberId,
          weekday: input.weekday,
          startTime: timeOfDay(input.startTime),
          endTime: timeOfDay(input.endTime),
          validFrom: dateOnly(input.validFrom),
          validUntil: input.validUntil ? dateOnly(input.validUntil) : null,
          reason: input.reason,
        },
      });
      return toDto(b);
    } catch (err) {
      if (isForeignKeyViolation(err)) throw barberNotFoundForBlock();
      throw err;
    }
  }

  async function update(
    id: string,
    input: z.output<typeof recurringBlockUpdateSchema>,
  ): Promise<AdminRecurringBlock> {
    const row = await prisma.recurringBlock.findUnique({ where: { id } });
    if (!row) throw recurringBlockNotFound();

    const merged = { ...toDto(row), ...input };
    const issues = recurringBlockIssues(merged);
    if (issues.length > 0) throw validationError(issues);

    try {
      const b = await prisma.recurringBlock.update({
        where: { id },
        data: {
          barberId: merged.barberId,
          weekday: merged.weekday,
          startTime: timeOfDay(merged.startTime),
          endTime: timeOfDay(merged.endTime),
          validFrom: dateOnly(merged.validFrom),
          validUntil: merged.validUntil ? dateOnly(merged.validUntil) : null,
          reason: merged.reason,
        },
      });
      return toDto(b);
    } catch (err) {
      if (isNotFound(err)) throw recurringBlockNotFound();
      if (isForeignKeyViolation(err)) throw barberNotFoundForBlock();
      throw err;
    }
  }

  async function remove(id: string): Promise<void> {
    try {
      await prisma.recurringBlock.delete({ where: { id } });
    } catch (err) {
      if (isNotFound(err)) throw recurringBlockNotFound();
      throw err;
    }
  }

  /**
   * Barber area: only his own block. A shop-wide block or another barber's one looks the same
   * as one that does not exist.
   */
  async function removeForBarber(id: string, barberId: string): Promise<void> {
    const res = await prisma.recurringBlock.deleteMany({ where: { id, barberId } });
    if (res.count === 0) throw recurringBlockNotFound();
  }

  return { list, create, update, remove, removeForBarber };
}

export type RecurringBlocksService = ReturnType<typeof createRecurringBlocksService>;
