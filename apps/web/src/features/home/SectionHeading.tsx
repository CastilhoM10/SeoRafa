import type { ReactNode } from 'react';
import { cn } from '@/components/ui';

/**
 * Section title on the razor line: the heading, then the gold line running to the edge,
 * drawn as the section scrolls in. `aside` sits under the line, at the right (a short note
 * or a link).
 */
export function SectionHeading({
  id,
  children,
  aside,
  className,
}: {
  id: string;
  children: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-10 sm:mb-14', className)}>
      <div className="flex items-end gap-5">
        <h2
          id={id}
          className="text-gold font-display text-3xl leading-none font-bold text-balance sm:text-5xl"
        >
          {children}
        </h2>
        <span aria-hidden="true" data-draw className="razor-line mb-2 flex-1" />
      </div>
      {aside && <div className="mt-3 flex justify-end text-sm text-muted">{aside}</div>}
    </div>
  );
}
