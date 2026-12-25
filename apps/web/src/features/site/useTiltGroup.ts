import { useEffect, useRef } from 'react';

const VARS = ['--rx', '--ry', '--gx', '--gy'] as const;

/**
 * Photos that tilt towards the mouse with a light reflection on them. One listener on the
 * list, not one per photo; each `[data-tilt]` item stays put and its `.tilt-surface` child
 * turns, so the hover target never slides from under the pointer. Mouse only, and off with
 * reduced motion.
 */
export function useTiltGroup<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || typeof window.matchMedia !== 'function') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let frame = 0;
    let current: HTMLElement | null = null;
    const reset = (el: HTMLElement) => {
      VARS.forEach((v) => el.style.removeProperty(v));
      delete el.dataset.tilting;
    };
    const onMove = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tilt]') : null;
      if (current && current !== el) reset(current);
      current = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty('--rx', `${((0.5 - py) * 7).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${((px - 0.5) * 9).toFixed(2)}deg`);
        el.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
        el.dataset.tilting = '';
      });
    };
    const onLeave = () => {
      cancelAnimationFrame(frame);
      if (current) reset(current);
      current = null;
    };
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return ref;
}
