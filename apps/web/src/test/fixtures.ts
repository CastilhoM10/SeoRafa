import type { PublicBarber, PublicContent, PublicService } from '@seorafa/shared';

export const CONTENT: PublicContent = {
  hero: {
    title: 'Bem-vindo ao SeoRafa!',
    subtitle: 'Estilo e tradição.',
    ctaLabel: 'Agende seu horário',
  },
  about: { title: 'Nossa história', paragraphs: ['Primeiro parágrafo.', 'Segundo parágrafo.'] },
  contact: {
    address: 'R. São Paulo, 116 - Americana - SP',
    mapsUrl: 'https://maps.app.goo.gl/93eMTaTEA6eHGNwr8',
    phone: '(19) 99353-3123',
    phoneE164: '+5519993533123',
    instagram: 'seorafabarbearia',
  },
  hours: [
    { label: 'Terça a sexta', value: '09h às 19h' },
    { label: 'Sábado', value: '08h às 17h' },
  ],
  sections: ['hero', 'about', 'services', 'team', 'gallery', 'reviews', 'contact'],
};

export const SERVICE: PublicService = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Corte',
  description: 'Corte na tesoura ou máquina',
  priceCents: 4500,
  durationMin: 75,
};

export const barber = (over: Partial<PublicBarber> = {}): PublicBarber => ({
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Pardal',
  slug: 'pardal',
  bio: null,
  instagram: 'rafa_lopes019',
  photoUrl: null,
  serviceIds: [],
  ...over,
});
