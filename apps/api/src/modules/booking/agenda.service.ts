/**
 * The shop's side of the appointments: the agenda with the client's data, and the result the
 * shop records after the appointment (seção 4.2: completed | no_show). Every status change
 * writes an `appointment_events` row.
 *
 * The scope is explicit: a barber route passes `{ barberId }` (his own agenda; another barber's
 * appointment looks the same as one that does not exist) and the owner panel (item 1.13)
 * passes 'all'. There is no default, so a route cannot widen it by forgetting an argument.
 */
import type { AgendaAppointment, AppointmentStatus, ShopResultStatus } from '@seorafa/shared';
import type { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../lib/app-error';
import type { PrismaClient } from '../../lib/prisma';
import { appointmentNotFound } from './appointments.service';
import { CANCELLABLE_STATUSES, canShopMark, hasStarted, isCancellableStatus } from './rules';

export interface AgendaDeps {
  prisma: PrismaClient;
  now: () => Date;
}

export type AgendaScope = { barberId: string } | 'all';

const include = {
  barber: { select: { id: true, name: true } },
  client: { select: { id: true, name: true, phone: true } },
} satisfies Prisma.AppointmentInclude;
type Row = Prisma.AppointmentGetPayload<{ include: typeof include }>;

const toDto = (a: Row): AgendaAppointment => ({
  id: a.id,
  barber: a.barber,
  client: a.client,
  service: { id: a.serviceId, name: a.serviceName },
  priceCents: a.priceCents,
  durationMin: a.durationMin,
  startsAt: a.startsAt.toISOString(),
  endsAt: a.endsAt.toISOString(),
  status: a.status,
  note: a.clientNote,
  cancelledAt: a.cancelledAt?.toISOString() ?? null,
});

const scopeWhere = (scope: AgendaScope) => (scope === 'all' ? {} : { barberId: scope.barberId });

const invalidTransition = () =>
  new AppError(
    'INVALID_STATUS_TRANSITION',
    409,
    'Não é possível marcar este agendamento com esse status',
  );

const notCancellable = () =>
  new AppError('NOT_CANCELLABLE', 409, 'Este agendamento não pode mais ser cancelado');

export function createAgendaService({ prisma, now }: AgendaDeps) {
  /** Every appointment intersecting [from, to), cancelled ones included, soonest first. */
  async function list(
    scope: AgendaScope,
    q: { from: string; to: string; status?: AppointmentStatus },
  ): Promise<AgendaAppointment[]> {
    const rows = await prisma.appointment.findMany({
      where: {
        ...scopeWhere(scope),
        startsAt: { lt: new Date(q.to) },
        endsAt: { gt: new Date(q.from) },
        ...(q.status && { status: q.status }),
      },
      include,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toDto);
  }

  async function setStatus(
    scope: AgendaScope,
    id: string,
    status: ShopResultStatus,
    actorId: string,
  ): Promise<AgendaAppointment> {
    const current = await prisma.appointment.findFirst({ where: { id, ...scopeWhere(scope) } });
    if (!current) throw appointmentNotFound();
    if (!canShopMark(current.status, status)) throw invalidTransition();
    if (!hasStarted(current, now())) {
      throw new AppError(
        'APPOINTMENT_NOT_STARTED',
        409,
        'Só é possível marcar depois do horário de início',
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Conditional on the status read above: a concurrent change (e.g. the client
      // cancelling) wins cleanly instead of being overwritten.
      const res = await tx.appointment.updateMany({
        where: { id, status: current.status },
        data: { status },
      });
      if (res.count === 0) throw invalidTransition();
      await tx.appointmentEvent.create({
        data: { appointmentId: id, fromStatus: current.status, toStatus: status, actorId },
      });
      return tx.appointment.findUniqueOrThrow({ where: { id }, include });
    });
    return toDto(updated);
  }

  /**
   * The shop cancels (seção 4.2: → cancelled_by_shop): no 24h rule, but only appointments
   * still pending/confirmed. The slot is freed at once (the exclusion constraint ignores
   * cancelled rows).
   */
  async function cancelByShop(
    scope: AgendaScope,
    id: string,
    actorId: string,
  ): Promise<AgendaAppointment> {
    const current = await prisma.appointment.findFirst({ where: { id, ...scopeWhere(scope) } });
    if (!current) throw appointmentNotFound();
    if (!isCancellableStatus(current.status)) throw notCancellable();

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.appointment.updateMany({
        where: { id, status: { in: [...CANCELLABLE_STATUSES] } },
        data: { status: 'cancelled_by_shop', cancelledAt: now(), cancelledBy: actorId },
      });
      if (res.count === 0) throw notCancellable();
      await tx.appointmentEvent.create({
        data: {
          appointmentId: id,
          fromStatus: current.status,
          toStatus: 'cancelled_by_shop',
          actorId,
        },
      });
      return tx.appointment.findUniqueOrThrow({ where: { id }, include });
    });
    return toDto(updated);
  }

  return { list, setStatus, cancelByShop };
}

export type AgendaService = ReturnType<typeof createAgendaService>;
