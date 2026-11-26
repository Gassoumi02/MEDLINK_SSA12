import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canGive, createPulseMap } from './pulse-engine';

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
