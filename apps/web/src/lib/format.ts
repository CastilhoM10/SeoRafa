/** Display formatting (seção 19: money in cents in the data, formatted only in the UI). */

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 4500 → "R$ 45,00". */
export const formatPrice = (cents: number): string => brl.format(cents / 100);

/** 30 → "30 min" · 60 → "1h" · 75 → "1h 15min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

/** "+5519993533123" → "https://wa.me/5519993533123". */
export const whatsappUrl = (e164: string): string => `https://wa.me/${e164.replace(/\D/g, '')}`;

export const instagramUrl = (handle: string): string => `https://www.instagram.com/${handle}/`;
