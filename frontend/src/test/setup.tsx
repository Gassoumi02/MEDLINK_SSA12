import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import { server } from './server';
import { toast } from '@/ui/toast-store';

// findBy / waitFor: allow for a busy machine running every suite in parallel.
configure({ asyncUtilTimeout: 4000 });

// Leaflet needs a real layout engine: tests get a plain stand-in that still lists the pins.
vi.mock('@/ui/MapView', () => ({
  MapView: ({ pins }: { pins: Array<{ id: string; label?: string }> }) => (
    <div data-testid="map">{pins.map((p) => p.label ?? p.id).join(', ')}</div>
  ),
}));

// jsdom has no canvas: the decorative pulse map (role screens) is covered by its own engine test.
vi.mock('@/brand/PulseMap', () => ({ PulseMap: () => <canvas aria-hidden="true" data-testid="pulse-map" /> }));

// jsdom has no matchMedia: behave like a desktop browser (sidebar, centred sheets).
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: query.includes('min-width'),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }),
});
// React Router builds a Request with jsdom's AbortSignal, which Node's undici rejects.
const NodeRequest = globalThis.Request;
globalThis.Request = class extends NodeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(input, init ? { ...init, signal: undefined } : init);
  }
} as typeof Request;
window.scrollTo = (() => {}) as typeof window.scrollTo;

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  toast.clear();
  // Sign-up role, Keycloak client and the role accent belong to one test only.
  window.sessionStorage.clear();
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-role');
});
afterAll(() => server.close());
