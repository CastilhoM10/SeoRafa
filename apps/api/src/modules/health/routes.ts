import type { FastifyInstance } from 'fastify';
import type { HealthResponse } from '@seorafa/shared';

export function healthRoutes(app: FastifyInstance): void {
  app.get('/health', (): HealthResponse => ({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  }));
}
