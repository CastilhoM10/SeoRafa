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
