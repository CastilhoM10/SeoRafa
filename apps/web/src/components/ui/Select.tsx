import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from './cn';
import { controlClasses, useFieldIds } from './field-utils';
import { FieldShell, type FieldProps } from './Field';

export type SelectProps = ComponentProps<'select'> &
  FieldProps & {
    /** First, empty option ("Selecione…"). */
    placeholder?: string;
  };

/**
 * The native <select>, styled: on a phone it opens the system picker, which beats any
 * custom dropdown for touch and accessibility.
 */
export function Select({
  id,
  label,
  hint,
  error,
  optional,
  placeholder,
  className,
  children,
  ...props
}: SelectProps) {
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
      <div className="relative">
        <select
          id={ids.controlId}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          className={cn(controlClasses(Boolean(error)), 'h-11 appearance-none pr-10')}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
        />
      </div>
    </FieldShell>
  );
}
