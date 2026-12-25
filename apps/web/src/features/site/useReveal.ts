import { useEffect, useRef, useState } from 'react';

/**
 * Fade-up when the element first enters the viewport (seção 13). Seen once per visit, so
 * a short, gentle entrance is fine. Without IntersectionObserver the content just shows.
 */
export function useReveal<T extends Element>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  return { ref, 'data-visible': visible || undefined } as const;
}
