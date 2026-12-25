import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { Env } from './config/env';
import { registerErrorHandling } from './plugins/errors';
import { registerPrisma } from './plugins/prisma';
import { healthRoutes } from './modules/health/routes';
import { authRoutes } from './modules/auth/routes';
import { sessionRoutes } from './modules/auth/session-routes';
import { authenticate, registerAuth, requireRole } from './plugins/auth';
import { registerOriginCheck } from './plugins/origin-check';
import { RATE_LIMITS } from './plugins/rate-limits';
import { createAuthService } from './modules/auth/service';
import { createGoogleOAuthClient, type GoogleOAuthClient } from './modules/auth/google';
import { createIdTokenVerifier, type IdTokenVerifier } from './modules/auth/id-token';
import { createSessionService, type SessionService } from './modules/security/sessions.service';
import { createServicesService } from './modules/services/service';
import { servicesAdminRoutes } from './modules/services/admin-routes';
import { createBarbersService } from './modules/barbers/service';
import { barbersAdminRoutes } from './modules/barbers/admin-routes';
import { createUsersService } from './modules/users/service';
import { usersAdminRoutes } from './modules/users/admin-routes';
import { createTimeBlocksService } from './modules/schedule/time-blocks.service';
import { createRecurringBlocksService } from './modules/schedule/recurring-blocks.service';
import { createClosedDaysService } from './modules/schedule/closed-days.service';
import { scheduleAdminRoutes } from './modules/schedule/admin-routes';
import { createSettingsService } from './modules/content/settings.service';
import { settingsAdminRoutes } from './modules/content/admin-routes';
import { createContentService } from './modules/content/content.service';
import { createAvailabilityService } from './modules/booking/availability.service';
import { createPublicScheduleService } from './modules/booking/public-schedule.service';
import { publicRoutes } from './modules/public/routes';
import { createAppointmentsService } from './modules/booking/appointments.service';
import { myAppointmentsRoutes } from './modules/booking/me-routes';
import { createAgendaService } from './modules/booking/agenda.service';
import { createCalendarService } from './modules/booking/calendar.service';
import { agendaAdminRoutes } from './modules/booking/admin-routes';
import { createBarberSelfService } from './modules/barber-area/self.service';
import { barberAreaRoutes } from './modules/barber-area/routes';

declare module 'fastify' {
  interface FastifyInstance {
    sessions: SessionService;
  }
}

/** Test seams: replace external services (Google) and the clock. */
export interface AppOverrides {
  google?: GoogleOAuthClient | null;
  verifyIdToken?: IdTokenVerifier;
  now?: () => Date;
  /** Sees every route as it is registered (tests that sweep all routes). */
  onRoute?: (route: { method: string | string[]; url: string }) => void;
}

function defaultGoogleClient(env: Env): GoogleOAuthClient | null {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI } = env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REDIRECT_URI) return null;
  return createGoogleOAuthClient({
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    redirectUri: GOOGLE_REDIRECT_URI,
  });
}

