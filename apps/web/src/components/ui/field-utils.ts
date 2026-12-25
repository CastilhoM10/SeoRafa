import { useId } from 'react';
import { cn } from './cn';

/** Ids that tie a control to its label, hint and error (aria-describedby). */
export function useFieldIds(id: string | undefined, opts: { hint?: unknown; error?: unknown }) {
  const auto = useId();
  const controlId = id ?? auto;
  const hintId = opts.hint ? `${controlId}-hint` : undefined;
  const errorId = opts.error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return { controlId, hintId, errorId, describedBy };
}

/** Shared look of text inputs, textareas and selects. */
export const controlClasses = (invalid: boolean) =>
  cn(
    'w-full rounded-brand border bg-bg-alt px-3.5 text-base text-text placeholder:text-muted/70 ' +
      // 16px text: iOS does not zoom into the field on focus.
      'transition-[border-color,box-shadow] duration-150 ease-out ' +
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ' +
      'disabled:cursor-not-allowed disabled:opacity-50',
    invalid
      ? 'border-danger'
      : 'border-white/10 hover:border-white/20 focus-visible:border-primary',
  );
