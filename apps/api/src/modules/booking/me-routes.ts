/**
 * The logged-in user's appointments (seção 9.3). Mounted under /api/me, behind `authenticate`
 * (any role: every user books for himself). Ownership is enforced in the service.
 *
 *   GET  /appointments?scope=upcoming|past&page&pageSize
 *   POST /appointments              { barberId, serviceId, startsAt, note? } → 201
 *                                   rate limit: RATE_LIMITS.booking per user
 *   POST /appointments/:id/cancel   the 24h rule
 *   GET  /appointments/:id/ics      the .ics file (text/calendar, attachment)
 */
import type { FastifyInstance } from 'fastify';
import { createAppointmentSchema, myAppointmentsQuerySchema } from '@seorafa/shared';
import { idParam } from '../../lib/params';
import { parseOrThrow } from '../../lib/validation';
import { requireAuth } from '../../plugins/auth';
import { perUserRateLimit } from '../../plugins/rate-limits';
import { appointmentNotFound, type AppointmentsService } from './appointments.service';
import type { CalendarService } from './calendar.service';

export function myAppointmentsRoutes(
  app: FastifyInstance,
  appointments: AppointmentsService,
  calendar: CalendarService,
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

  app.get('/appointments/:id/ics', async (req, reply) => {
    const { filename, body } = await calendar.icsForClient(
      requireAuth(req).user.id,
      idParam(req.params, appointmentNotFound),
    );
    return reply
      .header('content-type', 'text/calendar; charset=utf-8')
      .header('content-disposition', `attachment; filename="${filename}"`)
      .header('cache-control', 'no-store')
      .send(body);
  });
}
