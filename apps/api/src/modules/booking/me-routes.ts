/**
 * The logged-in user's appointments (seção 9.3). Mounted under /api/me, behind `authenticate`
 * (any role: every user books for himself). Ownership is enforced in the service.
 *
 *   GET  /appointments?scope=upcoming|past&page&pageSize
 *   POST /appointments              { barberId, serviceId, startsAt, note? } → 201
 *                                   rate limit: RATE_LIMITS.booking per user
 *   POST /appointments/:id/cancel   the 24h rule
 */
import type { FastifyInstance } from 'fastify';
import { createAppointmentSchema, myAppointmentsQuerySchema } from '@seorafa/shared';
import { idParam } from '../../lib/params';
import { parseOrThrow } from '../../lib/validation';
import { requireAuth } from '../../plugins/auth';
import { perUserRateLimit } from '../../plugins/rate-limits';
import { appointmentNotFound, type AppointmentsService } from './appointments.service';

export function myAppointmentsRoutes(
  app: FastifyInstance,
  appointments: AppointmentsService,
): void {
  app.get('/appointments', async (req) =>
    appointments.listMine(
      requireAuth(req).user.id,
      parseOrThrow(myAppointmentsQuerySchema, req.query),
    ),
  );

  app.post(
    '/appointments',
    { preHandler: perUserRateLimit(app, 'booking') },
    async (req, reply) => {
      const input = parseOrThrow(createAppointmentSchema, req.body);
      return reply.status(201).send(await appointments.create(requireAuth(req).user.id, input));
    },
  );

  app.post('/appointments/:id/cancel', async (req) =>
    appointments.cancel(requireAuth(req).user.id, idParam(req.params, appointmentNotFound)),
  );
}
