import type { AppointmentStatus } from '@seorafa/shared';
import { Badge, type BadgeTone } from '@/components/ui';

const LABELS: Record<AppointmentStatus, [string, BadgeTone]> = {
  pending: ['Pendente', 'warning'],
  confirmed: ['Confirmado', 'gold'],
  completed: ['Concluído', 'success'],
  no_show: ['Não compareceu', 'danger'],
  cancelled_by_client: ['Cancelado por você', 'neutral'],
  cancelled_by_shop: ['Cancelado pela barbearia', 'neutral'],
};

/** `viewer`: the client reads "Cancelado por você"; the shop reads "Cancelado pelo cliente". */
export function AppointmentStatusBadge({
  status,
  viewer = 'client',
}: {
  status: AppointmentStatus;
  viewer?: 'client' | 'shop';
}) {
  const [label, tone] = LABELS[status];
  return (
    <Badge tone={tone}>
      {status === 'cancelled_by_client' && viewer === 'shop' ? 'Cancelado pelo cliente' : label}
    </Badge>
  );
}