export async function buildApp(env: Env, overrides: AppOverrides = {}): Promise<FastifyInstance> {
  const app = Fastify({
    trustProxy: env.TRUST_PROXY.length > 0 ? env.TRUST_PROXY : false,
    bodyLimit: 1024 * 1024, // 1 MB (multipart uploads get their own limit)
    logger: {
      level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
      redact: {
        paths: [
          'req.headers.cookie',
          'req.headers.authorization',
          'res.headers["set-cookie"]',
          '*.token',
          '*.accessToken',
          '*.refreshToken',
        ],
        censor: '[redacted]',
      },
      serializers: {
        // OAuth callbacks carry the authorization code in the query string: keep it out of logs.
        req: (req: { method: string; url: string; ip: string }) => ({
          method: req.method,
          url: req.url.startsWith('/api/auth/') ? req.url.split('?')[0] : req.url,
          remoteAddress: req.ip,
        }),
      },
      ...(env.NODE_ENV === 'development' && {
        transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss' } },
      }),
    },
  });

  if (overrides.onRoute) {
    const onRoute = overrides.onRoute;
    app.addHook('onRoute', (r) => onRoute({ method: r.method, url: r.url }));
  }
  registerErrorHandling(app);
  registerPrisma(app, env.DATABASE_URL);
  registerAuth(app);

  const now = overrides.now ?? (() => new Date());
  const sessions = createSessionService({
    prisma: app.prisma,
    config: { accessTtlMin: env.ACCESS_TTL_MIN, refreshTtlDays: env.REFRESH_TTL_DAYS },
    now,
  });
  app.decorate('sessions', sessions);

  const google = overrides.google === undefined ? defaultGoogleClient(env) : overrides.google;
  const verifyIdToken =
    overrides.verifyIdToken ?? createIdTokenVerifier({ clientId: env.GOOGLE_CLIENT_ID ?? '' });
  const auth = createAuthService({
    prisma: app.prisma,
    sessions,
    superadminEmails: env.SUPERADMIN_EMAILS,
    now,
  });

  // Domain services, created once and shared by the public, barber and admin routes.
  const prisma = app.prisma;
  const timeZone = env.TZ_BUSINESS;
  const settings = createSettingsService({ prisma });
  const services = createServicesService({ prisma });
  const barbers = createBarbersService({ prisma });
  const content = createContentService({
    prisma,
    onInvalid: (key) => app.log.warn({ key }, 'site_content key invalid or missing: using default'),
  });
  const availability = createAvailabilityService({ prisma, settings, timeZone, now });
  const schedule = createPublicScheduleService({ prisma, timeZone });
  const appointments = createAppointmentsService({ prisma, availability, settings, timeZone, now });
  const agenda = createAgendaService({ prisma, now });
  const calendar = createCalendarService({ prisma, content, appUrl: env.APP_URL, timeZone, now });
  const timeBlocks = createTimeBlocksService({ prisma });
  const recurringBlocks = createRecurringBlocksService({ prisma });

  await app.register(helmet);
  await app.register(cors, { origin: [env.APP_URL], credentials: true });
  await app.register(cookie);
  await app.register(rateLimit, { global: true, ...RATE_LIMITS.global });
  registerOriginCheck(app, env.APP_URL);

  await app.register(
    (api) => {
      healthRoutes(api);
      authRoutes(api, { env, google, verifyIdToken, auth });
      sessionRoutes(api, { cookieSecure: env.COOKIE_SECURE });
      publicRoutes(api, { content, services, barbers, availability, schedule });

      // The logged-in user's own data (any role).
      void api.register(
        (me, _opts, done) => {
          me.addHook('preHandler', authenticate);
          myAppointmentsRoutes(me, appointments, calendar);
          done();
        },
        { prefix: '/me' },
      );

      // Barber area: the caller's own barber record only (guard + resolver inside).
      void api.register(
        (barber, _opts, done) => {
          barberAreaRoutes(barber, {
            self: createBarberSelfService({ prisma }),
            agenda,
            timeBlocks,
            recurringBlocks,
          });
          done();
        },
        { prefix: '/barber' },
      );

      // Owner panel. The guard is on the whole scope: no admin route can forget it.
      void api.register(
        (admin, _opts, done) => {
          admin.addHook('preHandler', requireRole('owner'));
          servicesAdminRoutes(admin, services);
          barbersAdminRoutes(admin, barbers);
          usersAdminRoutes(admin, createUsersService({ prisma }));
          scheduleAdminRoutes(admin, {
            timeBlocks,
            recurringBlocks,
            closedDays: createClosedDaysService({ prisma, timeZone }),
          });
          settingsAdminRoutes(admin, settings);
          agendaAdminRoutes(admin, agenda);
          done();
        },
        { prefix: '/admin' },
      );
    },
    { prefix: '/api' },
  );

  return app;
}
