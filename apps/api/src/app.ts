import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { Env } from './config/env';
import { registerErrorHandling } from './plugins/errors';
import { registerPrisma } from './plugins/prisma';
import { healthRoutes } from './modules/health/routes';

export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({
    trustProxy: env.TRUST_PROXY.length > 0 ? env.TRUST_PROXY : false,
    bodyLimit: 1024 * 1024, // 1 MB (multipart uploads get their own limit)
    logger: {
      level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
      redact: {
        paths: [
          'req.headers.cookie',
          'req.headers.authorization',
          'res.headers["set-cookie"]',
          '*.token',
          '*.accessToken',
          '*.refreshToken',
        ],
        censor: '[redacted]',
      },
      ...(env.NODE_ENV === 'development' && {
        transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss' } },
      }),
    },
  });

  registerErrorHandling(app);
  registerPrisma(app, env.DATABASE_URL);

  await app.register(helmet);
  await app.register(cors, { origin: [env.APP_URL], credentials: true });
  await app.register(cookie);
  await app.register(rateLimit, { global: true, max: 300, timeWindow: '1 minute' });

  await app.register(
    (api) => {
      healthRoutes(api);
    },
    { prefix: '/api' },
  );

  return app;
}
