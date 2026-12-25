import type { ReactNode } from 'react';
import { cn } from './cn';

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Shows "(opcional)" next to the label. */
  optional?: boolean;
}

/** Label + control + hint + error, with the ids from useFieldIds. */
export function FieldShell({
  controlId,
  hintId,
  errorId,
  label,
  hint,
  error,
  optional,
  className,
  children,
}: FieldProps & {
  controlId: string;
  hintId?: string;
  errorId?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={controlId} className="text-sm font-medium text-text">
        {label}
        {optional && <span className="ml-1 font-normal text-muted">(opcional)</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs text-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
