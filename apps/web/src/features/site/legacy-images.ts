/**
 * Images of the legacy site, converted to WebP (item 1.16). Temporary: the gallery and the
 * team photos move to Supabase Storage in phase 2 (itens 2.2–2.4).
 */
import hero960 from '@/assets/legacy/hero/fundo-960.webp';
import hero1920 from '@/assets/legacy/hero/fundo-1920.webp';
import about480 from '@/assets/legacy/about/seo-rafa-480.webp';
import about800 from '@/assets/legacy/about/seo-rafa-800.webp';
import logo from '@/assets/legacy/brand/logo-192.webp';
import pardal from '@/assets/legacy/team/pardal-480.webp';
import miguel from '@/assets/legacy/team/miguel-480.webp';
import joao from '@/assets/legacy/team/joao-480.webp';

export const LOGO_SRC = logo;

export const HERO_IMAGE = {
  src: hero1920,
  srcSet: `${hero960} 960w, ${hero1920} 1920w`,
  sizes: '100vw',
};

export const ABOUT_IMAGE = {
  src: about800,
  srcSet: `${about480} 480w, ${about800} 800w`,
  sizes: '(min-width: 768px) 40vw, 100vw',
};

/** Until the barbers upload their own photo (photoUrl), the legacy one, by slug. */
export const LEGACY_TEAM_PHOTOS: Record<string, string> = { pardal, miguel, joao };

const small = import.meta.glob<string>('@/assets/legacy/gallery/*-400.webp', {
  eager: true,
  import: 'default',
});
const large = import.meta.glob<string>('@/assets/legacy/gallery/*-640.webp', {
  eager: true,
  import: 'default',
});

export const GALLERY_IMAGES = Object.keys(small)
  .sort()
  .map((key) => {
    const s = small[key] ?? '';
    const l = large[key.replace('-400.webp', '-640.webp')] ?? s;
    return { src: l, srcSet: `${s} 400w, ${l} 640w` };
  });
