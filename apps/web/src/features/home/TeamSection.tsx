import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { Button, InstagramIcon, Skeleton } from '@/components/ui';
import { instagramUrl } from '@/lib/format';
import { usePublicBarbers } from '@/lib/public-api';
import { LEGACY_TEAM_PHOTOS } from '@/features/site/legacy-images';
import { SECTION_ANCHORS } from '@/features/site/nav';
import { useTiltGroup } from '@/features/site/useTiltGroup';
import { SectionHeading } from './SectionHeading';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

/**
 * Tall portraits with the name set over the photo. On phones they slide sideways (snap),
 * so the whole team fits in one screen height; from md up, side by side.
 */
export function TeamSection() {
  const barbers = usePublicBarbers();
  const tilt = useTiltGroup<HTMLUListElement>();

  return (
    <section
      id={SECTION_ANCHORS.team.id}
      aria-labelledby="team-title"
      className="anchor-section bg-bg-alt py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="team-title">Nossos barbeiros</SectionHeading>

        {barbers.isPending && (
          <div
            aria-busy="true"
            className="grid grid-cols-[repeat(3,80%)] gap-4 overflow-hidden md:grid-cols-3"
          >
            <span className="sr-only">Carregando a equipe…</span>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="aspect-[3/4] w-full" />
            ))}
          </div>
        )}

        {barbers.isError && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-muted">Não foi possível carregar a equipe.</p>
            <Button variant="secondary" size="sm" onClick={() => void barbers.refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}

        {barbers.isSuccess && (
          <ul
            ref={tilt}
            className="-mx-4 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0"
          >
            {barbers.data.map((b) => {
              const photo = b.photoUrl ?? LEGACY_TEAM_PHOTOS[b.slug];
              return (
                <li
                  key={b.id}
                  data-tilt
                  className="group w-[80%] shrink-0 snap-start sm:w-[46%] md:w-auto"
                >
                  <div className="tilt-surface relative overflow-hidden rounded-brand">
                    {photo ? (
                      <img
                        src={photo}
                        alt={`Foto de ${b.name}`}
                        loading="lazy"
                        width={480}
                        height={640}
                        className="aspect-[3/4] w-full object-cover transition-transform duration-500 ease-snappy motion-safe:group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex aspect-[3/4] w-full items-center justify-center bg-bg text-gold font-display text-6xl font-bold"
                      >
                        {initials(b.name)}
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-linear-to-t from-bg via-bg/10 to-transparent"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2 rounded-[calc(var(--radius)-4px)] border border-primary/0 transition-colors duration-300 group-hover:border-primary/40"
                    />
                    <span aria-hidden="true" className="tilt-glare" />
                    <h3 className="absolute right-5 bottom-4 left-5 text-gold font-display text-3xl font-bold">
                      {b.name}
                    </h3>
                  </div>
                  {b.bio && <p className="mt-3 text-sm text-muted">{b.bio}</p>}
                  <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                    {b.instagram ? (
                      <a
                        href={instagramUrl(b.instagram)}
                        target="_blank"
                        rel="noopener"
                        className="flex min-w-0 items-center gap-1.5 rounded-brand py-1 text-muted hover:text-text"
                      >
                        <InstagramIcon aria-hidden="true" className="size-4 shrink-0" />
                        <span className="truncate">@{b.instagram}</span>
                      </a>
                    ) : (
                      <span />
                    )}
                    <Link
                      to={`/agendar?barber=${b.id}`}
                      aria-label={`Agendar com ${b.name}`}
                      className="group/cta inline-flex shrink-0 items-center gap-1.5 rounded-brand py-1 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Agendar
                      <ArrowRight
                        aria-hidden="true"
                        className="size-4 transition-transform duration-200 ease-snappy motion-safe:group-hover/cta:translate-x-1"
                      />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
