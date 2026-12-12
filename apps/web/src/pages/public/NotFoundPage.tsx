import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-gold font-display text-4xl font-bold">Página não encontrada</h1>
      <Link to="/" className="text-primary hover:underline">
        Voltar para o início
      </Link>
    </section>
  );
}
