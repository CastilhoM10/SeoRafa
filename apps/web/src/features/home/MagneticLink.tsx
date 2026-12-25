import { useRef, type PointerEvent } from 'react';
import { Link } from 'react-router';
import { buttonClasses, cn, type ButtonStyle } from '@/components/ui';

/**
 * A blade button that leans towards the mouse while it hovers and rolls its label up to a
 * second copy. Mouse only (touch gets the plain button); the copy is aria-hidden, so the
 * accessible name is the label once.
 */
export function MagneticLink({
  to,
  children,
  className,
  ...style
}: ButtonStyle & { to: string; children: string; className?: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const frame = useRef(0);

  const move = (e: PointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty('--mx', `${(dx * 6).toFixed(2)}px`);
      el.style.setProperty('--my', `${(dy * 5).toFixed(2)}px`);
    });
  };
  const leave = () => {
    cancelAnimationFrame(frame.current);
    ref.current?.style.setProperty('--mx', '0px');
    ref.current?.style.setProperty('--my', '0px');
  };

  return (
    <Link
      ref={ref}
      to={to}
      onPointerMove={move}
      onPointerLeave={leave}
      className={cn(buttonClasses(style), 'magnetic', className)}
    >
      <span className="roll-label">
        <span>{children}</span>
        <span aria-hidden="true">{children}</span>
      </span>
    </Link>
  );
}
