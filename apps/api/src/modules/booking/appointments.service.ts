/**
 * The client's own appointments (seção 4.4 / 4.2).
 *
 * Create:
 *   1. input validated by the route (Zod)
 *   2. availability recalculated here — the front is never trusted (exact slot of the grid)
 *   3. per-client limit of upcoming active appointments, under a per-client advisory lock so
 *      two parallel requests cannot both pass the count
 *   4. insert in a transaction; `appointments_no_overlap` (exclusion constraint) settles races
 *      between different clients → 409 SLOT_TAKEN
 *   5. snapshot of service name, price and duration; an `appointment_events` row
 *
 * Cancel: only the owner, only pending/confirmed, only ≥ booking.cancel_min_hours before.
 */
import type { z } from 'zod';
import type {
  createAppointmentSchema,
  MyAppointment,
  MyAppointmentPage,
  myAppointmentsQuerySchema,
  Settings,
} from '@seorafa/shared';
import type { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../lib/app-error';
import type { PrismaClient } from '../../lib/prisma';
import { isExclusionViolation } from '../../lib/prisma-errors';
import { isSlotAvailable, localDate } from './availability';
import type { AvailabilityService } from './availability.service';
import { CANCELLABLE_STATUSES, canClientCancel, isCancellableStatus } from './rules';

export interface AppointmentsDeps {
  prisma: PrismaClient;
  availability: AvailabilityService;
  settings: { get(): Promise<Settings> };
  timeZone: string;
  now: () => Date;
}

export const appointmentNotFound = () =>
  new AppError('NOT_FOUND', 404, 'Agendamento não encontrado');
const slotTaken = () =>
  new AppError('SLOT_TAKEN', 409, 'Este horário não está mais disponível. Escolha outro.');

const include = { barber: { select: { id: true, name: true } } } as const;
type Row = Prisma.AppointmentGetPayload<{ include: typeof include }>;

export function createAppointmentsService(deps: AppointmentsDeps) {
  const { prisma, availability, settings, timeZone, now } = deps;

  function toDto(a: Row, cancelMinHours: number, at: Date): MyAppointment {
    return {
      id: a.id,
      barber: a.barber,
      service: { id: a.serviceId, name: a.serviceName },
      priceCents: a.priceCents,
      durationMin: a.durationMin,
      startsAt: a.startsAt.toISOString(),
      endsAt: a.endsAt.toISOString(),
      status: a.status,
      note: a.clientNote,
      cancelledAt: a.cancelledAt?.toISOString() ?? null,
      canCancel: canClientCancel(a, at, cancelMinHours),
    };
  }

  async function create(
    clientId: string,
    input: z.output<typeof createAppointmentSchema>,
  ): Promise<MyAppointment> {
    const startsAt = new Date(input.startsAt);
    const date = localDate(startsAt, timeZone);
    const { input: day, service } = await availability.loadInput(
      input.barberId,
      input.serviceId,
      date,
    );
    if (!isSlotAvailable(day, startsAt)) throw slotTaken();

    const rules = await settings.get();
    const at = now();
    const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);
    const status = rules['booking.auto_confirm'] ? 'confirmed' : 'pending';

    try {
      const created = await prisma.$transaction(async (tx) => {
        // Serialises this client's bookings until commit (released automatically).
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${clientId}::text, 0))`;

        const active = await tx.appointment.count({
          where: { clientId, status: { in: [...CANCELLABLE_STATUSES] }, startsAt: { gt: at } },
        });
        const max = rules['booking.max_active_per_client'];
        if (active >= max) {
          throw new AppError(
            'BOOKING_LIMIT',
            409,
            max === 1
              ? 'Você já tem um agendamento marcado. Cancele-o para marcar outro.'
              : `Você já tem ${max} agendamentos marcados. Cancele um para marcar outro.`,
          );
        }

        const a = await tx.appointment.create({
          data: {
            clientId,
            barberId: input.barberId,
            serviceId: service.id,
            serviceName: service.name,
            priceCents: service.priceCents,
            durationMin: service.durationMin,
            startsAt,
            endsAt,
            status,
            clientNote: input.note,
          },
          include,
        });
        await tx.appointmentEvent.create({
          data: { appointmentId: a.id, fromStatus: null, toStatus: status, actorId: clientId },
        });
        return a;
      });
      return toDto(created, rules['booking.cancel_min_hours'], at);
    } catch (err) {
      if (isExclusionViolation(err, 'appointments_no_overlap')) throw slotTaken();
      throw err;
    }
  }

  async function cancel(clientId: string, id: string): Promise<MyAppointment> {
    const rules = await settings.get();
    const minHours = rules['booking.cancel_min_hours'];
    const at = now();

    const current = await prisma.appointment.findFirst({ where: { id, clientId } });
    if (!current) throw appointmentNotFound(); // someone else's looks the same as none
    if (!isCancellableStatus(current.status)) {
      throw new AppError('NOT_CANCELLABLE', 409, 'Este agendamento não pode mais ser cancelado');
    }
    if (!canClientCancel(current, at, minHours)) {
      throw new AppError(
        'CANCEL_TOO_LATE',
        409,
        `O cancelamento só é possível até ${minHours}h antes do horário. Fale com a barbearia.`,
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Conditional: a concurrent status change (e.g. the shop cancelling) wins cleanly.
      const res = await tx.appointment.updateMany({
        where: { id, clientId, status: { in: [...CANCELLABLE_STATUSES] } },
        data: { status: 'cancelled_by_client', cancelledAt: at, cancelledBy: clientId },
      });
      if (res.count === 0) {
        throw new AppError('NOT_CANCELLABLE', 409, 'Este agendamento não pode mais ser cancelado');
      }
      await tx.appointmentEvent.create({
        data: {
          appointmentId: id,
          fromStatus: current.status,
          toStatus: 'cancelled_by_client',
          actorId: clientId,
        },
      });
      return tx.appointment.findUniqueOrThrow({ where: { id }, include });
    });
    return toDto(updated, minHours, at);
  }

  async function listMine(
    clientId: string,
    q: z.output<typeof myAppointmentsQuerySchema>,
  ): Promise<MyAppointmentPage> {
    const at = now();
    const upcoming = q.scope === 'upcoming';
    const where = { clientId, startsAt: upcoming ? { gte: at } : { lt: at } };
    const [rules, total, rows] = await Promise.all([
      settings.get(),
      prisma.appointment.count({ where }),
      prisma.appointment.findMany({
        where,
        include,
        orderBy: [{ startsAt: upcoming ? 'asc' : 'desc' }, { id: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return {
      items: rows.map((r) => toDto(r, rules['booking.cancel_min_hours'], at)),
      page: q.page,
      pageSize: q.pageSize,
      total,
    };
  }

  return { create, cancel, listMine };
}

export type AppointmentsService = ReturnType<typeof createAppointmentsService>;
