/**
 * Owner panel — barbers (seção 9.5). Mounted under /api/admin, behind requireRole('owner').
 *
 *   GET    /barbers                    all barbers, inactive included
 *   GET    /barbers/:id
 *   POST   /barbers                    201 · slug generated from the name when omitted
 *   PATCH  /barbers/:id
 *   DELETE /barbers/:id                204 · 409 IN_USE when already booked
 *   PUT    /barbers/:id/services       { serviceIds }       replaces the set
 *   PUT    /barbers/:id/working-hours  { hours }            replaces the week
 *   PUT    /barbers/:id/user           { userId | null }    links/unlinks the Google account
 */
import type { FastifyInstance } from 'fastify';
import {
  barberCreateSchema,
  barberServicesInputSchema,
  barberUpdateSchema,
  barberUserInputSchema,
  workingHoursInputSchema,
} from '@seorafa/shared';
import { idParam } from '../../lib/params';
import { parseOrThrow } from '../../lib/validation';
import { barberNotFound, type BarbersService } from './service';

export function barbersAdminRoutes(app: FastifyInstance, barbers: BarbersService): void {
  const id = (params: unknown) => idParam(params, barberNotFound);

  app.get('/barbers', async () => ({ items: await barbers.list() }));

  app.get('/barbers/:id', async (req) => barbers.get(id(req.params)));

  app.post('/barbers', async (req, reply) => {
    const input = parseOrThrow(barberCreateSchema, req.body);
    return reply.status(201).send(await barbers.create(input));
  });

  app.patch('/barbers/:id', async (req) =>
    barbers.update(id(req.params), parseOrThrow(barberUpdateSchema, req.body)),
  );

  app.delete('/barbers/:id', async (req, reply) => {
    await barbers.remove(id(req.params));
    return reply.status(204).send();
  });

  app.put('/barbers/:id/services', async (req) => {
    const { serviceIds } = parseOrThrow(barberServicesInputSchema, req.body);
    return barbers.setServices(id(req.params), serviceIds);
  });

  app.put('/barbers/:id/working-hours', async (req) => {
    const { hours } = parseOrThrow(workingHoursInputSchema, req.body);
    return barbers.setWorkingHours(id(req.params), hours);
  });

  app.put('/barbers/:id/user', async (req) => {
    const { userId } = parseOrThrow(barberUserInputSchema, req.body);
    return barbers.linkUser(id(req.params), userId);
  });
}
