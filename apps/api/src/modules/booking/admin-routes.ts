/**
 * Owner panel — the agenda (seção 9.5). Mounted under /api/admin, behind requireRole('owner'):
 * every barber's appointments, with the client's data.
 *
 *   GET  /appointments?from&to&barberId?&status?   at most 31 days, soonest first
 *   POST /appointments/:id/status                  { status: completed | no_show }
 *   POST /appointments/:id/cancel                  → cancelled_by_shop (no 24h rule)
 */
import type { FastifyInstance } from 'fastify';
import { adminAgendaQuerySchema, appointmentStatusUpdateSchema } from '@seorafa/shared';
import { idParam } from '../../lib/params';
import { parseOrThrow } from '../../lib/validation';
import { requireAuth } from '../../plugins/auth';
import type { AgendaService } from './agenda.service';
import { appointmentNotFound } from './appointments.service';

export function agendaAdminRoutes(app: FastifyInstance, agenda: AgendaService): void {
  app.get('/appointments', async (req) => {
    const { barberId, ...q } = parseOrThrow(adminAgendaQuerySchema, req.query);
    return { items: await agenda.list(barberId ? { barberId } : 'all', q) };
  });

  app.post('/appointments/:id/status', async (req) => {
    const id = idParam(req.params, appointmentNotFound);
    const { status } = parseOrThrow(appointmentStatusUpdateSchema, req.body);
    return agenda.setStatus('all', id, status, requireAuth(req).user.id);
  });

  app.post('/appointments/:id/cancel', async (req) =>
    agenda.cancelByShop('all', idParam(req.params, appointmentNotFound), requireAuth(req).user.id),
  );
}
