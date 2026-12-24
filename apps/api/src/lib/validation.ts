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

/** 400 VALIDATION_ERROR for rules checked after merging a partial update with the stored row. */
export function validationError(details: { path: string; message: string }[]): AppError {
  return new AppError(
    'VALIDATION_ERROR',
    400,
    'Dados inválidos',
    details.map((d) => ({ path: [d.path], message: d.message })),
  );
}
