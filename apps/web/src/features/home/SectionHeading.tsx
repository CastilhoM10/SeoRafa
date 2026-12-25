import type { ReactNode } from 'react';

export function SectionHeading({
  id,
  eyebrow,
  children,
}: {
  id: string;
  eyebrow?: string;
  children: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col items-center gap-2 text-center">
      {eyebrow && (
        <p className="text-xs font-medium tracking-[0.25em] text-muted uppercase">{eyebrow}</p>
      )}
      <h2 id={id} className="text-gold font-display text-3xl font-bold sm:text-4xl">
        {children}
      </h2>
      <span
        aria-hidden="true"
        className="mt-1 h-px w-16 bg-linear-to-r from-gold-from to-gold-to"
      />
    </div>
  );
}
