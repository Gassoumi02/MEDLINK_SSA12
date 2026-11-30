import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROJECTION, cameraFor, canGive, createPulseMap, project } from './pulse-engine';

/** A 2D context stand-in that records what was drawn. */
function fakeContext() {
  const calls: string[] = [];
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      return (..._args: unknown[]) => {
        calls.push(prop);
      };
    },
    set(target, prop: string, value) {
      target[prop] = value;
      return true;
    },
  });
  return { ctx, calls };
}

function mockReducedMotion(reduce: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
}

describe('pulse engine', () => {
  let original: typeof window.matchMedia;
  let calls: string[];

  beforeEach(() => {
    original = window.matchMedia;
    const fake = fakeContext();
    calls = fake.calls;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fake.ctx as unknown as CanvasRenderingContext2D);
  });
  afterEach(() => {
    window.matchMedia = original;
  });

  it('draws one still frame under reduced motion and never starts requestAnimationFrame', () => {
    mockReducedMotion(true);
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const canvas = document.createElement('canvas');
    const map = createPulseMap(canvas);
    map.start();

    expect(raf).not.toHaveBeenCalled();
    // The still frame has the land layer, donors, the ripple and the three routes.
    expect(calls).toContain('drawImage');
    expect(calls.filter((c) => c === 'arc').length).toBeGreaterThan(70);
    expect(calls).toContain('stroke');
    map.destroy();
  });

  it('animates with requestAnimationFrame when motion is allowed, and stops on stop()', () => {
    mockReducedMotion(false);
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const map = createPulseMap(document.createElement('canvas'));
    map.start();
    expect(raf).toHaveBeenCalledOnce();
    map.stop();
    expect(cancel).toHaveBeenCalledWith(1);
    map.destroy();
  });

  it('matches donors to recipients with the ABO/Rh table', () => {
    expect(canGive('O-', 'AB+')).toBe(true);
    expect(canGive('O-', 'O-')).toBe(true);
    expect(canGive('O+', 'O-')).toBe(false);
    expect(canGive('A+', 'B+')).toBe(false);
    expect(canGive('AB-', 'AB+')).toBe(true);
    expect(canGive('B-', 'AB-')).toBe(true);
  });
});

describe('pulse engine: the welcome answer', () => {
  let original: typeof window.matchMedia;
  let calls: string[];
  const tunis = { lat: 36.8065, lng: 10.1815 };
  const live = [
    { name: 'Hôpital Charles Nicolle', lat: 36.8024, lng: 10.1625, needs: [{ bloodGroup: 'O-' as const }] },
    { name: 'Hôpital Abderrahmen Mami', lat: 36.8625, lng: 10.1956, needs: [{ bloodGroup: 'A+' as const }] },
    { name: 'Hôpital Sahloul', lat: 35.8378, lng: 10.595, needs: [{ bloodGroup: 'B+' as const }] },
  ];

  beforeEach(() => {
    original = window.matchMedia;
    const fake = fakeContext();
    calls = fake.calls;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fake.ctx as unknown as CanvasRenderingContext2D);
  });
  afterEach(() => {
    window.matchMedia = original;
  });

  it('reports routes to the nearest hospitals the focused group can help, from live needs', () => {
    mockReducedMotion(true);
    const onRoutes = vi.fn();
    const map = createPulseMap(document.createElement('canvas'), { onRoutes });
    map.start();
    map.setLiveHospitals(live);
    map.setFocus({ bloodGroup: 'O-', you: tunis });
    const routes = onRoutes.mock.lastCall![0] as Array<{ name: string; km: number; live: boolean }>;
    expect(routes.map((r) => r.name)).toEqual(['Hôpital Charles Nicolle', 'Hôpital Abderrahmen Mami', 'Hôpital Sahloul']);
    expect(routes.every((r) => r.live)).toBe(true);
    expect(routes[0]!.km).toBeGreaterThan(1);
    expect(routes[0]!.km).toBeLessThan(3);

    map.setFocus({ bloodGroup: 'B+', you: tunis });
    expect((onRoutes.mock.lastCall![0] as Array<{ name: string }>).map((r) => r.name)).toEqual(['Hôpital Sahloul']);
    // Live data with no need AB+ can serve: no route, even though demo hospitals are still drawn.
    map.setFocus({ bloodGroup: 'AB+', you: tunis });
    expect(onRoutes).toHaveBeenLastCalledWith([]);
    map.setFocus(null);
    expect(onRoutes).toHaveBeenLastCalledWith([]);
    map.destroy();
  });

  it('falls back to the demo hospitals with setLiveHospitals(null)', () => {
    mockReducedMotion(true);
    const onRoutes = vi.fn();
    const map = createPulseMap(document.createElement('canvas'), { onRoutes });
    map.start();
    map.setLiveHospitals(live);
    map.setLiveHospitals(null);
    map.setFocus({ bloodGroup: 'O-', you: tunis });
    const routes = onRoutes.mock.lastCall![0] as Array<{ name: string; live: boolean }>;
    expect(routes).toHaveLength(3);
    expect(routes.some((r) => r.live)).toBe(false);
    map.destroy();
  });

  it('redraws a still frame when the focus changes under reduced motion, with the "You" pin and live badges', () => {
    mockReducedMotion(true);
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const map = createPulseMap(document.createElement('canvas'));
    map.start();
    map.setLiveHospitals(live);
    calls.length = 0;
    map.setFocus({ bloodGroup: 'O-', you: tunis });
    expect(raf).not.toHaveBeenCalled();
    expect(calls).toContain('drawImage');
    // "You" and the group badges are text.
    expect(calls.filter((c) => c === 'fillText').length).toBeGreaterThanOrEqual(4);
    calls.length = 0;
    map.setFocus({ bloodGroup: 'O-', you: tunis }); // same answer: nothing to redraw
    expect(calls).toHaveLength(0);
    map.destroy();
  });

  it('exports the projection so other surfaces can place points read-only', () => {
    expect(PROJECTION.latMax).toBe(37.2);
    expect(PROJECTION.lngMin).toBe(9.7);
    const cam = cameraFor(1440, 900, { layout: 'hero' });
    expect(cam.mode).toBe('hero');
    // The hero camera anchors Tunis in the upper-right third.
    const [x, y] = project(PROJECTION.anchor.lat, PROJECTION.anchor.lng, cam);
    expect(x).toBeCloseTo(1440 * 0.65, 5);
    expect(y).toBeCloseTo(900 * 0.26, 5);
    expect(project(37.2, 9.7)).toEqual([0, 0]);
    const map = createPulseMap(document.createElement('canvas'));
    expect(map.getCamera()).toHaveProperty('k');
    map.destroy();
  });
});
