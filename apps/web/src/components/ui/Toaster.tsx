import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { cn } from './cn';
import {
  dismissToast,
  getToasts,
  subscribeToasts,
  type ToastItem,
  type ToastTone,
} from './toast-store';

const icons: Record<ToastTone, typeof Info> = {
  info: Info,
  success: CircleCheck,
  error: CircleAlert,
};
const iconColors: Record<ToastTone, string> = {
  info: 'text-primary',
  success: 'text-success',
  error: 'text-danger-text',
};

/** Render once, near the root. Bottom centre on phones, bottom right on larger screens. */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getToasts);
  return (
    <section
      aria-label="Notificações"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50"
    >
      <ol
        aria-live="polite"
        className="flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-end"
      >
        {toasts.map((t) => (
          <ToastView key={t.id} toast={t} />
        ))}
      </ol>
    </section>
  );
}

function ToastView({ toast: t }: { toast: ToastItem }) {
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(() => document.visibilityState === 'hidden');
  const remaining = useRef(t.duration);

  // A hidden tab does not use up the toast's time.
  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (paused || hidden || t.leaving) return;
    const startedAt = Date.now();
    const timer = setTimeout(() => dismissToast(t.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt;
    };
  }, [paused, hidden, t.leaving, t.id]);

  const Icon = icons[t.tone];
  return (
    <li
      role={t.tone === 'error' ? 'alert' : 'status'}
      data-leaving={t.leaving || undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cn(
        'ui-toast pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-brand border border-white/10 bg-surface p-4 shadow-brand',
      )}
    >
      <Icon aria-hidden="true" className={cn('mt-0.5 size-5 shrink-0', iconColors[t.tone])} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm font-medium text-text">{t.title}</p>
        {t.description && <p className="text-sm text-muted">{t.description}</p>}
      </div>
      <button
        type="button"
        onClick={() => dismissToast(t.id)}
        aria-label="Fechar notificação"
        className="-mt-1 -mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-brand text-muted transition-colors duration-150 hover:bg-white/5 hover:text-text"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}
