import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PublicBarber, PublicContent, PublicService } from '@seorafa/shared';
import { barber, CONTENT, SERVICE } from '@/test/fixtures';
import { mockApi, renderApp } from '@/test/render-app';

afterEach(() => vi.unstubAllGlobals());

function api(
  opts: { content?: PublicContent; services?: PublicService[]; barbers?: PublicBarber[] } = {},
) {
  return mockApi((path) => {
    if (path === '/public/content') return { body: opts.content ?? CONTENT };
    if (path === '/public/services') return { body: { items: opts.services ?? [SERVICE] } };
    if (path === '/public/barbers') return { body: { items: opts.barbers ?? [barber()] } };
    return undefined;
  });
}

const sectionTitles = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);

describe('HomePage', () => {
  it('renders the enabled sections in the owner’s order', async () => {
    api({ content: { ...CONTENT, sections: ['hero', 'contact', 'about'] } });
    renderApp('/');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bem-vindo ao SeoRafa!' }),
    ).toBeInTheDocument();
    expect(sectionTitles()).toEqual(['Venha nos visitar', 'Nossa história']);
    expect(screen.queryByText('Serviços e preços')).not.toBeInTheDocument();
    expect(document.title).toBe('SeoRafa · Barbearia em Americana/SP');
  });

  it('hero calls to action go to /agendar and /agenda', async () => {
    api();
    renderApp('/');
    const hero = (await screen.findByRole('heading', { level: 1 })).closest('section');
    if (!hero) throw new Error('hero section');
    expect(within(hero).getByRole('link', { name: 'Agende seu horário' })).toHaveAttribute(
      'href',
      '/agendar',
    );
    expect(within(hero).getByRole('link', { name: 'Ver horários livres' })).toHaveAttribute(
      'href',
      '/agenda',
    );
  });

  it('services: price in BRL, duration, and a link that preselects the service', async () => {
    api();
    renderApp('/');
    const link = await screen.findByRole('link', { name: 'Agendar Corte' });
    expect(link).toHaveAttribute('href', `/agendar?service=${SERVICE.id}`);
    // Testing Library collapses the NBSP of the page text into a plain space.
    expect(screen.getByText('R$ 45,00')).toBeInTheDocument();
    expect(screen.getByText('1h 15min')).toBeInTheDocument();
  });

  it('services: an empty list points to WhatsApp', async () => {
    api({ services: [] });
    renderApp('/');
    const link = await screen.findByRole('link', { name: 'Perguntar pelo WhatsApp' });
    expect(link).toHaveAttribute('href', 'https://wa.me/5519993533123');
  });

  it('team: own photo first, then the legacy one by slug, then initials', async () => {
    api({
      barbers: [
        barber({
          id: '33333333-3333-4333-8333-333333333331',
          name: 'Miguel',
          slug: 'miguel',
          instagram: 'miguelmsvn',
          photoUrl: 'https://cdn.x/m.webp',
        }),
        barber(),
        barber({
          id: '33333333-3333-4333-8333-333333333332',
          name: 'Novo Barbeiro',
          slug: 'novo',
          instagram: null,
        }),
      ],
    });
    renderApp('/');
    expect(await screen.findByRole('img', { name: 'Foto de Miguel' })).toHaveAttribute(
      'src',
      'https://cdn.x/m.webp',
    );
    expect(screen.getByRole('img', { name: 'Foto de Pardal' }).getAttribute('src')).toMatch(
      /pardal-480/,
    );
    expect(screen.queryByRole('img', { name: 'Foto de Novo Barbeiro' })).not.toBeInTheDocument();
    expect(screen.getByText('NB')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '@rafa_lopes019' })).toHaveAttribute(
      'href',
      'https://www.instagram.com/rafa_lopes019/',
    );
    expect(screen.getByRole('link', { name: 'Agendar com Pardal' })).toHaveAttribute(
      'href',
      '/agendar?barber=22222222-2222-4222-8222-222222222222',
    );
  });

  it('gallery: 17 lazy images with alt text', async () => {
    api();
    renderApp('/');
    const gallery = (await screen.findByRole('heading', { name: 'Nossos trabalhos' })).closest(
      'section',
    );
    if (!gallery) throw new Error('gallery');
    const imgs = within(gallery).getAllByRole('img');
    expect(imgs).toHaveLength(17);
    for (const img of imgs) expect(img).toHaveAttribute('loading', 'lazy');
    expect(imgs[0]).toHaveAccessibleName('Trabalho da SeoRafa, foto 1 de 17');
    expect(within(gallery).getByRole('link', { name: /Mais cortes no Instagram/ })).toHaveAttribute(
      'href',
      'https://www.instagram.com/seorafabarbearia/',
    );
  });

  it('contact: maps, WhatsApp, phone and Instagram links, and the opening hours', async () => {
    api();
    renderApp('/');
    const contact = (await screen.findByRole('heading', { name: 'Venha nos visitar' })).closest(
      'section',
    );
    if (!contact) throw new Error('contact');
    const c = within(contact);
    expect(c.getByRole('link', { name: /Abrir no Maps/ })).toHaveAttribute(
      'href',
      CONTENT.contact.mapsUrl,
    );
    expect(c.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute(
      'href',
      'https://wa.me/5519993533123',
    );
    expect(c.getByRole('link', { name: /\(19\) 99353-3123/ })).toHaveAttribute(
      'href',
      'tel:+5519993533123',
    );
    expect(c.getByText('Terça a sexta')).toBeInTheDocument();
    expect(c.getByText('08h às 17h')).toBeInTheDocument();
  });

  it('when the content fails: an alert with a retry that works', async () => {
    let fail = true;
    mockApi((path) => {
      if (path === '/public/content') return fail ? { status: 500, body: {} } : { body: CONTENT };
      if (path === '/public/services') return { body: { items: [] } };
      if (path === '/public/barbers') return { body: { items: [] } };
      return undefined;
    });
    renderApp('/');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar a página',
    );
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bem-vindo ao SeoRafa!' }),
    ).toBeInTheDocument();
  });
});

describe('Site header and footer', () => {
  it('the mobile menu opens, closes with Esc (focus back on the button) and on a link', async () => {
    api();
    renderApp('/');
    const toggle = await screen.findByRole('button', { name: 'Abrir menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAccessibleName('Fechar menu');
    const menu = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(menu).toBeVisible();
    if (!menu) throw new Error('menu');

    // Esc from inside the menu: the link disappears, so focus must go back to the button.
    within(menu).getByRole('link', { name: 'Sobre' }).focus();
    await userEvent.keyboard('{Escape}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();

    await userEvent.click(toggle);
    await userEvent.click(within(menu).getByRole('link', { name: 'Serviços' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('a skip link to the content, the privacy page and the Castilho Solutions credit', async () => {
    api();
    renderApp('/');
    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute(
      'href',
      '#conteudo',
    );
    expect(await screen.findByRole('link', { name: 'Política de privacidade' })).toHaveAttribute(
      'href',
      '/privacidade',
    );
    expect(screen.getByRole('link', { name: 'Castilho Solutions' })).toHaveAttribute(
      'href',
      'https://castilhosolutions.cloud',
    );
  });
});
