import type { z } from 'zod';
import { AppError } from './app-error';

/** Parses `data` or throws 400 VALIDATION_ERROR listing every invalid field. */
export function parseOrThrow<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const res = schema.safeParse(data);
  if (res.success) return res.data;
  throw new AppError(
    'VALIDATION_ERROR',
    400,
    'Dados inválidos',
    res.error.issues.map((i) => ({
      path: i.path.filter((p): p is string | number => typeof p !== 'symbol'),
      message: i.message,
    })),
  );
}
