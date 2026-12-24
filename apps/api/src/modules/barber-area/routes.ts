/**
 * Barber area (seção 9.4). Mounted under /api/barber, behind requireRole('barber') and the
 * hook that resolves the caller's own barber record (`req.barberId`). Every route acts on that
 * record only: the barber id never comes from the request.
 *
 *   GET    /profile                         my barber profile
 *   PATCH  /profile                         { photoUrl } (the photo is mine to change)
 *   GET    /appointments?from&to            my agenda, with the client's name and phone
 *   POST   /appointments/:id/status         { status: completed | no_show }
 *   GET    /blocks?from&to                  my one-off blocks + the whole-shop ones
 *   POST   /blocks                          201 + overlappingAppointments
 *   DELETE /blocks/:id                      mine only
 *   GET    /recurring-blocks                mine + the whole-shop ones
 *   POST   /recurring-blocks                201
 *   DELETE /recurring-blocks/:id            mine only
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  agendaQuerySchema,
  appointmentStatusUpdateSchema,
  barberRecurringBlockCreateSchema,
  barberSelfUpdateSchema,
  barberTimeBlockCreateSchema,
  barberTimeBlockListQuerySchema,
} from '@seorafa/shared';
import { AppError } from '../../lib/app-error';
import { idParam } from '../../lib/params';
import { parseOrThrow } from '../../lib/validation';
import { requireAuth, requireRole } from '../../plugins/auth';
import type { AgendaService } from '../booking/agenda.service';
import { appointmentNotFound } from '../booking/appointments.service';
import {
  recurringBlockNotFound,
  type RecurringBlocksService,
} from '../schedule/recurring-blocks.service';
import { timeBlockNotFound, type TimeBlocksService } from '../schedule/time-blocks.service';
import type { BarberSelfService } from './self.service';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by the barber-area hook: the caller's own barber record. */
    barberId: string | null;
  }
}

export interface BarberAreaDeps {
  self: BarberSelfService;
  agenda: AgendaService;
  timeBlocks: TimeBlocksService;
  recurringBlocks: RecurringBlocksService;
}

function myBarberId(req: FastifyRequest): string {
  if (!req.barberId) throw new AppError('FORBIDDEN', 403, 'Você não tem permissão para isso');
  return req.barberId;
}

/** Registers the guard on the whole scope, then the routes. */
export function barberAreaRoutes(
  app: FastifyInstance,
  { self, agenda, timeBlocks, recurringBlocks }: BarberAreaDeps,
): void {
  app.decorateRequest('barberId', null);
  app.addHook('preHandler', requireRole('barber'));
  app.addHook('preHandler', async (req) => {
    req.barberId = await self.resolve(requireAuth(req).user.id);
  });

  // profile
  app.get('/profile', async (req) => self.getProfile(myBarberId(req)));
  app.patch('/profile', async (req) =>
    self.updateProfile(myBarberId(req), parseOrThrow(barberSelfUpdateSchema, req.body)),
  );

  // agenda
  app.get('/appointments', async (req) => ({
    items: await agenda.list(
      { barberId: myBarberId(req) },
      parseOrThrow(agendaQuerySchema, req.query),
    ),
  }));
  app.post('/appointments/:id/status', async (req) => {
    const id = idParam(req.params, appointmentNotFound);
    const { status } = parseOrThrow(appointmentStatusUpdateSchema, req.body);
    return agenda.setStatus({ barberId: myBarberId(req) }, id, status, requireAuth(req).user.id);
  });

  // one-off blocks
  app.get('/blocks', async (req) => {
    const q = parseOrThrow(barberTimeBlockListQuerySchema, req.query);
    return { items: await timeBlocks.list({ ...q, barberId: myBarberId(req) }) };
  });
  app.post('/blocks', async (req, reply) => {
    const input = parseOrThrow(barberTimeBlockCreateSchema, req.body);
    const block = await timeBlocks.create(
      { ...input, barberId: myBarberId(req) },
      requireAuth(req).user.id,
    );
    return reply.status(201).send(block);
  });
  app.delete('/blocks/:id', async (req, reply) => {
    await timeBlocks.removeForBarber(idParam(req.params, timeBlockNotFound), myBarberId(req));
    return reply.status(204).send();
  });

  // recurring blocks
  app.get('/recurring-blocks', async (req) => ({
    items: await recurringBlocks.list({ barberId: myBarberId(req) }),
  }));
  app.post('/recurring-blocks', async (req, reply) => {
    const input = parseOrThrow(barberRecurringBlockCreateSchema, req.body);
    const block = await recurringBlocks.create({ ...input, barberId: myBarberId(req) });
    return reply.status(201).send(block);
  });
  app.delete('/recurring-blocks/:id', async (req, reply) => {
    await recurringBlocks.removeForBarber(
      idParam(req.params, recurringBlockNotFound),
      myBarberId(req),
    );
    return reply.status(204).send();
  });
}
