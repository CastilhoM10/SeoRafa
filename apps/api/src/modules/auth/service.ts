/**
 * Google login → local user + session (seção 10.1, passos 4–5).
 */
import { Prisma } from '../../generated/prisma/client';
import type { PrismaClient } from '../../lib/prisma';
import type { ClientMeta, IssuedTokens, SessionService } from '../security/sessions.service';
import type { GoogleIdentity } from './id-token';
import type { LoginErrorCode } from './return-to';

export class LoginError extends Error {
  constructor(
    public readonly reason: LoginErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'LoginError';
  }
}

export interface AuthDeps {
  prisma: PrismaClient;
  sessions: SessionService;
  /** Lower-cased allowlist (SUPERADMIN_EMAILS). The only way to become superadmin. */
  superadminEmails: readonly string[];
  now?: () => Date;
}

export function createAuthService({
  prisma,
  sessions,
  superadminEmails,
  now = () => new Date(),
}: AuthDeps) {
  async function loginWithGoogle(
    identity: GoogleIdentity,
    meta: ClientMeta,
  ): Promise<IssuedTokens> {
    const at = now();
    const isSuperadmin = superadminEmails.includes(identity.email.toLowerCase());

    let userId: string;
    try {
      userId = await prisma.$transaction(async (tx) => {
        const existing = await tx.user.findUnique({ where: { googleSub: identity.sub } });

        // Deleted accounts are anonymized (item 1.20); they cannot be resurrected by logging in.
        if (existing?.deletedAt) throw new LoginError('invalid', 'account was deleted');
        if (existing?.isBlocked) throw new LoginError('blocked', 'account is blocked');

        const user = existing
          ? await tx.user.update({
              where: { id: existing.id },
              // `name` is NOT overwritten: the client may have edited it in /minha-conta.
              data: { email: identity.email, avatarUrl: identity.picture, lastLoginAt: at },
            })
          : await tx.user.create({
              data: {
                googleSub: identity.sub,
                email: identity.email,
                name: identity.name,
                avatarUrl: identity.picture,
                lastLoginAt: at,
                roles: { create: [{ role: 'client' }] },
              },
            });

        // The allowlist is the source of truth, both ways.
        if (isSuperadmin) {
          await tx.userRole.upsert({
            where: { userId_role: { userId: user.id, role: 'superadmin' } },
            create: { userId: user.id, role: 'superadmin' },
            update: {},
          });
        } else {
          await tx.userRole.deleteMany({ where: { userId: user.id, role: 'superadmin' } });
        }
        return user.id;
      });
    } catch (err) {
      // e-mail already used by another account (different google_sub)
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new LoginError('invalid', 'e-mail belongs to another account');
      }
      throw err;
    }

    return sessions.create(userId, meta);
  }

  return { loginWithGoogle };
}

export type AuthService = ReturnType<typeof createAuthService>;
