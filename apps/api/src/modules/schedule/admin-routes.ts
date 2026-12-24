/**
 * Owner panel — schedule exceptions (seção 9.5). Mounted under /api/admin,
 * behind requireRole('owner'). `barberId: null` = the whole shop.
 *
 *   GET    /blocks?from&to&barberId?      one-off blocks intersecting [from, to)
 *   POST   /blocks                         201 + overlappingAppointments
 *   PATCH  /blocks/:id                     + overlappingAppointments
 *   DELETE /blocks/:id
 *   GET    /recurring-blocks?barberId?
 *   POST   /recurring-blocks               201
 *   PATCH  /recurring-blocks/:id
 *   DELETE /recurring-blocks/:id
 *   GET    /closed-days?from&to            calendar days, YYYY-MM-DD
 *   POST   /closed-days                    201 + overlappingAppointments · 409 ALREADY_CLOSED
 *   PATCH  /closed-days/:date              { reason }
 *   DELETE /closed-days/:date
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  closedDayCreateSchema,
  closedDayListQuerySchema,
  closedDayUpdateSchema,
  dateOnlySchema,
  recurringBlockCreateSchema,
  recurringBlockListQuerySchema,
  recurringBlockUpdateSchema,
  timeBlockCreateSchema,
  timeBlockListQuerySchema,
  timeBlockUpdateSchema,
} from '@seorafa/shared';
import { idParam } from '../../lib/params';
import { parseOrThrow } from '../../lib/validation';
import { requireAuth } from '../../plugins/auth';
import { closedDayNotFound, type ClosedDaysService } from './closed-days.service';
import { recurringBlockNotFound, type RecurringBlocksService } from './recurring-blocks.service';
import { timeBlockNotFound, type TimeBlocksService } from './time-blocks.service';

export interface ScheduleAdminDeps {
  timeBlocks: TimeBlocksService;
  recurringBlocks: RecurringBlocksService;
  closedDays: ClosedDaysService;
}

const dateParams = z.object({ date: dateOnlySchema });
function dateParam(params: unknown): string {
  const res = dateParams.safeParse(params);
  if (!res.success) throw closedDayNotFound();
  return res.data.date;
}

export function scheduleAdminRoutes(
  app: FastifyInstance,
  { timeBlocks, recurringBlocks, closedDays }: ScheduleAdminDeps,
): void {
  // one-off blocks
  app.get('/blocks', async (req) => ({
    items: await timeBlocks.list(parseOrThrow(timeBlockListQuerySchema, req.query)),
  }));
  app.post('/blocks', async (req, reply) => {
    const input = parseOrThrow(timeBlockCreateSchema, req.body);
    return reply.status(201).send(await timeBlocks.create(input, requireAuth(req).user.id));
  });
  app.patch('/blocks/:id', async (req) =>
    timeBlocks.update(
      idParam(req.params, timeBlockNotFound),
      parseOrThrow(timeBlockUpdateSchema, req.body),
    ),
  );
  app.delete('/blocks/:id', async (req, reply) => {
    await timeBlocks.remove(idParam(req.params, timeBlockNotFound));
    return reply.status(204).send();
  });

  // recurring blocks
  app.get('/recurring-blocks', async (req) => ({
    items: await recurringBlocks.list(parseOrThrow(recurringBlockListQuerySchema, req.query)),
  }));
  app.post('/recurring-blocks', async (req, reply) => {
    const input = parseOrThrow(recurringBlockCreateSchema, req.body);
    return reply.status(201).send(await recurringBlocks.create(input));
  });
  app.patch('/recurring-blocks/:id', async (req) =>
    recurringBlocks.update(
      idParam(req.params, recurringBlockNotFound),
      parseOrThrow(recurringBlockUpdateSchema, req.body),
    ),
  );
  app.delete('/recurring-blocks/:id', async (req, reply) => {
    await recurringBlocks.remove(idParam(req.params, recurringBlockNotFound));
    return reply.status(204).send();
  });

  // closed days
  app.get('/closed-days', async (req) => ({
    items: await closedDays.list(parseOrThrow(closedDayListQuerySchema, req.query)),
  }));
  app.post('/closed-days', async (req, reply) => {
    const input = parseOrThrow(closedDayCreateSchema, req.body);
    return reply.status(201).send(await closedDays.create(input));
  });
  app.patch('/closed-days/:date', async (req) => {
    const date = dateParam(req.params);
    return closedDays.update(date, parseOrThrow(closedDayUpdateSchema, req.body).reason);
  });
  app.delete('/closed-days/:date', async (req, reply) => {
    await closedDays.remove(dateParam(req.params));
    return reply.status(204).send();
  });
}
