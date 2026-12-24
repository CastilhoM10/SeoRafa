/**
 * Owner panel — services (seção 9.5). Mounted under /api/admin, behind requireRole('owner').
 *
 *   GET    /services        all services, inactive included
 *   POST   /services        201 + service
 *   PATCH  /services/:id    partial update
 *   DELETE /services/:id    204 · 409 IN_USE when already booked (deactivate instead)
 */
import type { FastifyInstance } from 'fastify';
import { serviceCreateSchema, serviceUpdateSchema } from '@seorafa/shared';
import { idParam } from '../../lib/params';
import { parseOrThrow } from '../../lib/validation';
import { serviceNotFound, type ServicesService } from './service';

export function servicesAdminRoutes(app: FastifyInstance, services: ServicesService): void {
  app.get('/services', async () => ({ items: await services.list() }));

  app.post('/services', async (req, reply) => {
    const input = parseOrThrow(serviceCreateSchema, req.body);
    return reply.status(201).send(await services.create(input));
  });

  app.patch('/services/:id', async (req) => {
    const id = idParam(req.params, serviceNotFound);
    return services.update(id, parseOrThrow(serviceUpdateSchema, req.body));
  });

  app.delete('/services/:id', async (req, reply) => {
    await services.remove(idParam(req.params, serviceNotFound));
    return reply.status(204).send();
  });
}
