import { z } from 'zod';

/** Standard API error body: `{ "error": { "code": "SLOT_TAKEN", "message": "..." } }` */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
