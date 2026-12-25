import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router';
import { Menu, X } from 'lucide-react';
import { buttonClasses, cn } from '@/components/ui';
import { LOGO_SRC } from './legacy-images';
import { SECTION_ANCHORS } from './nav';

const anchors = Object.values(SECTION_ANCHORS);

/**
 * Sticky header (seção 12.3): transparent over the hero, solid once the page scrolls.
 * On phones the links fold into a menu (Esc or a link closes it; focus goes back to the
 * button).
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const solid = scrolled || open;
  const close = () => setOpen(false);
  const linkClass =
    'rounded-brand px-3 py-2 text-sm text-text/85 transition-colors duration-150 hover:text-primary';

  return (
    <header
      className={cn(
        'sticky top-0 z-40 transition-[background-color,border-color] duration-200',
        solid
          ? 'border-b border-primary/15 bg-bg/85 backdrop-blur-md'
          : 'border-b border-transparent bg-transparent',
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2" aria-label="SeoRafa, início">
          <img src={LOGO_SRC} alt="" width={40} height={40} className="size-10 rounded-full" />
          <span className="text-gold font-display text-xl font-bold">SeoRafa</span>
        </Link>

        <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
          {anchors.map((a) => (
            <Link key={a.id} to={`/#${a.id}`} className={linkClass}>
              {a.label}
            </Link>
          ))}
          <NavLink to="/agenda" className={linkClass}>
            Agenda
          </NavLink>
          <Link to="/agendar" className={cn(buttonClasses({ size: 'sm' }), 'ml-2')}>
            Agendar
          </Link>
        </nav>

        <div className="flex items-center gap-2 lg:hidden">
          <Link to="/agendar" className={buttonClasses({ size: 'sm' })}>
            Agendar
          </Link>
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex size-11 items-center justify-center rounded-brand text-text transition-colors duration-150 hover:bg-white/5"
          >
            {open ? (
              <X aria-hidden="true" className="size-6" />
            ) : (
              <Menu aria-hidden="true" className="size-6" />
            )}
          </button>
        </div>
      </div>

      <nav
        id={menuId}
        aria-label="Principal"
        hidden={!open}
        className="border-t border-white/5 bg-bg/95 px-4 pb-4 backdrop-blur lg:hidden"
      >
        <ul className="flex flex-col py-2">
          {anchors.map((a) => (
            <li key={a.id}>
              <Link
                to={`/#${a.id}`}
                className={cn(linkClass, 'block py-3 text-base')}
                onClick={close}
              >
                {a.label}
              </Link>
            </li>
          ))}
          <li>
            <NavLink to="/agenda" className={cn(linkClass, 'block py-3 text-base')} onClick={close}>
              Agenda
            </NavLink>
          </li>
        </ul>
      </nav>
    </header>
  );
}
