import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
  'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-brand font-medium ' +
  // Press feedback (seção 13: discreet); only colour/filter/transform transition, never `all`.
  'transition-[transform,filter,background-color,border-color,color] duration-150 ease-snappy ' +
  'motion-safe:active:scale-[0.97] ' +
  'disabled:pointer-events-none disabled:opacity-50';

const variants: Record<ButtonVariant, string> = {
  // Dark text on the gold gradient: 9.7–14:1.
  primary:
    'bg-linear-135 from-gold-from to-gold-to font-semibold text-bg shadow-brand hover:brightness-110',
  secondary: 'border border-primary/60 bg-transparent text-primary hover:bg-primary/10',
  ghost: 'bg-transparent text-text hover:bg-white/5',
  // White on danger would be 3.7:1 (fails AA); the dark background colour gives 5.2:1.
  danger: 'bg-danger font-semibold text-bg hover:brightness-110',
};

// md/lg are at least 44px tall: comfortable touch targets (mobile-first).
const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-13 px-7 text-base',
};

export interface ButtonStyle {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Full width. */
  block?: boolean;
}

/** The button look, for links that should look like buttons: <Link className={buttonClasses()}>. */
export function buttonClasses({ variant = 'primary', size = 'md', block }: ButtonStyle = {}) {
  return cn(base, variants[variant], sizes[size], block && 'w-full');
}
