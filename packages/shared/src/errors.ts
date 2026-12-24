import { z } from 'zod';

/**
 * Standard API error body: `{ "error": { "code": "SLOT_TAKEN", "message": "..." } }`.
 * Validation errors (400 VALIDATION_ERROR) also list the invalid fields, so forms can show them.
 */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z
      .array(z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() }))
      .optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
export type ApiErrorDetail = NonNullable<ApiError['error']['details']>[number];
