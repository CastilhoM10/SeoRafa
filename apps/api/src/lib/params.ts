import { z } from 'zod';
import type { AppError } from './app-error';

const idParams = z.object({ id: z.uuid() });

/** `:id` route param. A malformed id is just a resource that does not exist. */
export function idParam(params: unknown, notFound: () => AppError): string {
  const res = idParams.safeParse(params);
  if (!res.success) throw notFound();
  return res.data.id;
}
