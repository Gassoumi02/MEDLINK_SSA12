import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// setup.tsx stubs the PulseMap component everywhere; here the real one talks to a fake engine.
vi.unmock('@/brand/PulseMap');
const engine = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  destroy: vi.fn(),
  renderStill: vi.fn(),
  setFocus: vi.fn(),
  setLiveHospitals: vi.fn(),
  getCamera: vi.fn(),
  options: undefined as unknown,
}));
vi.mock('./pulse-engine', () => ({
  createPulseMap: (_canvas: HTMLCanvasElement, options: unknown) => {
    engine.options = options;
    return engine;
  },
}));

import { PulseMap } from './PulseMap';

describe('PulseMap', () => {
  it('hands focus and live hospitals to the engine once it loads, and on every change', async () => {
    const live = [{ name: 'Hôpital Charles Nicolle', lat: 36.8024, lng: 10.1625, needs: [{ bloodGroup: 'O-' as const }] }];
    const focus = { bloodGroup: 'O-' as const, you: { lat: 36.8065, lng: 10.1815 } };
    const onRoutes = vi.fn();
    const { rerender, unmount } = render(<PulseMap focus={focus} liveHospitals={live} onRoutes={onRoutes} />);
    await waitFor(() => expect(engine.start).toHaveBeenCalled());
    expect(engine.setLiveHospitals).toHaveBeenCalledWith(live);
    expect(engine.setFocus).toHaveBeenCalledWith(focus);

    const next = { bloodGroup: 'AB+' as const, you: focus.you };
    rerender(<PulseMap focus={next} liveHospitals={null} onRoutes={onRoutes} />);
    expect(engine.setFocus).toHaveBeenLastCalledWith(next);
    expect(engine.setLiveHospitals).toHaveBeenLastCalledWith(null);

    // The engine's route callback reaches the latest onRoutes prop.
    (engine.options as { onRoutes: (r: unknown[]) => void }).onRoutes([]);
    expect(onRoutes).toHaveBeenCalledWith([]);
    unmount();
    expect(engine.destroy).toHaveBeenCalled();
  });
});
