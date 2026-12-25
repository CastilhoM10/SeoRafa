import { MapPin, MessageCircle, Phone } from 'lucide-react';
import type { PublicContent } from '@seorafa/shared';
import { Card, InstagramIcon, buttonClasses } from '@/components/ui';
import { instagramUrl, whatsappUrl } from '@/lib/format';
import { SECTION_ANCHORS } from '@/features/site/nav';
import { SectionHeading } from './SectionHeading';

export function ContactSection({ contact, hours }: Pick<PublicContent, 'contact' | 'hours'>) {
  return (
    <section
      id={SECTION_ANCHORS.contact.id}
      aria-labelledby="contact-title"
      className="anchor-section bg-bg-alt py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="contact-title" eyebrow="Contato">
          Venha nos visitar
        </SectionHeading>
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="flex flex-col gap-5">
            <p className="flex gap-3 text-text/90">
              <MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
              <span>{contact.address}</span>
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <a
                href={contact.mapsUrl}
                target="_blank"
                rel="noopener"
                className={buttonClasses({ variant: 'secondary' })}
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
              <a href={`tel:${contact.phoneE164}`} className={buttonClasses({ variant: 'ghost' })}>
                <Phone aria-hidden="true" className="size-4" /> {contact.phone}
              </a>
              <a
                href={instagramUrl(contact.instagram)}
                target="_blank"
                rel="noopener"
                className={buttonClasses({ variant: 'ghost' })}
              >
                <InstagramIcon aria-hidden="true" className="size-4" /> @{contact.instagram}
              </a>
            </div>
          </Card>
          <Card>
            <h3 className="mb-4 text-gold font-display text-lg font-bold">
              Horário de funcionamento
            </h3>
            <dl className="flex flex-col divide-y divide-white/5">
              {hours.map((h) => (
                <div key={h.label} className="flex justify-between gap-4 py-2.5 text-sm">
                  <dt className="text-muted">{h.label}</dt>
                  <dd className="font-medium text-text">{h.value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </section>
  );
}
