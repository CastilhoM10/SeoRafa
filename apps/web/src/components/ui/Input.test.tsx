import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Input, Textarea } from './Input';
import { Select } from './Select';

describe('Input', () => {
  it('is labelled and described by its hint', () => {
    render(<Input label="Telefone" hint="Para a barbearia falar com você" optional />);
    const input = screen.getByLabelText(/Telefone/);
    expect(input).toHaveAccessibleDescription('Para a barbearia falar com você');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(screen.getByText('(opcional)')).toBeInTheDocument();
  });

  it('an error marks it invalid and replaces the hint in the description', () => {
    render(<Input label="E-mail" hint="Dica" error="Informe um e-mail válido" />);
    const input = screen.getByLabelText('E-mail');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Informe um e-mail válido');
    expect(screen.queryByText('Dica')).not.toBeInTheDocument();
  });

  it('passes ref and events through (React Hook Form registers it)', async () => {
    const onChange = vi.fn();
    const ref = { current: null as HTMLInputElement | null };
    render(<Input label="Nome" ref={ref} onChange={onChange} />);
    await userEvent.type(screen.getByLabelText('Nome'), 'Ana');
    expect(onChange).toHaveBeenCalledTimes(3);
    expect(ref.current?.value).toBe('Ana');
  });

  it('two fields get different ids', () => {
    render(
      <>
        <Input label="A" />
        <Textarea label="B" />
      </>,
    );
    expect(screen.getByLabelText('A').id).not.toBe(screen.getByLabelText('B').id);
  });
});

describe('Select', () => {
  it('labelled native select with a placeholder option', async () => {
    const onChange = vi.fn();
    render(
      <Select label="Serviço" placeholder="Selecione…" defaultValue="" onChange={onChange}>
        <option value="corte">Corte</option>
      </Select>,
    );
    const select = screen.getByLabelText('Serviço');
    expect(select).toHaveDisplayValue('Selecione…');
    await userEvent.selectOptions(select, 'corte');
    expect(select).toHaveValue('corte');
    expect(onChange).toHaveBeenCalledOnce();
  });
});
