import type { FastifyError, FastifyInstance } from 'fastify';
import type { ApiError, ApiErrorDetail } from '@seorafa/shared';
import { AppError } from '../lib/app-error';

function body(code: string, message: string, details?: ApiErrorDetail[]): ApiError {
  return { error: { code, message, ...(details && { details }) } };
}

export function registerErrorHandling(app: FastifyInstance): void {
  app.setNotFoundHandler((_req, reply) => {
    void reply.status(404).send(body('NOT_FOUND', 'Recurso não encontrado'));
  });

  app.setErrorHandler((err: FastifyError, req, reply) => {
    if (err instanceof AppError) {
      return reply.status(err.statusCode).send(body(err.code, err.message, err.details));
    }

    const status = err.statusCode ?? 500;
    if (status === 429) {
      return reply.status(429).send(body('RATE_LIMITED', 'Muitas requisições, tente mais tarde'));
    }
    if (status < 500) {
      return reply.status(status).send(body(err.code ?? 'BAD_REQUEST', err.message));
    }

    // Never leak internals (stack, SQL, etc.) to the client
    req.log.error({ err }, 'unhandled error');
    return reply.status(500).send(body('INTERNAL_ERROR', 'Erro interno'));
  });
}
