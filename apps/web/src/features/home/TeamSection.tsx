import { Link } from 'react-router';
import { Button, Card, InstagramIcon, Skeleton, buttonClasses } from '@/components/ui';
import { instagramUrl } from '@/lib/format';
import { usePublicBarbers } from '@/lib/public-api';
import { LEGACY_TEAM_PHOTOS } from '@/features/site/legacy-images';
import { SECTION_ANCHORS } from '@/features/site/nav';
import { SectionHeading } from './SectionHeading';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

export function TeamSection() {
  const barbers = usePublicBarbers();

  return (
    <section
      id={SECTION_ANCHORS.team.id}
      aria-labelledby="team-title"
      className="anchor-section bg-bg-alt py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="team-title" eyebrow="Equipe">
          Nossos barbeiros
        </SectionHeading>

        {barbers.isPending && (
          <div aria-busy="true" className="grid gap-6 sm:grid-cols-3">
            <span className="sr-only">Carregando a equipe…</span>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="aspect-[3/4] w-full" />
            ))}
          </div>
        )}

        {barbers.isError && (
          <div className="flex flex-col items-center gap-3 text-center">
            <p className="text-muted">Não foi possível carregar a equipe.</p>
            <Button variant="secondary" size="sm" onClick={() => void barbers.refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}

        {barbers.isSuccess && (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {barbers.data.map((b) => {
              const photo = b.photoUrl ?? LEGACY_TEAM_PHOTOS[b.slug];
              return (
                <li key={b.id}>
                  <Card className="flex h-full flex-col overflow-hidden p-0">
                    {photo ? (
                      <img
                        src={photo}
                        alt={`Foto de ${b.name}`}
                        loading="lazy"
                        width={480}
                        height={640}
                        className="aspect-[3/4] w-full object-cover"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex aspect-[3/4] w-full items-center justify-center bg-bg text-gold font-display text-5xl font-bold"
                      >
                        {initials(b.name)}
                      </div>
                    )}
                    <div className="flex flex-1 flex-col gap-3 p-5">
                      <h3 className="text-gold font-display text-xl font-bold">{b.name}</h3>
                      {b.bio && <p className="text-sm text-muted">{b.bio}</p>}
                      <div className="mt-auto flex items-center justify-between gap-3">
                        {b.instagram ? (
                          <a
                            href={instagramUrl(b.instagram)}
                            target="_blank"
                            rel="noopener"
                            className="flex items-center gap-1.5 text-sm text-muted hover:text-text"
                          >
                            <InstagramIcon aria-hidden="true" className="size-4" />@{b.instagram}
                          </a>
                        ) : (
                          <span />
                        )}
                        <Link
                          to={`/agendar?barber=${b.id}`}
                          className={buttonClasses({ size: 'sm', variant: 'secondary' })}
                          aria-label={`Agendar com ${b.name}`}
                        >
                          Agendar
                        </Link>
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
