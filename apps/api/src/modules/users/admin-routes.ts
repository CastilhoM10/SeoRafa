/**
 * Owner panel — users (seção 9.5). Mounted under /api/admin, behind requireRole('owner').
 *
 *   GET /users?search=&page=&pageSize=   name or e-mail contains `search` (case-insensitive)
 */
import type { FastifyInstance } from 'fastify';
import { adminUserSearchQuerySchema } from '@seorafa/shared';
import { parseOrThrow } from '../../lib/validation';
import type { UsersService } from './service';

export function usersAdminRoutes(app: FastifyInstance, users: UsersService): void {
  app.get('/users', async (req) =>
    users.search(parseOrThrow(adminUserSearchQuerySchema, req.query)),
  );
}
