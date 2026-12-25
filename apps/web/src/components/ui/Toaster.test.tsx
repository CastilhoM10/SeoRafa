import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from './Toaster';
import { resetToasts, toast, TOAST_EXIT_MS } from './toast-store';

beforeEach(() => {
  vi.useFakeTimers();
  resetToasts();
});
afterEach(() => vi.useRealTimers());

/** Synchronous act (React 19 returns a thenable even then: nothing to await). */
const run = (fn: () => void) => void act(fn);
const advance = (ms: number) => run(() => vi.advanceTimersByTime(ms));

describe('toast / Toaster', () => {
  it('shows a status toast that disappears after its duration', () => {
    render(<Toaster />);
    run(() => void toast.success('Agendamento confirmado', { description: 'Terça às 10:00' }));
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Agendamento confirmado');
    expect(status).toHaveTextContent('Terça às 10:00');

    advance(3999);
    expect(screen.getByRole('status')).toBeInTheDocument();
    advance(1 + TOAST_EXIT_MS);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('errors are alerts and stay longer (6s)', () => {
    render(<Toaster />);
    run(() => void toast.error('Este horário não está mais disponível'));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    advance(5000 + TOAST_EXIT_MS);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    advance(1000 + TOAST_EXIT_MS);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('pauses while hovered and resumes with the time it had left', () => {
    render(<Toaster />);
    run(() => void toast('Horários atualizados'));
    advance(3000);
    fireEvent.mouseEnter(screen.getByRole('status'));
    advance(10_000);
    expect(screen.getByRole('status')).toBeInTheDocument();
    fireEvent.mouseLeave(screen.getByRole('status'));
    advance(900);
    expect(screen.getByRole('status')).toBeInTheDocument();
    advance(100 + TOAST_EXIT_MS);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('the close button dismisses it', () => {
    render(<Toaster />);
    run(() => void toast('Salvo'));
    fireEvent.click(screen.getByRole('button', { name: 'Fechar notificação' }));
    advance(TOAST_EXIT_MS);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps at most 3 on screen, dropping the oldest', () => {
    render(<Toaster />);
    run(() => {
      for (const t of ['1', '2', '3', '4']) toast(t);
    });
    advance(TOAST_EXIT_MS);
    expect(screen.getAllByRole('status').map((s) => s.textContent)).toEqual(['2', '3', '4']);
  });
});
