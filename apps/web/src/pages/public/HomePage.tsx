import { useEffect } from 'react';
import { useLocation } from 'react-router';
import type { PublicContent, SiteSection } from '@seorafa/shared';
import { Button, Skeleton } from '@/components/ui';
import { AboutSection } from '@/features/home/AboutSection';
import { ContactSection } from '@/features/home/ContactSection';
import { GallerySection } from '@/features/home/GallerySection';
import { HeroSection } from '@/features/home/HeroSection';
import { ServicesSection } from '@/features/home/ServicesSection';
import { TeamSection } from '@/features/home/TeamSection';
import { useSiteContent } from '@/lib/public-api';

function renderSection(id: SiteSection, c: PublicContent) {
  switch (id) {
    case 'hero':
      return <HeroSection key={id} hero={c.hero} />;
    case 'about':
      return <AboutSection key={id} about={c.about} />;
    case 'services':
      return <ServicesSection key={id} phoneE164={c.contact.phoneE164} />;
    case 'team':
      return <TeamSection key={id} />;
    case 'gallery':
      return <GallerySection key={id} instagram={c.contact.instagram} />;
    case 'contact':
      return <ContactSection key={id} contact={c.contact} hours={c.hours} />;
    case 'reviews':
      return null; // approved reviews arrive in phase 2 (item 2.5)
  }
}

/** Seção 12.1: the sections the owner enabled, in his order (site_content.sections). */
export function HomePage() {
  const content = useSiteContent();
  const { hash } = useLocation();

  // /#servicos from another page: scroll once the sections exist.
  useEffect(() => {
    if (!hash || !content.data) return;
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [hash, content.data]);

  return (
    <>
      <title>SeoRafa · Barbearia em Americana/SP</title>
      <meta
        name="description"
        content="Barbearia SeoRafa em Americana/SP: cortes, barba e bigode. Agende seu horário online."
      />

      {content.isPending && (
        <div
          aria-busy="true"
          className="mx-auto -mt-16 flex min-h-svh max-w-6xl flex-col justify-end gap-5 px-4 pt-16 pb-14 sm:px-6 sm:pb-20"
        >
          <span className="sr-only">Carregando…</span>
          <Skeleton className="h-14 w-full max-w-2xl" />
          <Skeleton className="h-14 w-2/3 max-w-xl" />
          <Skeleton className="mt-4 h-px w-full" />
          <Skeleton className="h-5 w-full max-w-sm" />
        </div>
      )}

      {content.isError && (
        <div
          role="alert"
          className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center"
        >
          <h1 className="text-gold font-display text-3xl font-bold">SeoRafa</h1>
          <p className="text-muted">
            Não foi possível carregar a página agora. Verifique sua conexão.
          </p>
          <Button variant="secondary" onClick={() => void content.refetch()}>
            Tentar de novo
          </Button>
        </div>
      )}

      {content.data?.sections.map((id) => renderSection(id, content.data))}
    </>
  );
}
