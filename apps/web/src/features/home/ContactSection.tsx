import { MapPin, MessageCircle, Phone } from 'lucide-react';
import type { PublicContent } from '@seorafa/shared';
import { InstagramIcon, buttonClasses } from '@/components/ui';
import { instagramUrl, whatsappUrl } from '@/lib/format';
import { SECTION_ANCHORS } from '@/features/site/nav';
import { SectionHeading } from './SectionHeading';

/** The address set large, the ways to reach the shop, and the hours on the price-board leader. */
export function ContactSection({ contact, hours }: Pick<PublicContent, 'contact' | 'hours'>) {
  return (
    <section
      id={SECTION_ANCHORS.contact.id}
      aria-labelledby="contact-title"
      className="anchor-section bg-bg-alt py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="contact-title">Venha nos visitar</SectionHeading>
        <div className="grid gap-14 md:grid-cols-[7fr_5fr] md:gap-20">
          <div className="flex flex-col gap-8">
            <address className="flex gap-4 not-italic">
              <MapPin aria-hidden="true" className="mt-1.5 size-6 shrink-0 text-primary" />
              <span className="font-display text-2xl leading-snug font-bold text-balance text-text sm:text-3xl">
                {contact.address}
              </span>
            </address>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <a
                href={contact.mapsUrl}
                target="_blank"
                rel="noopener"
                className={buttonClasses({})}
              >
                <MapPin aria-hidden="true" className="size-4" /> Abrir no Maps
              </a>
              <a
                href={whatsappUrl(contact.phoneE164)}
                target="_blank"
                rel="noopener"
                className={buttonClasses({ variant: 'secondary' })}
              >
                <MessageCircle aria-hidden="true" className="size-4" /> WhatsApp
              </a>
            </div>
            <div className="flex flex-col gap-1 text-sm sm:flex-row sm:gap-6">
              <a
                href={`tel:${contact.phoneE164}`}
                className="flex items-center gap-2 rounded-brand py-2 text-text/85 tabular-nums hover:text-primary"
              >
                <Phone aria-hidden="true" className="size-4 text-primary" /> {contact.phone}
              </a>
              <a
                href={instagramUrl(contact.instagram)}
                target="_blank"
                rel="noopener"
                className="flex items-center gap-2 rounded-brand py-2 text-text/85 hover:text-primary"
              >
                <InstagramIcon aria-hidden="true" className="size-4 text-primary" /> @
                {contact.instagram}
              </a>
            </div>
          </div>

          <div>
            <h3 className="mb-2 font-display text-lg font-bold text-primary">
              Horário de funcionamento
            </h3>
            <dl className="flex flex-col">
              {hours.map((h) => (
                <div
                  key={h.label}
                  className="flex items-baseline gap-3 border-b border-white/8 py-4"
                >
                  <dt className="flex flex-1 items-baseline gap-3 text-text/85">
                    {h.label}
                    <span aria-hidden="true" className="leader" />
                  </dt>
                  <dd className="font-medium text-text tabular-nums">{h.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
