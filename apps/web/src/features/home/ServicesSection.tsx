import { Link } from 'react-router';
import { Clock } from 'lucide-react';
import { Button, Card, CardTitle, Skeleton, SkeletonText, buttonClasses } from '@/components/ui';
import { formatDuration, formatPrice, whatsappUrl } from '@/lib/format';
import { usePublicServices } from '@/lib/public-api';
import { SECTION_ANCHORS } from '@/features/site/nav';
import { SectionHeading } from './SectionHeading';

export function ServicesSection({ phoneE164 }: { phoneE164: string }) {
  const services = usePublicServices();

  return (
    <section
      id={SECTION_ANCHORS.services.id}
      aria-labelledby="services-title"
      className="anchor-section py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="services-title" eyebrow="Serviços">
          Serviços e preços
        </SectionHeading>

        {services.isPending && (
          <div aria-busy="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <span className="sr-only">Carregando serviços…</span>
            {[0, 1, 2].map((i) => (
              <Card key={i} className="flex flex-col gap-3">
                <Skeleton className="h-6 w-1/2" />
                <SkeletonText lines={2} />
              </Card>
            ))}
          </div>
        )}

        {services.isError && (
          <div className="flex flex-col items-center gap-3 text-center">
            <p className="text-muted">Não foi possível carregar os serviços.</p>
            <Button variant="secondary" size="sm" onClick={() => void services.refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}

        {services.isSuccess && services.data.length === 0 && (
          <div className="flex flex-col items-center gap-3 text-center">
            <p className="text-muted">A lista de serviços e preços aparece aqui em breve.</p>
            <a
              href={whatsappUrl(phoneE164)}
              target="_blank"
              rel="noopener"
              className={buttonClasses({ variant: 'secondary', size: 'sm' })}
            >
              Perguntar pelo WhatsApp
            </a>
          </div>
        )}

        {services.isSuccess && services.data.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.data.map((s) => (
              <li key={s.id}>
                <Card className="flex h-full flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <CardTitle>{s.name}</CardTitle>
                    <p className="shrink-0 text-lg font-semibold text-text">
                      {formatPrice(s.priceCents)}
                    </p>
                  </div>
                  {s.description && <p className="text-sm text-muted">{s.description}</p>}
                  <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                    <p className="flex items-center gap-1.5 text-sm text-muted">
                      <Clock aria-hidden="true" className="size-4" />
                      {formatDuration(s.durationMin)}
                    </p>
                    <Link
                      to={`/agendar?service=${s.id}`}
                      className={buttonClasses({ size: 'sm', variant: 'secondary' })}
                      aria-label={`Agendar ${s.name}`}
                    >
                      Agendar
                    </Link>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
