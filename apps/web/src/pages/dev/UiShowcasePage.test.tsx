import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Toaster } from '@/components/ui';
import { UiShowcasePage } from './UiShowcasePage';

describe('UiShowcasePage (smoke)', () => {
  it('renders every component and opens the modal and a toast', async () => {
    render(
      <>
        <UiShowcasePage />
        <Toaster />
      </>,
    );
    expect(screen.getByRole('heading', { name: 'Componentes' })).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Cancelado pelo cliente')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Abrir modal' }));
    expect(screen.getByRole('dialog', { name: 'Cancelar agendamento?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Manter' }));

    await userEvent.click(screen.getByRole('button', { name: 'Toast de erro' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Este horário não está mais disponível',
    );
  });
});
