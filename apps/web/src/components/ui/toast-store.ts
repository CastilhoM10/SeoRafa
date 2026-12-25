/**
 * Toasts: call `toast('Salvo')`, `toast.success(...)` or `toast.error(...)` from anywhere
 * (handlers, mutations); render <Toaster /> once in the app shell.
 */
export type ToastTone = 'info' | 'success' | 'error';

export interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
  /** ms on screen (paused while hovered/focused or while the tab is hidden). */
  duration: number;
  leaving: boolean;
}

export interface ToastOptions {
  description?: string;
  duration?: number;
}

const MAX_VISIBLE = 3;
/** Same as the exit transition in globals.css (.ui-toast[data-leaving]). */
export const TOAST_EXIT_MS = 180;
const DEFAULT_MS: Record<ToastTone, number> = { info: 4000, success: 4000, error: 6000 };

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit(next: ToastItem[]) {
  items = next;
  for (const l of listeners) l();
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getToasts = (): ToastItem[] => items;

export function dismissToast(id: number): void {
  if (!items.some((t) => t.id === id && !t.leaving)) return;
  emit(items.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
  setTimeout(() => emit(items.filter((t) => t.id !== id)), TOAST_EXIT_MS);
}

function show(tone: ToastTone, title: string, opts: ToastOptions = {}): number {
  const id = nextId++;
  emit([
    ...items,
    {
      id,
      tone,
      title,
      description: opts.description,
      duration: opts.duration ?? DEFAULT_MS[tone],
      leaving: false,
    },
  ]);
  const visible = items.filter((t) => !t.leaving);
  for (const old of visible.slice(0, Math.max(0, visible.length - MAX_VISIBLE)))
    dismissToast(old.id);
  return id;
}

export const toast = Object.assign(
  (title: string, opts?: ToastOptions) => show('info', title, opts),
  {
    success: (title: string, opts?: ToastOptions) => show('success', title, opts),
    error: (title: string, opts?: ToastOptions) => show('error', title, opts),
    dismiss: dismissToast,
  },
);

/** Tests only. */
export function resetToasts(): void {
  items = [];
  nextId = 1;
}
