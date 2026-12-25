import { Link } from 'react-router';
import { ArrowRight, Clock } from 'lucide-react';
import { Button, Skeleton, buttonClasses } from '@/components/ui';
import { formatDuration, formatPrice, whatsappUrl } from '@/lib/format';
import { usePublicServices } from '@/lib/public-api';
import { SECTION_ANCHORS } from '@/features/site/nav';
import { SectionHeading } from './SectionHeading';

/** The shop's price board: name, dotted leader, price; duration and a booking link below. */
export function ServicesSection({ phoneE164 }: { phoneE164: string }) {
  const services = usePublicServices();

  return (
    <section
      id={SECTION_ANCHORS.services.id}
      aria-labelledby="services-title"
      className="anchor-section py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="services-title">Serviços e preços</SectionHeading>

        {services.isPending && (
          <div aria-busy="true" className="grid gap-x-16 gap-y-8 md:grid-cols-2">
            <span className="sr-only">Carregando serviços…</span>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col gap-3 border-b border-white/5 pb-6">
                <Skeleton className="h-7 w-full" />
                <Skeleton className="h-4 w-1/3" />
              </div>
            ))}
          </div>
        )}

        {services.isError && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-muted">Não foi possível carregar os serviços.</p>
            <Button variant="secondary" size="sm" onClick={() => void services.refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}

        {services.isSuccess && services.data.length === 0 && (
          <div className="flex flex-col items-start gap-3">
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
          <ul className="grid gap-x-16 md:grid-cols-2">
            {services.data.map((s) => (
              <li key={s.id} className="border-b border-white/8 py-6">
                <div className="flex items-baseline gap-3">
                  <h3 className="font-display text-xl font-bold text-text sm:text-2xl">{s.name}</h3>
                  <span aria-hidden="true" className="leader" />
                  <p className="shrink-0 text-xl font-semibold text-primary tabular-nums">
                    {formatPrice(s.priceCents)}
                  </p>
                </div>
                {s.description && (
                  <p className="mt-2 max-w-[52ch] text-sm text-muted">{s.description}</p>
                )}
                <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                  <p className="flex items-center gap-1.5 text-muted tabular-nums">
                    <Clock aria-hidden="true" className="size-4" />
                    {formatDuration(s.durationMin)}
                  </p>
                  <Link
                    to={`/agendar?service=${s.id}`}
                    aria-label={`Agendar ${s.name}`}
                    className="group inline-flex items-center gap-1.5 rounded-brand py-1 font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Agendar
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 transition-transform duration-200 ease-snappy motion-safe:group-hover:translate-x-1"
                    />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
