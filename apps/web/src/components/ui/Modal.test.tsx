import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Modal } from './Modal';

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Cancelar agendamento?"
        description="Corte com Pardal"
      >
        <p>Corpo</p>
      </Modal>
    </>
  );
}

describe('Modal', () => {
  it('opens as a dialog named by its title and described by its description', async () => {
    render(<Harness />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); // closed <dialog> is hidden
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const dialog = screen.getByRole('dialog', { name: 'Cancelar agendamento?' });
    expect(dialog).toHaveAccessibleDescription('Corte com Pardal');
  });

  it('closes with the close button and with Esc (cancel), returning focus to the opener', async () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Abrir' });

    await userEvent.click(opener);
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();

    await userEvent.click(opener);
    screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(await screen.findByRole('button', { name: 'Abrir' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('a click on the backdrop closes; a click inside does not', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    await userEvent.click(screen.getByText('Corpo'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('dialog')); // target = the <dialog> = backdrop
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
