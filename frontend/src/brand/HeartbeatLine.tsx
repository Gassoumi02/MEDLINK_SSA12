import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { brand } from './tokens';

const H = 44;
const BASE = 27;

/** Flat, one P-QRS-T complex at `s`, then flat to the right edge `w`. */
function ecgPath(w: number, s: number): string {
  return [
    `M0 ${BASE}`,
    `H${s}`,
    `q8 -7 16 0`, // P
    `h10`,
    `l4 4`, // Q
    `l7 -31`, // R
    `l7 37`, // S
    `l5 -10`,
    `h20`,
    `q10 -12 20 0`, // T
    `H${Math.max(w, s + 120)}`,
  ].join(' ');
}

const prefersReduced = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The heartbeat under the headline: a flat line, one ECG spike, then a line that runs on to the right
 * edge and fades into the route colours of the map. Draws once on load (900 ms); drawn at once under reduced motion.
 */
export function HeartbeatLine({ className, spikeAt = 96 }: { className?: string; spikeAt?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const [width, setWidth] = useState(0);
  const [reduced] = useState(prefersReduced);
  const gradientId = `ecg-${useId().replace(/:/g, '')}`;

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setWidth(Math.round(el.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ready = width > 0;
  useEffect(() => {
    const p = path.current;
    if (!ready || reduced || !p || typeof p.animate !== 'function') return;
    const anim = p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
      duration: 900,
      delay: 150,
      easing: 'cubic-bezier(.55,0,.25,1)',
      fill: 'both',
    });
    return () => anim.cancel();
  }, [ready, reduced]);

  const w = width || 1;
  return (
    <div ref={wrap} className={className} aria-hidden="true">
      <svg width="100%" height={H} viewBox={`0 0 ${w} ${H}`} preserveAspectRatio="xMinYMid meet" style={{ display: 'block', overflow: 'visible' }}>
        <defs>
          <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1={spikeAt + 90} y1="0" x2={w} y2="0">
            <stop offset="0" stopColor={brand.arterialGlow} />
            <stop offset="0.3" stopColor={brand.arterialGlow} stopOpacity="0.5" />
            <stop offset="1" stopColor={brand.oxygenLight} stopOpacity="0.3" />
          </linearGradient>
        </defs>
        {ready && (
          <path
            ref={path}
            d={ecgPath(w, spikeAt)}
            pathLength={1}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="1 1"
            strokeDashoffset={reduced ? 0 : 1}
            data-drawn={reduced ? 'immediate' : 'animated'}
          />
        )}
      </svg>
    </div>
  );
}
