import { Suspense, lazy, useState, type ReactNode, type RefObject } from 'react';
import { cn } from '@/components/ui';
import type { RazorVariant } from './RazorStage';
import { useCan3D } from './use-can-3d';

const RazorStage = lazy(() => import('./RazorStage'));

/**
 * The 3D razor, only where it can run (see useCan3D) and in its own chunk. `fallback` (if
 * any) holds the place meanwhile and where it never runs, then fades out as the 3D fades
 * in; nothing waits on this.
 */
export function LazyRazor({
  variant,
  openRef,
  fallback,
  onShown,
}: {
  variant: RazorVariant;
  openRef: RefObject<number>;
  fallback?: ReactNode;
  /** Called once the 3D is on screen (the hero uses it to throw its photo out of focus). */
  onShown?: () => void;
}) {
  const can = useCan3D();
  const [shown, setShown] = useState(false);
  return (
    <>
      {fallback && (
        <div
          aria-hidden="true"
          className={cn(
            'absolute inset-0 transition-opacity duration-700 ease-out',
            shown && 'opacity-0',
          )}
        >
          {fallback}
        </div>
      )}
      {can && (
        <Suspense fallback={null}>
          <RazorStage
            variant={variant}
            openRef={openRef}
            onShown={() => {
              setShown(true);
              onShown?.();
            }}
          />
        </Suspense>
      )}
    </>
  );
}
