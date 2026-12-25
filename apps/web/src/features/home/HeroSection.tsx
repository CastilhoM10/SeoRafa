import { useRef, useState } from 'react';
import { cn } from '@/components/ui';
import type { PublicContent } from '@seorafa/shared';
import { LazyRazor } from '@/features/razor3d/LazyRazor';
import { HERO_IMAGE } from '@/features/site/legacy-images';
import { MagneticLink } from './MagneticLink';

/**
 * Full-height opening under the transparent header (-mt-16 + pt-16). The razor line crosses
 * the screen once and the title appears behind its edge (globals.css, .hero-cut). The photo
 * is the LCP: eager, high priority.
 */
export function HeroSection({ hero }: { hero: PublicContent['hero'] }) {
  // Half open: the classic display angle of a straight razor.
  const open = useRef(0.72);
  // With the razor in focus, the photo behind goes soft: a lens depth of field.
  const [focus3d, setFocus3d] = useState(false);
  return (
    <section
      aria-labelledby="hero-title"
      className="hero-cut relative isolate -mt-16 flex min-h-svh flex-col justify-end overflow-hidden pt-16"
    >
      <img
        src={HERO_IMAGE.src}
        srcSet={HERO_IMAGE.srcSet}
        sizes={HERO_IMAGE.sizes}
        alt=""
        fetchPriority="high"
        className={cn(
          'hero-photo absolute inset-0 -z-10 size-full object-cover object-[60%_center] transition-[filter] duration-1000 ease-out',
          focus3d && 'blur-[3px] brightness-[0.55] saturate-[0.8]',
        )}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-t from-bg via-bg/75 to-bg/35"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 hidden bg-linear-to-r from-bg/85 via-bg/30 to-transparent md:block"
      />
      {/* The 3D razor floats between the photo and the words (lazy, see LazyRazor). */}
      <div className="absolute inset-0 -z-10">
        <LazyRazor variant="hero" openRef={open} onShown={() => setFocus3d(true)} />
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 pt-24 pb-14 sm:px-6 sm:pb-20">
        <h1
          id="hero-title"
          className="hero-title max-w-4xl text-gold font-display text-[clamp(2.75rem,9vw,6rem)] leading-[0.95] font-extrabold tracking-[-0.01em] text-balance"
        >
          {hero.title}
        </h1>

        {/* The razor line: full bleed, from the left edge of the screen to the right. */}
        <div aria-hidden="true" className="relative mt-6 mb-3 ml-[calc(50%-50vw)] w-screen">
          <div className="hero-line razor-line" />
          <div className="hero-glint pointer-events-none absolute top-1/2 left-0 -mt-px h-[3px] w-24 -translate-x-full rounded-full bg-linear-to-r from-transparent via-white to-gold-from blur-[1px]" />
        </div>
        <p
          aria-hidden="true"
          className="hero-rise mb-8 text-right font-display text-xs tracking-[0.35em] text-primary/90 uppercase sm:text-sm"
        >
          Barba · Cabelo · Bigode
        </p>

        <div className="hero-rise flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <p className="max-w-md text-base leading-relaxed text-text/85 sm:text-lg">
            {hero.subtitle}
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <MagneticLink to="/agendar" size="lg" block>
              {hero.ctaLabel}
            </MagneticLink>
            <MagneticLink to="/agenda" size="lg" variant="secondary" block>
              Ver horários livres
            </MagneticLink>
          </div>
        </div>
      </div>
    </section>
  );
}
