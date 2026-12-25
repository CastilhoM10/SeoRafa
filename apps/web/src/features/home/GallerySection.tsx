import { cn } from '@/components/ui';
import { GALLERY_IMAGES } from '@/features/site/legacy-images';
import { SECTION_ANCHORS } from '@/features/site/nav';
import { useReveal } from '@/features/site/useReveal';
import { SectionHeading } from './SectionHeading';

/** Static for now (item 1.16); managed by the owner with a lightbox in item 2.3. */
export function GallerySection() {
  const reveal = useReveal<HTMLUListElement>();
  return (
    <section
      id={SECTION_ANCHORS.gallery.id}
      aria-labelledby="gallery-title"
      className="anchor-section py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="gallery-title" eyebrow="Galeria">
          Nossos trabalhos
        </SectionHeading>
        <ul
          {...reveal}
          className={cn('reveal grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4')}
        >
          {GALLERY_IMAGES.map((img, i) => (
            <li key={img.src}>
              <img
                src={img.src}
                srcSet={img.srcSet}
                sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                alt={`Trabalho da SeoRafa, foto ${i + 1} de ${GALLERY_IMAGES.length}`}
                loading="lazy"
                decoding="async"
                width={640}
                height={640}
                className="aspect-square w-full rounded-brand object-cover"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
