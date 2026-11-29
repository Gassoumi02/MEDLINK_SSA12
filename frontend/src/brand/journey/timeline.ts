/**
 * The journey of one bag, as pure functions of scroll progress (0 → 1). WELCOME-EXPANSION-SPEC.md, Act 2 story.
 * Everything the stage draws comes from here, so a progress value always gives the same picture.
 */
import { CHARLES_NICOLLE, REGION, toWorld } from './geo';

export interface Step {
  /** Progress where the step starts and ends. */
  from: number;
  to: number;
  /** The spec's caption, exactly (it is the step's heading). */
  caption: string;
  /** One supporting line under the caption. */
  detail: string;
}

export const STEPS: readonly Step[] = [
  { from: 0, to: 0.15, caption: '08:12. Charles Nicolle runs short of O−.', detail: 'O− can be given to any patient, so emergencies reach for it first.' },
  { from: 0.15, to: 0.35, caption: 'The hospital posts a need in one tap.', detail: '4 units of O−, critical. It is live for donors at once.' },
  { from: 0.35, to: 0.6, caption: 'The nearest compatible donors get an alert.', detail: 'Only donors whose blood the patient can receive, nearest first.' },
  { from: 0.6, to: 0.8, caption: 'Amira books 10:00, 1.8 km away.', detail: 'She picks a time in the alert itself. The hospital sees her booking.' },
  { from: 0.8, to: 1, caption: 'Recorded the moment it is given. The stock updates itself.', detail: 'O− at Charles Nicolle goes from 2 units to 3. Nobody retypes it.' },
];

/** Which step (0–4) a progress value belongs to. */
export function stageAt(progress: number): number {
  const p = clamp01(progress);
  for (let i = STEPS.length - 1; i >= 0; i--) if (p >= STEPS[i]!.from) return i;
  return 0;
}

/** The O− units on the hospital's stock tile: 2 until the donation is recorded, then 3. */
export const STOCK_BEFORE = 2;
export const STOCK_AFTER = 3;
export const COUNT_AT = 0.9;
export const stockAt = (progress: number) => (progress >= COUNT_AT ? STOCK_AFTER : STOCK_BEFORE);

/** Progress used for each still frame under reduced motion. */
export const STILL_FRAMES = [0, 0.3, 0.58, 0.79, 1] as const;

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Smoothstep of `t` between a and b. */
export const ramp = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};

/** Every animated quantity of the stage at a progress value (0–1 each unless said otherwise). */
export function sceneAt(progress: number) {
  const p = clamp01(progress);
  const zoom = ramp(0, 0.15, p);
  return {
    zoom,
    /** Degrees: the map tilts back during the zoom only. */
    tilt: 35 * Math.sin(Math.PI * zoom),
    card: ramp(0.17, 0.25, p),
    ring: ramp(0.36, 0.47, p),
    ringFade: 1 - ramp(0.5, 0.6, p),
    /** Nearest donor first. */
    lit: [0, 1, 2].map((i) => ramp(0.4 + i * 0.03, 0.43 + i * 0.03, p)),
    phone: ramp(0.46, 0.55, p) * (1 - ramp(0.8, 0.86, p)),
    booking: ramp(0.61, 0.67, p),
    slotPicked: ramp(0.67, 0.7, p),
    route: ramp(0.66, 0.78, p),
    /** Lights the hospital glow while blood is on its way and given. */
    arrive: ramp(0.76, 0.8, p),
    /** The hospital's glow and the screen-space layer exist once the camera has landed. */
    landed: ramp(0.12, 0.16, p),
    stock: ramp(0.8, 0.86, p),
    drop: ramp(0.84, COUNT_AT, p),
    count: stockAt(p),
  };
}
export type Scene = ReturnType<typeof sceneAt>;

/* ---------------- Camera and layout (stage pixels) ---------------- */

export interface StageLayout {
  w: number;
  h: number;
  /** Narrow stage (phones): the need card steps aside when the phone mockup comes in. */
  narrow: boolean;
  /** Scale of the HTML overlays (need card, stock tile). */
  k: number;
  /** Where Charles Nicolle sits once the zoom ends. */
  hx: number;
  hy: number;
  /** Final zoom, px per world unit (degree of latitude). */
  s1: number;
  phoneH: number;
}

export function layoutFor(w: number, h: number): StageLayout {
  const narrow = w < 640;
  const k = narrow ? Math.min(1, w / 520, h / 640) : Math.min(1, w / 760, h / 820);
  const hx = w * (narrow ? 0.3 : 0.36);
  const hy = h * (narrow ? 0.46 : 0.5);
  // The final frame shows about 0.15° of latitude across 70 % of the stage: Greater Tunis and its coast.
  const s1 = (Math.min(h, w * 1.1) * 0.7) / 0.15;
  const phoneH = Math.min(narrow ? h * 0.92 : h * 0.72, 600);
  return { w, h, narrow, k, hx, hy, s1, phoneH };
}

export interface Camera {
  s: number;
  tx: number;
  ty: number;
}

/**
 * Zoom from the whole region to Tunis. The scale moves geometrically and the focus follows it so the
 * zoom reads as one steady push in (screen = world * s + t).
 */
export function cameraAt(zoom: number, l: StageLayout): Camera {
  const s0 = Math.min(l.w / REGION.w, l.h / REGION.h) * 0.92;
  const s = s0 * Math.pow(l.s1 / s0, zoom);
  const u = l.s1 === s0 ? zoom : (1 - s0 / s) / (1 - s0 / l.s1);
  const [hx, hy] = toWorld(CHARLES_NICOLLE);
  const cx = REGION.w / 2 + (hx - REGION.w / 2) * u;
  const cy = REGION.h / 2 + (hy - REGION.h / 2) * u;
  const ax = l.w / 2 + (l.hx - l.w / 2) * u;
  const ay = l.h / 2 + (l.hy - l.h / 2) * u;
  return { s, tx: ax - cx * s, ty: ay - cy * s };
}

/** Screen position of a place in the final (zoomed-in) frame. */
export function finalScreen(at: readonly [number, number], l: StageLayout): [number, number] {
  const c = cameraAt(1, l);
  const [x, y] = toWorld(at);
  return [x * c.s + c.tx, y * c.s + c.ty];
}
