import type { ComponentProps } from 'react';
import { buttonClasses, type ButtonStyle } from './button-classes';
import { cn } from './cn';
import { Spinner } from './Spinner';

export interface ButtonProps extends ComponentProps<'button'>, ButtonStyle {
  /** Shows a spinner and blocks clicks; the label stays (same width, still announced). */
  loading?: boolean;
}

export function Button({
  variant,
  size,
  block,
  loading = false,
  disabled,
  type = 'button',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonClasses({ variant, size, block }), className)}
      {...props}
    >
      <span className={cn('inline-flex items-center gap-2', loading && 'invisible')}>
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      )}
    </button>
  );
}
