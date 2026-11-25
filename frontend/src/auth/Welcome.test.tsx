import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Welcome } from './Welcome';

describe('Welcome', () => {
  it('offers account creation and sign in', async () => {
    const onRegister = vi.fn();
    const onLogin = vi.fn();
    render(<Welcome onRegister={onRegister} onLogin={onLogin} />);

    expect(screen.getByRole('heading', { level: 1, name: /give blood where it counts/i })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /create donor account/i }));
    expect(onRegister).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(onLogin).toHaveBeenCalledOnce();
  });
});
