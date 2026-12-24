/**
 * Owner panel — booking rules (seção 9.5). Mounted under /api/admin, behind requireRole('owner').
 *
 *   GET /settings   every rule, defaults filled in
 *   PUT /settings   any subset of the keys; unknown keys → 400
 */
import type { FastifyInstance } from 'fastify';
import { settingsUpdateSchema } from '@seorafa/shared';
import { parseOrThrow } from '../../lib/validation';
import type { SettingsService } from './settings.service';

export function settingsAdminRoutes(app: FastifyInstance, settings: SettingsService): void {
  app.get('/settings', () => settings.get());
  app.put('/settings', async (req) =>
    settings.update(parseOrThrow(settingsUpdateSchema, req.body)),
  );
}
