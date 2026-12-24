/**
 * Public API (seção 9.2) — no login. Rule of this file: every answer is built from an
 * explicit public DTO; never pass a database row through (seção 4.5, ADR-002).
 *
 *   GET /public/content
 *   GET /public/services
 *   GET /public/barbers
 *   GET /public/availability?barberId&serviceId&date
 *   GET /public/schedule?from&to&barberId?
 */
import type { FastifyInstance, FastifyReply } from 'fastify';
import {
  availabilityQuerySchema,
  publicScheduleQuerySchema,
  type AvailabilityResponse,
} from '@seorafa/shared';
import { parseOrThrow } from '../../lib/validation';
import type { BarbersService } from '../barbers/service';
import type { AvailabilityService } from '../booking/availability.service';
import type { PublicScheduleService } from '../booking/public-schedule.service';
import type { ContentService } from '../content/content.service';
import type { ServicesService } from '../services/service';

export interface PublicRoutesDeps {
  content: ContentService;
  services: ServicesService;
  barbers: BarbersService;
  availability: AvailabilityService;
  schedule: PublicScheduleService;
}

/** Catalog changes rarely: a short shared cache is fine. */
const cacheable = (reply: FastifyReply) => reply.header('Cache-Control', 'public, max-age=60');
/** Slots change with every booking. */
const live = (reply: FastifyReply) => reply.header('Cache-Control', 'no-store');

export function publicRoutes(app: FastifyInstance, deps: PublicRoutesDeps): void {
  app.get('/public/content', async (_req, reply) => {
    cacheable(reply);
    return deps.content.getPublic();
  });

  app.get('/public/services', async (_req, reply) => {
    cacheable(reply);
    return { items: await deps.services.listPublic() };
  });

  app.get('/public/barbers', async (_req, reply) => {
    cacheable(reply);
    return { items: await deps.barbers.listPublic() };
  });

  app.get('/public/availability', async (req, reply): Promise<AvailabilityResponse> => {
    live(reply);
    const q = parseOrThrow(availabilityQuerySchema, req.query);
    const slots = await deps.availability.forDay(q.barberId, q.serviceId, q.date);
    return {
      date: q.date,
      slots: slots.map((s) => ({
        startsAt: s.startsAt.toISOString(),
        endsAt: s.endsAt.toISOString(),
      })),
    };
  });

  app.get('/public/schedule', async (req, reply) => {
    live(reply);
    return deps.schedule.busy(parseOrThrow(publicScheduleQuerySchema, req.query));
  });
}
