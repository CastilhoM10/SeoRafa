import { Link } from 'react-router';
import type { PublicContent } from '@seorafa/shared';
import { buttonClasses } from '@/components/ui';
import { HERO_IMAGE, LOGO_SRC } from '@/features/site/legacy-images';

/** Full-height, under the transparent header (-mt-16 + pt-16). The image is the LCP: eager. */
export function HeroSection({ hero }: { hero: PublicContent['hero'] }) {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate -mt-16 flex min-h-[88svh] items-center overflow-hidden pt-16"
    >
      <img
        src={HERO_IMAGE.src}
        srcSet={HERO_IMAGE.srcSet}
        sizes={HERO_IMAGE.sizes}
        alt=""
        fetchPriority="high"
        className="absolute inset-0 -z-10 size-full object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-b from-bg/70 via-bg/60 to-bg"
      />

      <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 py-16 text-center sm:px-6">
        <img
          src={LOGO_SRC}
          alt=""
          width={112}
          height={112}
          className="size-24 rounded-full shadow-brand sm:size-28"
        />
        <h1
          id="hero-title"
          className="text-gold font-display text-4xl leading-tight font-extrabold sm:text-6xl"
        >
          {hero.title}
        </h1>
        <p className="max-w-xl text-base text-text/85 sm:text-lg">{hero.subtitle}</p>
        <div className="flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
          <Link to="/agendar" className={buttonClasses({ size: 'lg', block: true })}>
            {hero.ctaLabel}
          </Link>
          <Link
            to="/agenda"
            className={buttonClasses({ size: 'lg', variant: 'secondary', block: true })}
          >
            Ver horários livres
          </Link>
        </div>
      </div>
    </section>
  );
}
