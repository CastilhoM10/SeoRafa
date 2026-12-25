import type { PublicContent } from '@seorafa/shared';
import { cn } from '@/components/ui';
import { ABOUT_IMAGE } from '@/features/site/legacy-images';
import { SECTION_ANCHORS } from '@/features/site/nav';
import { useReveal } from '@/features/site/useReveal';
import { SectionHeading } from './SectionHeading';

export function AboutSection({ about }: { about: PublicContent['about'] }) {
  const reveal = useReveal<HTMLDivElement>();
  return (
    <section
      id={SECTION_ANCHORS.about.id}
      aria-labelledby="about-title"
      className="anchor-section bg-bg-alt py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="about-title" eyebrow="Sobre">
          {about.title}
        </SectionHeading>
        <div {...reveal} className={cn('reveal grid items-center gap-8 md:grid-cols-[2fr_3fr]')}>
          <img
            src={ABOUT_IMAGE.src}
            srcSet={ABOUT_IMAGE.srcSet}
            sizes={ABOUT_IMAGE.sizes}
            alt="Interior da barbearia SeoRafa, com cadeiras e barbeiros atendendo"
            loading="lazy"
            width={800}
            height={785}
            className="w-full rounded-brand object-cover shadow-brand"
          />
          <div className="flex flex-col gap-4 text-base leading-relaxed text-text/85">
            {about.paragraphs.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
