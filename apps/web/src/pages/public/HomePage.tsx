import { useQuery } from '@tanstack/react-query';
import type { HealthResponse } from '@seorafa/shared';
import { api } from '@/lib/api';

export function HomePage() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => api<HealthResponse>('/health'),
  });

  return (
    <section className="mx-auto flex min-h-[80dvh] max-w-3xl flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-gold font-display text-5xl font-extrabold tracking-wide sm:text-7xl">
        SeoRafa
      </h1>
      <p className="text-lg text-muted">Barbearia · Americana/SP</p>
      <p className="rounded-brand bg-surface px-4 py-2 text-sm shadow-brand">
        API:{' '}
        {health.isPending ? (
          <span className="text-muted">verificando…</span>
        ) : health.isError ? (
          <span className="text-danger">offline</span>
        ) : (
          <span className="text-success">online</span>
        )}
      </p>
    </section>
  );
}
