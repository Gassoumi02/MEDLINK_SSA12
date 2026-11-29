import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useMotionValueEvent, type MotionValue } from 'framer-motion';
import { brand } from '@/brand/tokens';
import { AMIRA, CHARLES_NICOLLE, COAST_PATH, CROWD, LAND_PATH, NEAREST_THREE, OTHER_HOSPITALS, toWorld, type LatLng } from './geo';
import { cameraAt, finalScreen, sceneAt, type StageLayout } from './timeline';
import { DEMO_DONORS } from '@/brand/pulse-engine';

/** Zero-length round-capped segments: dots that keep their screen size whatever the zoom (non-scaling stroke). */
const dots = (pts: readonly LatLng[]) =>
  pts
    .map((p) => {
      const [x, y] = toWorld(p);
      return `M${x.toFixed(4)} ${y.toFixed(4)}l0.00001 0`;
    })
    .join('');

const CROWD_D = dots(CROWD);
const DONORS_D = dots(DEMO_DONORS.filter((d) => !NEAREST_THREE.includes(d)));
const NEAREST_D = dots(NEAREST_THREE);
const OTHER_H_D = dots(OTHER_HOSPITALS);
const CN_D = dots([CHARLES_NICOLLE]);

/**
 * The map of the story: coast, donors and Charles Nicolle in world units under one camera transform
 * (repainted only while the zoom runs), plus a screen-space layer for the ring, the lit donors and the route.
 * Driven imperatively from the progress motion value: no React render per frame.
 */
export function MapScene({ progress, layout }: { progress: MotionValue<number>; layout: StageLayout }) {
  const tiltRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<SVGGElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const glowRef = useRef<SVGCircleElement>(null);
  const routeRef = useRef<SVGPathElement>(null);
  const litRefs = useRef<(SVGGElement | null)[]>([]);
  const last = useRef({ zoom: -1, tilt: -1 });

  const geo = useMemo(() => {
    const [hx, hy] = [layout.hx, layout.hy];
    const lit = NEAREST_THREE.map((d) => finalScreen(d, layout));
    const [ax, ay] = finalScreen(AMIRA, layout);
    const far = Math.max(...lit.map(([x, y]) => Math.hypot(x - hx, y - hy)));
    // The route bows slightly, like a street map trip rather than a ruler line.
    const mx = (ax + hx) / 2 + (hy - ay) * 0.35;
    const my = (ay + hy) / 2 + (ax - hx) * 0.35;
    return { hx, hy, lit, ax, ay, ringR: far + 22 * layout.k + 8, route: `M${ax} ${ay}Q${mx} ${my} ${hx} ${hy}` };
  }, [layout]);

  const paint = useCallback(
    (p: number) => {
      const sc = sceneAt(p);
      if (sc.zoom !== last.current.zoom) {
        const c = cameraAt(sc.zoom, layout);
        worldRef.current?.setAttribute('transform', `translate(${c.tx.toFixed(2)} ${c.ty.toFixed(2)}) scale(${c.s.toFixed(3)})`);
        last.current.zoom = sc.zoom;
      }
      if (sc.tilt !== last.current.tilt && tiltRef.current) {
        tiltRef.current.style.transform = sc.tilt > 0.01 ? `perspective(1100px) rotateX(${sc.tilt.toFixed(2)}deg)` : 'none';
        last.current.tilt = sc.tilt;
      }
      const ring = ringRef.current;
      if (ring) {
        ring.style.transform = `scale(${Math.max(0.001, sc.ring)})`;
        ring.style.opacity = String(sc.ring > 0 ? sc.ringFade * (1 - 0.55 * sc.ring) : 0);
      }
      litRefs.current.forEach((g, i) => {
        if (!g) return;
        const v = sc.lit[i]!;
        g.style.opacity = String(v);
        g.style.transform = `scale(${0.4 + 0.6 * v})`;
      });
      if (routeRef.current) {
        routeRef.current.style.strokeDashoffset = String(1 - sc.route);
        routeRef.current.style.opacity = sc.route > 0 ? '1' : '0';
      }
      if (glowRef.current) glowRef.current.style.opacity = String(sc.landed * (0.35 + 0.65 * Math.max(sc.ring * sc.ringFade, sc.arrive)));
    },
    [layout],
  );

  useLayoutEffect(() => {
    last.current = { zoom: -1, tilt: -1 };
    paint(progress.get());
  }, [paint, progress]);
  useMotionValueEvent(progress, 'change', paint);

  const fill = { transformBox: 'fill-box', transformOrigin: 'center' } as const;
  const { w, h } = layout;
  const dot = layout.narrow ? 0.8 : 1;

  return (
    <>
      <div ref={tiltRef} className="absolute inset-0 [transform-origin:50%_62%] lg:[mask-image:linear-gradient(to_right,black_72%,transparent)]">
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 block">
          <g ref={worldRef}>
            <path d={LAND_PATH} fill="rgba(255,255,255,.035)" />
            <path d={COAST_PATH} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth={1.25} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <path d={CROWD_D} stroke={brand.oxygen} strokeOpacity={0.45} strokeWidth={3 * dot} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <path d={DONORS_D} stroke={brand.oxygen} strokeOpacity={0.75} strokeWidth={4 * dot} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <path d={NEAREST_D} stroke={brand.oxygen} strokeOpacity={0.75} strokeWidth={4 * dot} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <path d={OTHER_H_D} stroke={brand.arterialGlow} strokeOpacity={0.55} strokeWidth={6 * dot} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <path d={CN_D} stroke={brand.arterialGlow} strokeWidth={10 * dot} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>
      </div>

      {/* Screen space, valid once the zoom has landed (everything here starts after it). */}
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 block">
        <defs>
          <radialGradient id="journey-glow">
            <stop offset="0" stopColor={brand.arterialGlow} stopOpacity={0.55} />
            <stop offset="1" stopColor={brand.arterialGlow} stopOpacity={0} />
          </radialGradient>
          <linearGradient id="journey-route" gradientUnits="userSpaceOnUse" x1={geo.ax} y1={geo.ay} x2={geo.hx} y2={geo.hy}>
            <stop offset="0" stopColor={brand.oxygenLight} />
            <stop offset="1" stopColor={brand.arterialGlow} />
          </linearGradient>
        </defs>
        <circle ref={glowRef} cx={geo.hx} cy={geo.hy} r={46 * layout.k + 18} fill="url(#journey-glow)" style={{ opacity: 0 }} />
        <circle
          ref={ringRef}
          cx={geo.hx}
          cy={geo.hy}
          r={geo.ringR}
          fill="rgba(255,55,95,.06)"
          stroke={brand.arterialGlow}
          strokeWidth={1.5}
          style={{ ...fill, opacity: 0 }}
        />
        <path
          ref={routeRef}
          d={geo.route}
          pathLength={1}
          fill="none"
          stroke="url(#journey-route)"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeDasharray="1 1"
          style={{ strokeDashoffset: 1, opacity: 0 }}
        />
        {geo.lit.map(([x, y], i) => (
          <g
            key={i}
            ref={(el) => {
              litRefs.current[i] = el;
            }}
            style={{ ...fill, opacity: 0 }}
          >
            <circle cx={x} cy={y} r={13 * dot} fill={brand.oxygenLight} fillOpacity={0.18} />
            <circle cx={x} cy={y} r={5.5 * dot} fill={brand.oxygenLight} stroke="#fff" strokeOpacity={0.9} strokeWidth={1.5} />
          </g>
        ))}
      </svg>
    </>
  );
}
