import type { ComponentProps } from 'react';
import { cn } from './cn';
import { controlClasses, useFieldIds } from './field-utils';
import { FieldShell, type FieldProps } from './Field';

export type InputProps = ComponentProps<'input'> & FieldProps;

/** Labelled text input. `ref` passes through (React 19), so React Hook Form can register it. */
export function Input({ id, label, hint, error, optional, className, ...props }: InputProps) {
  const ids = useFieldIds(id, { hint, error });
  return (
    <FieldShell
      {...ids}
      label={label}
      hint={hint}
      error={error}
      optional={optional}
      className={className}
    >
      <input
        id={ids.controlId}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={cn(controlClasses(Boolean(error)), 'h-11')}
        {...props}
      />
    </FieldShell>
  );
}

export type TextareaProps = ComponentProps<'textarea'> & FieldProps;

export function Textarea({
  id,
  label,
  hint,
  error,
  optional,
  className,
  rows = 3,
  ...props
}: TextareaProps) {
  const ids = useFieldIds(id, { hint, error });
  return (
    <FieldShell
      {...ids}
      label={label}
      hint={hint}
      error={error}
      optional={optional}
      className={className}
    >
      <textarea
        id={ids.controlId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={cn(controlClasses(Boolean(error)), 'resize-y py-2.5')}
        {...props}
      />
    </FieldShell>
  );
}
