import type { PublicContent } from '@seorafa/shared';
import { ABOUT_IMAGE } from '@/features/site/legacy-images';
import { SECTION_ANCHORS } from '@/features/site/nav';
import { SectionHeading } from './SectionHeading';

/** The story beside the shop photo, framed like a mirror; the first letter set as a capital. */
export function AboutSection({ about }: { about: PublicContent['about'] }) {
  return (
    <section
      id={SECTION_ANCHORS.about.id}
      aria-labelledby="about-title"
      className="anchor-section bg-bg-alt py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="about-title">{about.title}</SectionHeading>
        <div className="grid items-start gap-12 md:grid-cols-[5fr_6fr] md:gap-16">
          <div className="relative mr-3 mb-3 md:sticky md:top-24">
            <span
              aria-hidden="true"
              className="absolute inset-0 translate-x-3 translate-y-3 rounded-brand border border-primary/35"
            />
            <img
              src={ABOUT_IMAGE.src}
              srcSet={ABOUT_IMAGE.srcSet}
              sizes={ABOUT_IMAGE.sizes}
              alt="Interior da barbearia SeoRafa, com cadeiras e barbeiros atendendo"
              loading="lazy"
              width={800}
              height={785}
              className="relative w-full rounded-brand object-cover"
            />
          </div>
          <div className="flex max-w-[62ch] flex-col gap-5 text-base leading-relaxed text-text/85 sm:text-lg">
            {about.paragraphs.map((p, i) => (
              <p
                key={p}
                className={
                  i === 0
                    ? 'first-letter:float-left first-letter:mt-1 first-letter:mr-3 first-letter:font-display first-letter:text-6xl first-letter:leading-[0.8] first-letter:font-extrabold first-letter:text-primary'
                    : undefined
                }
              >
                {p}
              </p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
