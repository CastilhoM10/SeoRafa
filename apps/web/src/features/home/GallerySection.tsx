import { ArrowUpRight } from 'lucide-react';
import { InstagramIcon, cn } from '@/components/ui';
import { instagramUrl } from '@/lib/format';
import { GALLERY_IMAGES } from '@/features/site/legacy-images';
import { SECTION_ANCHORS } from '@/features/site/nav';
import { useTiltGroup } from '@/features/site/useTiltGroup';
import { SectionHeading } from './SectionHeading';

/**
 * A mosaic: most photos one cell, a few featured at 2×2, and an Instagram tile closing the
 * grid. Static for now (item 1.16); managed by the owner with a lightbox in item 2.3.
 */
// Featured photos (index → side on md+), alternating so the big tiles zigzag down the grid:
// a fade with beard, the razor on a beard (the site's motif), the team together.
const FEATURED = new Map<number, string>([
  [1, 'md:col-start-1'],
  [10, 'md:col-start-3'],
  [16, 'md:col-start-1'],
]);

export function GallerySection({ instagram }: { instagram: string }) {
  const tilt = useTiltGroup<HTMLUListElement>();
  return (
    <section
      id={SECTION_ANCHORS.gallery.id}
      aria-labelledby="gallery-title"
      className="anchor-section py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="gallery-title">Nossos trabalhos</SectionHeading>
        <ul ref={tilt} className="grid grid-flow-dense grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
          {GALLERY_IMAGES.map((img, i) => {
            const featured = FEATURED.get(i);
            return (
              <li
                key={img.src}
                data-tilt
                className={cn('group', featured && `col-span-2 row-span-2 ${featured}`)}
              >
                <div className="clip-reveal tilt-surface relative size-full overflow-hidden rounded-brand bg-surface">
                  <img
                    src={img.src}
                    srcSet={img.srcSet}
                    sizes={
                      featured ? '(min-width: 768px) 50vw, 100vw' : '(min-width: 768px) 25vw, 50vw'
                    }
                    alt={`Trabalho da SeoRafa, foto ${i + 1} de ${GALLERY_IMAGES.length}`}
                    loading="lazy"
                    decoding="async"
                    width={640}
                    height={640}
                    className="aspect-square size-full object-cover transition-transform duration-700 ease-snappy motion-safe:group-hover:scale-[1.05]"
                  />
                  <span aria-hidden="true" className="tilt-glare" />
                </div>
              </li>
            );
          })}
          <li className="col-span-2">
            <a
              href={instagramUrl(instagram)}
              target="_blank"
              rel="noopener"
              className="group flex size-full min-h-32 flex-col justify-between gap-4 rounded-brand border border-primary/30 p-5 transition-colors duration-200 hover:border-primary/70 hover:bg-primary/5 sm:p-6"
            >
              <span className="flex items-center justify-between text-primary">
                <InstagramIcon aria-hidden="true" className="size-6" />
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-5 transition-transform duration-200 ease-snappy motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
                />
              </span>
              <span className="flex flex-col gap-1">
                <span className="font-display text-xl font-bold text-text sm:text-2xl">
                  Mais cortes no Instagram
                </span>
                <span className="text-sm text-muted">@{instagram}</span>
              </span>
            </a>
          </li>
        </ul>
      </div>
    </section>
  );
}
