/**
 * Dev-only showcase of the base components (item 1.15): http://localhost:5180/_ui
 * Not registered in production builds.
 */
import { useState, type ReactNode } from 'react';
import { CalendarPlus } from 'lucide-react';
import { APPOINTMENT_STATUSES } from '@seorafa/shared';
import {
  Badge,
  Button,
  Card,
  CardTitle,
  Input,
  Modal,
  Select,
  Skeleton,
  SkeletonText,
  Textarea,
  toast,
} from '@/components/ui';
import { AppointmentStatusBadge } from '@/features/booking/AppointmentStatusBadge';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-gold font-display text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function UiShowcasePage() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-12 px-4 py-10 sm:px-6">
      <h1 className="text-gold font-display text-4xl font-extrabold">Componentes</h1>

      <Section title="Botões">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Agendar</Button>
          <Button variant="secondary">Ver agenda</Button>
          <Button variant="ghost">Voltar</Button>
          <Button variant="danger">Cancelar agendamento</Button>
          <Button disabled>Desabilitado</Button>
          <Button
            loading={loading}
            onClick={() => {
              setLoading(true);
              setTimeout(() => setLoading(false), 1500);
            }}
          >
            Confirmar
          </Button>
          <Button size="sm" variant="secondary">
            <CalendarPlus aria-hidden="true" className="size-4" /> Google Agenda
          </Button>
          <Button size="lg">Agendar horário</Button>
        </div>
      </Section>

      <Section title="Formulário">
        <Card className="grid gap-4 sm:grid-cols-2">
          <Input label="Nome" placeholder="Seu nome" autoComplete="name" />
          <Input
            label="Telefone"
            optional
            type="tel"
            inputMode="tel"
            placeholder="(19) 99999-9999"
            hint="Para a barbearia falar com você, se precisar."
          />
          <Input label="E-mail" defaultValue="nao-e-email" error="Informe um e-mail válido" />
          <Select label="Serviço" placeholder="Selecione…" defaultValue="">
            <option value="corte">Corte · R$ 45,00</option>
            <option value="barba">Barba · R$ 35,00</option>
          </Select>
          <Textarea
            label="Observação"
            optional
            className="sm:col-span-2"
            placeholder="Ex.: degradê baixo"
          />
        </Card>
      </Section>

      <Section title="Cards e badges">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="flex flex-col gap-3">
            <CardTitle>Corte com Pardal</CardTitle>
            <p className="text-sm text-muted">Terça, 05/01 às 10:00 · 30 min · R$ 45,00</p>
            <AppointmentStatusBadge status="confirmed" />
          </Card>
          <Card className="flex flex-wrap content-start gap-2">
            {APPOINTMENT_STATUSES.map((s) => (
              <AppointmentStatusBadge key={s} status={s} viewer="shop" />
            ))}
            <Badge>Neutro</Badge>
          </Card>
        </div>
      </Section>

      <Section title="Carregando">
        <Card className="flex flex-col gap-4" aria-busy="true">
          <span className="sr-only">Carregando…</span>
          <Skeleton className="h-6 w-1/3" />
          <SkeletonText lines={3} />
        </Card>
      </Section>

      <Section title="Modal e toasts">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Abrir modal
          </Button>
          <Button variant="ghost" onClick={() => toast('Horários atualizados')}>
            Toast
          </Button>
          <Button
            variant="ghost"
            onClick={() =>
              toast.success('Agendamento confirmado', {
                description: 'Terça, 05/01 às 10:00 com Pardal',
              })
            }
          >
            Toast de sucesso
          </Button>
          <Button
            variant="ghost"
            onClick={() =>
              toast.error('Este horário não está mais disponível', {
                description: 'Escolha outro horário.',
              })
            }
          >
            Toast de erro
          </Button>
        </div>
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Cancelar agendamento?"
          description="Corte com Pardal · terça, 05/01 às 10:00"
          size="sm"
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Manter
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setOpen(false);
                  toast.success('Agendamento cancelado');
                }}
              >
                Cancelar agendamento
              </Button>
            </>
          }
        >
          <p className="text-sm text-muted">O horário fica livre para outra pessoa.</p>
        </Modal>
      </Section>
    </div>
  );
}
