import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Welcome } from './Welcome';

// jsdom has no canvas: the decorative map is covered by its own engine test.
vi.mock('@/brand/PulseMap', () => ({ PulseMap: () => <canvas aria-hidden="true" data-testid="pulse-map" /> }));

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

  it('explains how a donation travels in three ordered steps, with the map hidden from assistive tech', () => {
    render(<Welcome onRegister={() => {}} onLogin={() => {}} />);
    const sequence = screen.getByRole('region', { name: 'How a donation travels' });
    const steps = within(sequence).getAllByRole('listitem');
    expect(steps.map((s) => s.textContent)).toEqual([
      'A hospital posts a needO− for an emergency at Charles Nicolle.',
      'Nearby donors get an alertCompatible donors, nearest first.',
      'The donation reaches the stockRecorded the moment it is given.',
    ].map((t, i) => `${i + 1}${t}`));
    expect(screen.getByTestId('pulse-map').closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByText('Hospitals, pharmacies and admins sign in with the account MediLink gave them.')).toBeInTheDocument();
  });
});
