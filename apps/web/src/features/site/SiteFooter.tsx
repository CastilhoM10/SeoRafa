import { Link } from 'react-router';
import { MapPin, Phone } from 'lucide-react';
import { InstagramIcon } from '@/components/ui';
import { instagramUrl, whatsappUrl } from '@/lib/format';
import { useSiteContent } from '@/lib/public-api';

export function SiteFooter() {
  const { data } = useSiteContent();
  const year = new Date().getFullYear();

  return (
    <footer className="bg-bg">
      <div aria-hidden="true" className="razor-line" />
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-3 sm:px-6">
        <div className="flex flex-col gap-2">
          <p className="text-gold font-display text-3xl font-extrabold">SeoRafa</p>
          <p className="text-muted">Barba, cabelo e bigode em Americana/SP.</p>
        </div>

        {data && (
          <address className="flex flex-col gap-2 not-italic">
            <a
              href={data.contact.mapsUrl}
              target="_blank"
              rel="noopener"
              className="flex gap-2 text-muted hover:text-text"
            >
              <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
              {data.contact.address}
            </a>
            <a
              href={whatsappUrl(data.contact.phoneE164)}
              target="_blank"
              rel="noopener"
              className="flex gap-2 text-muted hover:text-text"
            >
              <Phone aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
              {data.contact.phone}
            </a>
            <a
              href={instagramUrl(data.contact.instagram)}
              target="_blank"
              rel="noopener"
              className="flex gap-2 text-muted hover:text-text"
            >
              <InstagramIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />@
              {data.contact.instagram}
            </a>
          </address>
        )}

        {data && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-muted">
            {data.hours.map((h) => (
              <div key={h.label} className="contents">
                <dt>{h.label}</dt>
                <dd className="text-text">{h.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="border-t border-white/5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-muted sm:flex-row sm:px-6">
          <p>
            © {year} SeoRafa ·{' '}
            <Link to="/privacidade" className="hover:text-text">
              Política de privacidade
            </Link>
          </p>
          <p>
            Designed por{' '}
            <a
              href="https://castilhosolutions.cloud"
              target="_blank"
              rel="noopener"
              className="text-primary hover:underline"
            >
              Castilho Solutions
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
