/**
 * Prisma known errors → domain errors. Lets services rely on the database constraints
 * (unique, foreign keys) instead of check-then-write, which races.
 */
import { Prisma } from '../generated/prisma/client';

const isKnown = (err: unknown, code: string): err is Prisma.PrismaClientKnownRequestError =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

/** Update/delete of a row that does not exist. */
export const isNotFound = (err: unknown) => isKnown(err, 'P2025');
/** Unique constraint. */
export const isUniqueViolation = (err: unknown) => isKnown(err, 'P2002');
/** Foreign key constraint (e.g. deleting a service that appointments still reference). */
export const isForeignKeyViolation = (err: unknown) => isKnown(err, 'P2003');

/**
 * Exclusion constraint (SQLSTATE 23P01), e.g. `appointments_no_overlap`. Prisma has no code of
 * its own for it: the Postgres error comes inside `meta.driverAdapterError.cause`.
 */
export function isExclusionViolation(err: unknown, constraint: string): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return false;
  const cause = (err.meta?.driverAdapterError as { cause?: { code?: unknown; message?: unknown } })
    ?.cause;
  return (
    cause?.code === '23P01' &&
    typeof cause.message === 'string' &&
    cause.message.includes(constraint)
  );
}
