import { useEffect, useRef } from 'react';
import type { LiveHospital, PulseFocus, PulseMap as Engine, PulseMapOptions } from './pulse-engine';

declare global {
  interface Window {
    /** Dev only: draw times of the pulse map, for profiling. */
    __pulseStats?: { draws: number[]; frames: number[] };
  }
}

/**
 * Decorative pulse map (see pulse-engine.ts). The engine is loaded on demand, so it stays out of the
 * main chunk; until it arrives the canvas is simply empty plum. Never focusable, never takes pointer events.
 *
 * `focus` makes the map answer for a blood group, `liveHospitals` replaces the demo hospitals with live ones
 * (`null` keeps the demo ones), and `onRoutes` hears which hospitals a route goes to. All three are optional.
 */
export function PulseMap({
  className,
  layout = 'auto',
  insetTop,
  glowColor,
  focus = null,
  liveHospitals = null,
  onRoutes,
}: { className?: string; focus?: PulseFocus | null; liveHospitals?: readonly LiveHospital[] | null } & Pick<
  PulseMapOptions,
  'layout' | 'insetTop' | 'glowColor' | 'onRoutes'
>) {
  const ref = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  // The latest values, so the engine (which loads later) starts with them and the effects stay cheap.
  const latest = useRef({ focus, liveHospitals, onRoutes });
  latest.current = { focus, liveHospitals, onRoutes };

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
      const map = createPulseMap(canvas, { layout, insetTop, glowColor, onFrame, onRoutes: (r) => latest.current.onRoutes?.(r) });
      if (latest.current.liveHospitals) map.setLiveHospitals(latest.current.liveHospitals);
      if (latest.current.focus) map.setFocus(latest.current.focus);
      map.start();
      engine.current = map;
      dispose = () => {
        map.destroy();
        engine.current = null;
      };
    });
    return () => {
      destroyed = true;
      dispose?.();
    };
  }, [layout, insetTop, glowColor]);

  useEffect(() => {
    engine.current?.setFocus(focus);
  }, [focus]);

  useEffect(() => {
    engine.current?.setLiveHospitals(liveHospitals);
  }, [liveHospitals]);

  return <canvas ref={ref} aria-hidden="true" className={className} style={{ pointerEvents: 'none', display: 'block' }} />;
}

export default PulseMap;
