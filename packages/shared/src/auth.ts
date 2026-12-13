import { z } from 'zod';
import { ROLES } from './enums';

/** GET /api/auth/me */
export const meResponseSchema = z.object({
  user: z.object({
    id: z.uuid(),
    email: z.email(),
    name: z.string(),
    avatarUrl: z.string().nullable(),
    roles: z.array(z.enum(ROLES)),
  }),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

/**
 * 401 codes the front must tell apart (seção 10.2 + ADR-008):
 * - TOKEN_EXPIRED    → call POST /api/auth/refresh once, then retry the request
 * - REFRESH_CONFLICT → another tab refreshed first: just retry the request
 * - anything else    → the user is logged out
 */
export const AUTH_ERROR_CODES = {
  unauthenticated: 'UNAUTHENTICATED',
  tokenExpired: 'TOKEN_EXPIRED',
  refreshConflict: 'REFRESH_CONFLICT',
  refreshReuse: 'REFRESH_REUSE',
} as const;
