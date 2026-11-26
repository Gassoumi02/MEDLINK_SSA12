import { useEffect, useRef } from 'react';
import type { PulseMapOptions } from './pulse-engine';

declare global {
  interface Window {
    /** Dev only: draw times of the pulse map, for profiling. */
    __pulseStats?: { draws: number[]; frames: number[] };
  }
}

/**
 * Decorative pulse map (see pulse-engine.ts). The engine is loaded on demand, so it stays out of the
 * main chunk; until it arrives the canvas is simply empty plum. Never focusable, never takes pointer events.
 */
export function PulseMap({ className, layout = 'auto', insetTop }: { className?: string } & Pick<PulseMapOptions, 'layout' | 'insetTop'>) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let destroyed = false;
    let dispose: (() => void) | undefined;
    import('./pulse-engine').then(({ createPulseMap }) => {
      const canvas = ref.current;
      if (destroyed || !canvas) return;
      let onFrame: PulseMapOptions['onFrame'];
      if (import.meta.env.DEV) {
        const stats: { draws: number[]; frames: number[] } = { draws: [], frames: [] };
        window.__pulseStats = stats;
        let prev = 0;
        onFrame = (ms, now) => {
          stats.draws.push(ms);
          if (prev) stats.frames.push(now - prev);
          prev = now;
          if (stats.draws.length > 600) {
            stats.draws.splice(0, 300);
            stats.frames.splice(0, 300);
          }
        };
      }
      const map = createPulseMap(canvas, { layout, insetTop, onFrame });
      map.start();
      dispose = () => map.destroy();
    });
    return () => {
      destroyed = true;
      dispose?.();
    };
  }, [layout, insetTop]);

  return <canvas ref={ref} aria-hidden="true" className={className} style={{ pointerEvents: 'none', display: 'block' }} />;
}

export default PulseMap;
