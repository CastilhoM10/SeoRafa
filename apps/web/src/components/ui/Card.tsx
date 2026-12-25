import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-brand border border-white/5 bg-surface p-5 shadow-brand', className)}
      {...props}
    />
  );
}

/** Cinzel, gold. Pass `as` for the right heading level in the page outline. */
export function CardTitle({
  as: Tag = 'h3',
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement> & { as?: 'h2' | 'h3' | 'h4' }) {
  return <Tag className={cn('text-gold font-display text-lg font-bold', className)} {...props} />;
}
