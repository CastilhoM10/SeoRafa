import { cn } from './cn';

/**
 * Placeholder while data loads. Hidden from screen readers: the region that is loading
 * says so (aria-busy, or a visually hidden "Carregando…").
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('animate-pulse rounded-brand bg-white/8', className)} />
  );
}

/** A paragraph-shaped skeleton; the last line is shorter. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('flex flex-col gap-2', className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          className={cn('h-3.5', i === lines - 1 && lines > 1 ? 'w-3/5' : 'w-full')}
        />
      ))}
    </div>
  );
}
