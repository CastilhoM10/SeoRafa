import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { MagneticLink } from './MagneticLink';

describe('MagneticLink', () => {
  it('is one link with the label once, despite the rolling copy', () => {
    render(
      <MemoryRouter>
        <MagneticLink to="/agendar">Agende seu horário</MagneticLink>
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'Agende seu horário' });
    expect(link).toHaveAttribute('href', '/agendar');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});
