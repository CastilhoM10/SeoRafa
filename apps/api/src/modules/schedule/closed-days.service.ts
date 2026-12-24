/**
 * Closed days (holidays, shop closed): no slot at all on that calendar day in TZ_BUSINESS
 * (seção 4.3, passo 1). Appointments already booked that day are NOT cancelled; the create
 * answer says how many there are.
 */
import type { z } from 'zod';
import type {
  AdminClosedDay,
  ClosedDayResult,
  closedDayCreateSchema,
  closedDayListQuerySchema,
} from '@seorafa/shared';
import { AppError } from '../../lib/app-error';
import type { PrismaClient } from '../../lib/prisma';
import { isNotFound, isUniqueViolation } from '../../lib/prisma-errors';
import { dateOnly, formatDateOnly, zonedDayRange } from '../../lib/time';
import { countOverlappingAppointments } from './overlap';

export interface ClosedDaysDeps {
  prisma: PrismaClient;
  /** TZ_BUSINESS */
  timeZone: string;
}

export const closedDayNotFound = () => new AppError('NOT_FOUND', 404, 'Dia fechado não encontrado');

const toDto = (d: { date: Date; reason: string | null }): AdminClosedDay => ({
  date: formatDateOnly(d.date),
  reason: d.reason,
});

export function createClosedDaysService({ prisma, timeZone }: ClosedDaysDeps) {
  async function list(q: z.output<typeof closedDayListQuerySchema>): Promise<AdminClosedDay[]> {
    const rows = await prisma.closedDay.findMany({
      where: {
        date: {
          ...(q.from && { gte: dateOnly(q.from) }),
          ...(q.to && { lte: dateOnly(q.to) }),
        },
      },
      orderBy: { date: 'asc' },
    });
    return rows.map(toDto);
  }

  async function create(input: z.output<typeof closedDayCreateSchema>): Promise<ClosedDayResult> {
    try {
      const d = await prisma.closedDay.create({
        data: { date: dateOnly(input.date), reason: input.reason },
      });
      const { start, end } = zonedDayRange(input.date, timeZone);
      return {
        ...toDto(d),
        overlappingAppointments: await countOverlappingAppointments(prisma, null, start, end),
      };
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new AppError('ALREADY_CLOSED', 409, 'Este dia já está marcado como fechado');
      }
      throw err;
    }
  }

  async function update(date: string, reason: string | null): Promise<AdminClosedDay> {
    try {
      return toDto(
        await prisma.closedDay.update({ where: { date: dateOnly(date) }, data: { reason } }),
      );
    } catch (err) {
      if (isNotFound(err)) throw closedDayNotFound();
      throw err;
    }
  }

  async function remove(date: string): Promise<void> {
    try {
      await prisma.closedDay.delete({ where: { date: dateOnly(date) } });
    } catch (err) {
      if (isNotFound(err)) throw closedDayNotFound();
      throw err;
    }
  }

  return { list, create, update, remove };
}

export type ClosedDaysService = ReturnType<typeof createClosedDaysService>;
