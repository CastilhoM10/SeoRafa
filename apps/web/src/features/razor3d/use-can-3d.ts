import { useEffect, useState } from 'react';

interface NetworkInformation {
  saveData?: boolean;
}

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Whether to load the 3D razor, and when: never with reduced motion, data saver or no
 * WebGL; otherwise once the browser is idle, so the page (and its LCP image) comes first
 * and the 3D chunk downloads after.
 */
export function useCan3D() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
    if (connection?.saveData) return;
    if (!hasWebGL()) return;

    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(() => setReady(true), { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(() => setReady(true), 1200);
    return () => clearTimeout(id);
  }, []);

  return ready;
}
