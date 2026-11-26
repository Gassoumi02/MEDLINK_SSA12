/**
 * The pulse map: blood travelling from donors to the hospital that needs it, drawn on a 2D canvas.
 *
 * Framework-free and dependency-free on purpose (the Keycloak login theme reuses it as plain JS).
 * Spec: DESIGN-FIRST-IMPRESSION.md, "The pulse map".
 *
 *   const map = createPulseMap(canvas, { layout: 'auto' });
 *   map.start();          // animates, or draws one still frame under prefers-reduced-motion
 *   map.stop();           // pauses the loop
 *   map.renderStill();    // draws the representative still frame (ring + 3 routes)
 *   map.destroy();        // stops and removes every listener and observer
 *
 * The canvas is sized by CSS (e.g. width/height 100%); the engine follows it with a ResizeObserver
 * and renders at devicePixelRatio (capped). The loop pauses while the tab is hidden or the canvas is off-screen.
 */
import { brand } from './tokens';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export interface PulseMapOptions {
  /**
   * `hero`: Greater Tunis in the upper-right third (headline lives bottom-left).
   * `fit`: the whole region centred in the canvas (phones, narrow panels).
   * `auto` (default): `hero` when the canvas is wider than tall, otherwise `fit`.
   */
  layout?: 'auto' | 'hero' | 'fit';
  /** CSS px kept clear at the top in `fit` layout (e.g. for a brand mark). Default 0. */
  insetTop?: number;
  /** Ripple radius in CSS px at desktop scale. Default 120. */
  ringRadius?: number;
  /** Seeded extra donors near towns. Default 60. */
  extraDonors?: number;
  /** PRNG seed: the same seed gives the same picture on every load. */
  seed?: number;
  /** One "moment" every cycleMs. Default 5500. */
  cycleMs?: number;
  /** Frame cap. Default 30: the motion is slow and ambient, and a full-bleed canvas costs compositing per frame. */
  maxFps?: number;
  /** devicePixelRatio cap. Default 2. */
  maxDpr?: number;
  /** Force reduced motion on or off. Default: follows `prefers-reduced-motion`. */
  reducedMotion?: boolean;
  /** Called after each drawn frame with the time spent drawing (ms). For profiling. */
  onFrame?: (drawMs: number, now: number) => void;
}

export interface PulseMap {
  start(): void;
  stop(): void;
  destroy(): void;
  renderStill(): void;
}

type LatLng = readonly [lat: number, lng: number];

/* ---------------- Geography (real coordinates) ---------------- */

const LAT_MAX = 37.2;
const LAT_MIN = 35.6;
const LNG_MIN = 9.7;
/** Projection window: lat 35.6–37.2, lng 9.7–11.2 (the east edge only matters for the fit box below). */
const COS = Math.cos((((LAT_MAX + LAT_MIN) / 2) * Math.PI) / 180);
const TUNIS: LatLng = [36.8, 10.18];

/** Coast from west of Bizerte, round the Gulf of Tunis and Cap Bon, down the Gulf of Hammamet to Monastir. */
export const COAST: readonly LatLng[] = [
  [37.05, 9.3], [37.18, 9.55], [37.24, 9.68], [37.33, 9.75], [37.35, 9.86], [37.3, 9.87], [37.27, 9.88],
  [37.25, 9.93], [37.26, 10.0], [37.27, 10.06], [37.22, 10.13], [37.18, 10.2], [37.18, 10.28], [37.13, 10.23],
  [37.08, 10.19], [37.02, 10.18], [36.96, 10.21], [36.91, 10.27], [36.9, 10.3], [36.88, 10.34], [36.85, 10.33],
  [36.81, 10.31], [36.78, 10.3], [36.75, 10.31], [36.72, 10.34], [36.7, 10.39], [36.71, 10.44], [36.72, 10.48],
  [36.76, 10.53], [36.82, 10.57], [36.88, 10.62], [36.93, 10.7], [36.98, 10.79], [37.03, 10.9], [37.05, 10.98],
  [37.08, 11.04], [37.03, 11.07], [36.95, 11.1], [36.85, 11.11], [36.78, 11.03], [36.7, 10.98], [36.62, 10.92],
  [36.57, 10.87], [36.5, 10.8], [36.45, 10.74], [36.41, 10.66], [36.4, 10.61], [36.36, 10.56], [36.3, 10.52],
  [36.2, 10.48], [36.1, 10.47], [36.03, 10.51], [35.94, 10.55], [35.87, 10.6], [35.83, 10.64], [35.79, 10.69],
  [35.77, 10.76], [35.78, 10.83], [35.72, 10.85], [35.65, 10.9], [35.55, 10.98], [35.45, 11.05],
];

/** The coast closed round the hinterland: everything inside is land. */
const LAND: readonly LatLng[] = [...COAST, [35.3, 11.05], [35.3, 9.2], [37.05, 9.2]];

interface Hospital { name: string; at: LatLng; need: BloodGroup }

/** Cycled in this order, one moment each. */
export const HOSPITALS: readonly Hospital[] = [
  { name: 'Hôpital Charles Nicolle', at: [36.8024, 10.1625], need: 'A+' },
  { name: 'Hôpital Sahloul, Sousse', at: [35.8378, 10.595], need: 'AB+' },
  { name: 'Hôpital Abderrahmen Mami', at: [36.8625, 10.1956], need: 'B+' },
];

/** The demo donors (same people as the seeded platform data). */
export const DEMO_DONORS: readonly LatLng[] = [
  [36.8065, 10.1815], [36.853, 10.195], [36.747, 10.215], [36.838, 10.237], [36.81, 10.14], [36.889, 10.324],
  [36.78, 10.18], [36.86, 10.16], [36.733, 10.283], [36.4, 10.616], [35.8256, 10.6084],
];

/** Towns that seed the extra donors: [lat, lng, count, spread in degrees]. */
const TOWNS: readonly (readonly [number, number, number, number])[] = [
  [36.8, 10.17, 16, 0.05], [36.87, 10.17, 5, 0.03], [36.74, 10.23, 4, 0.03], [35.82, 10.6, 7, 0.04],
  [37.25, 9.85, 4, 0.04], [36.47, 10.72, 4, 0.04], [36.4, 10.58, 3, 0.03], [36.6, 10.5, 3, 0.04],
  [36.4, 10.14, 3, 0.05], [37.04, 9.67, 2, 0.04], [37.15, 9.79, 2, 0.03], [36.84, 11.07, 2, 0.03],
  [36.13, 10.38, 2, 0.05], [35.73, 10.58, 2, 0.03], [36.83, 9.84, 2, 0.04], [35.76, 10.8, 1, 0.02],
];

const GROUPS: readonly (readonly [BloodGroup, number])[] = [
  ['O+', 0.39], ['A+', 0.3], ['B+', 0.17], ['AB+', 0.05], ['O-', 0.04], ['A-', 0.03], ['B-', 0.015], ['AB-', 0.005],
];

/** Can a donor of group `d` give to a recipient of group `r` (ABO + Rh). */
export function canGive(d: BloodGroup, r: BloodGroup): boolean {
  const abo = (g: BloodGroup) => g.replace(/[+-]/, '');
  const da = abo(d);
  const ra = abo(r);
  const aboOk = da === 'O' || da === ra || ra === 'AB';
  const rhOk = d.endsWith('-') || r.endsWith('+');
  return aboOk && rhOk;
}

/* ---------------- Small maths ---------------- */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function inPolygon(x: number, y: number, poly: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i]!;
    const [yj, xj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};

/** "Lub-dub" every 2.4 s: scale 1 → 1.25 → 1 → 1.12 → 1. */
function heartbeat(t: number): number {
  const p = (t % 2400) / 2400;
  const k: [number, number][] = [[0, 1], [0.08, 1.25], [0.18, 1], [0.26, 1.12], [0.38, 1], [1, 1]];
  for (let i = 1; i < k.length; i++) {
    if (p <= k[i]![0]) {
      const [p0, v0] = k[i - 1]!;
      const [p1, v1] = k[i]!;
      const x = (p - p0) / (p1 - p0);
      return v0 + (v1 - v0) * (x * x * (3 - 2 * x));
    }
  }
  return 1;
}

/* ---------------- Engine ---------------- */

interface Donor { at: LatLng; group: BloodGroup; phase: number; speed: number; x: number; y: number }

/** Timeline of one moment, in ms from its start. */
const T = { ring: 1500, firstLight: 150, stagger: 110, routeGap: 120, route: 700, fadeFrom: 3300, fadeTo: 4500 };
const MAX_LIT = 10;
const STILL_AT = 2000;

export function createPulseMap(canvas: HTMLCanvasElement, options: PulseMapOptions = {}): PulseMap {
  const opts = {
    layout: options.layout ?? 'auto',
    insetTop: options.insetTop ?? 0,
    ringRadius: options.ringRadius ?? 120,
    extraDonors: options.extraDonors ?? 60,
    seed: options.seed ?? 20250614,
    cycleMs: options.cycleMs ?? 5500,
    maxFps: options.maxFps ?? 30,
    maxDpr: options.maxDpr ?? 2,
  };
  const ctx = canvas.getContext('2d');

  /* Donors: the real ones plus seeded extras on land near towns. */
  const rand = mulberry32(opts.seed);
  const gauss = () => {
    const u = Math.max(rand(), 1e-9);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  const pickGroup = (): BloodGroup => {
    let r = rand();
    for (const [g, p] of GROUPS) if ((r -= p) <= 0) return g;
    return 'O+';
  };
  const donors: Donor[] = DEMO_DONORS.map((at) => ({ at, group: pickGroup(), phase: rand() * 6.283, speed: 0.6 + rand() * 0.8, x: 0, y: 0 }));
  let extra = 0;
  for (const [lat, lng, count, spread] of TOWNS) {
    for (let i = 0; i < count && extra < opts.extraDonors; i++) {
      for (let tries = 0; tries < 12; tries++) {
        const at: LatLng = [lat + gauss() * spread, lng + (gauss() * spread) / COS];
        if (inPolygon(at[1], at[0], LAND)) {
          donors.push({ at, group: pickGroup(), phase: rand() * 6.283, speed: 0.6 + rand() * 0.8, x: 0, y: 0 });
          extra++;
          break;
        }
      }
    }
  }

  /* Layout state, recomputed on resize. */
  let cssW = 0;
  let cssH = 0;
  let dpr = 1;
  let k = 1; // px per degree of latitude
  let ox = 0;
  let oy = 0;
  let ring = opts.ringRadius;
  let scale = 1;
  const project = ([lat, lng]: LatLng): [number, number] => [ox + (lng - LNG_MIN) * COS * k, oy + (LAT_MAX - lat) * k];
  const hospitals = HOSPITALS.map((h) => ({ ...h, x: 0, y: 0 }));
  let staticLayer: HTMLCanvasElement | null = null;
  let glow: HTMLCanvasElement | null = null;

  /** Per hospital: donors to light (nearest first) and the 3 that get a route. */
  let plans: { lit: { d: Donor; dist: number }[]; routes: Donor[] }[] = [];

  function layout() {
    const rect = canvas.getBoundingClientRect();
    cssW = Math.round(rect.width) || canvas.clientWidth || canvas.width || 300;
    cssH = Math.round(rect.height) || canvas.clientHeight || canvas.height || 150;
    dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, opts.maxDpr);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const regionH = LAT_MAX - LAT_MIN;
    const mode = opts.layout === 'auto' ? (cssW / cssH >= 1.1 ? 'hero' : 'fit') : opts.layout;
    if (mode === 'hero') {
      // Greater Tunis in the upper-right third; keep Cap Bon (lng 11.12) on screen.
      const fx = 0.65;
      const fy = 0.26;
      k = Math.min((cssH * 1.14) / regionH, (cssW * (1 - fx) - 24) / ((11.12 - TUNIS[1]) * COS));
      ox = cssW * fx - (TUNIS[1] - LNG_MIN) * COS * k;
      oy = cssH * fy - (LAT_MAX - TUNIS[0]) * k;
    } else {
      // The interesting part: Bizerte (37.3) to Monastir (35.72), lng 9.62 – 11.14.
      const top = 37.32;
      const bottom = 35.68;
      const left = 9.62;
      const w = (11.16 - left) * COS;
      const h = top - bottom;
      const availH = cssH - opts.insetTop;
      k = Math.min((cssW * 0.94) / w, (availH * 0.96) / h);
      ox = (cssW - w * k) / 2 - (left - LNG_MIN) * COS * k;
      oy = opts.insetTop + (availH - h * k) / 2 - (LAT_MAX - top) * k;
    }
    scale = Math.max(0.6, Math.min(1.2, k / 600));
    ring = opts.ringRadius * scale;

    for (const d of donors) [d.x, d.y] = project(d.at);
    for (const h of hospitals) [h.x, h.y] = project(h.at);

    plans = hospitals.map((h) => {
      const ranked = donors
        .filter((d) => canGive(d.group, h.need))
        .map((d) => ({ d, dist: Math.hypot(d.x - h.x, d.y - h.y) }))
        .sort((a, b) => a.dist - b.dist);
      // Routes come from the 3 nearest donors far enough away for the line to read (a 6 px route is invisible).
      const minRoute = ring * 0.45;
      // Nearest first, but from different directions, so three routes never collapse into one strand.
      const far = ranked.filter((r) => r.dist >= minRoute);
      const angle = (r: { d: Donor }) => Math.atan2(r.d.y - h.y, r.d.x - h.x);
      const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      const routes: typeof far = [];
      for (const r of far) {
        if (routes.length < 3 && routes.every((q) => apart(angle(q), angle(r)) > 0.9)) routes.push(r);
      }
      for (const r of far) if (routes.length < 3 && !routes.includes(r)) routes.push(r);
      const lit = ranked.filter((r) => r.dist <= ring).slice(0, MAX_LIT);
      for (const r of routes) if (!lit.includes(r)) lit.push(r);
      lit.sort((a, b) => a.dist - b.dist);
      return { lit, routes: routes.map((r) => r.d) };
    });

    buildStatic();
  }

  function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  /** Dot-grid land and coastline: drawn once per resize, blitted every frame. */
  function buildStatic() {
    staticLayer = makeCanvas(canvas.width, canvas.height);
    const s = staticLayer?.getContext('2d');
    if (!s) {
      staticLayer = null;
    } else {
      s.setTransform(dpr, 0, 0, dpr, 0, 0);
      const poly = LAND.map((p) => {
        const [x, y] = project(p);
        return [y, x] as const;
      });
      const step = Math.max(9, Math.round(12 * scale));
      s.fillStyle = 'rgba(255,255,255,.05)';
      s.beginPath();
      const r = 1.25 * Math.max(scale, 0.8);
      for (let y = step / 2; y < cssH; y += step) {
        for (let x = step / 2; x < cssW; x += step) {
          if (inPolygon(x, y, poly)) {
            s.moveTo(x + r, y);
            s.arc(x, y, r, 0, Math.PI * 2);
          }
        }
      }
      s.fill();

      s.strokeStyle = 'rgba(255,255,255,.14)';
      s.lineWidth = 1.25;
      s.lineJoin = 'round';
      s.lineCap = 'round';
      s.beginPath();
      COAST.forEach((p, i) => {
        const [x, y] = project(p);
        if (i === 0) s.moveTo(x, y);
        else s.lineTo(x, y);
      });
      s.stroke();
    }

    // Soft hospital glow sprite (cheaper than shadowBlur every frame).
    const size = Math.round(64 * dpr);
    glow = makeCanvas(size, size);
    const g = glow?.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grad.addColorStop(0, 'rgba(255,55,95,.55)');
      grad.addColorStop(0.35, 'rgba(255,55,95,.18)');
      grad.addColorStop(1, 'rgba(255,55,95,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
    } else {
      glow = null;
    }
  }

  /** Point on the gently curved route from donor to hospital at progress t. */
  function routePoint(ax: number, ay: number, bx: number, by: number, t: number): [number, number] {
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const dx = bx - ax;
    const dy = by - ay;
    const cx = mx - dy * 0.18;
    const cy = my + dx * 0.18;
    const u = 1 - t;
    return [u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by];
  }

  /**
   * Draws one frame. `tau` is the time inside the current moment; `still` freezes the ring
   * part-way so the still frame shows ring + lit donors + 3 routes.
   */
  function draw(now: number, still = false) {
    if (!ctx) return;
    const t0 = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (staticLayer) ctx.drawImage(staticLayer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cycle = opts.cycleMs;
    const index = still ? 0 : Math.floor(now / cycle) % hospitals.length;
    const tau = still ? STILL_AT : now % cycle;
    const h = hospitals[index];
    const plan = plans[index];
    const fade = 1 - smooth(T.fadeFrom, T.fadeTo, tau);

    // Donors: base twinkle, lit ones grow and brighten nearest first.
    const litLevel = new Map<Donor, number>();
    plan?.lit.forEach((r, i) => {
      const onset = T.firstLight + i * T.stagger;
      litLevel.set(r.d, smooth(onset, onset + 260, tau) * fade);
    });
    const baseR = 2.5 * Math.max(scale, 0.85);
    for (const d of donors) {
      const lit = litLevel.get(d) ?? 0;
      const tw = still ? 0 : Math.sin(now * 0.0012 * d.speed + d.phase) * 0.12;
      const r = baseR + (4 - 2.5) * lit;
      if (lit > 0.01) {
        ctx.globalAlpha = 0.22 * lit;
        ctx.fillStyle = brand.oxygenLight;
        ctx.beginPath();
        ctx.arc(d.x, d.y, r + 3.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = Math.min(1, 0.55 + tw + 0.45 * lit);
      ctx.fillStyle = lit > 0.5 ? brand.oxygenLight : brand.oxygen;
      ctx.beginPath();
      ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (h && plan) {
      // Ripple.
      const rp = still ? 0.72 : tau / T.ring;
      if (rp > 0 && rp < 1) {
        ctx.globalAlpha = still ? 0.42 : 0.9 * Math.pow(1 - rp, 1.3);
        ctx.strokeStyle = brand.arterialGlow;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(h.x, h.y, ring * easeOut(rp), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Routes from the 3 nearest donors, drawn donor → hospital.
      const routeStart = T.firstLight + 3 * T.stagger + 150;
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      plan.routes.forEach((d, j) => {
        const p = easeOut((tau - routeStart - j * T.routeGap) / T.route);
        if (p <= 0 || fade <= 0) return;
        const grad = ctx.createLinearGradient(d.x, d.y, h.x, h.y);
        grad.addColorStop(0, brand.oxygenLight);
        grad.addColorStop(1, brand.arterialGlow);
        ctx.strokeStyle = grad;
        ctx.globalAlpha = 0.95 * fade;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        const steps = 24;
        for (let s = 1; s <= steps; s++) {
          const [x, y] = routePoint(d.x, d.y, h.x, h.y, (s / steps) * p);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }

    // Hospitals: glow + core with a lub-dub heartbeat; the active one flashes when the routes arrive.
    const arrive = T.firstLight + 3 * T.stagger + 150 + 2 * T.routeGap + T.route;
    for (let i = 0; i < hospitals.length; i++) {
      const ho = hospitals[i]!;
      const beat = still ? 1 : heartbeat(now + i * 800);
      const flash = i === index ? (still ? 0.6 : smooth(arrive - 60, arrive + 120, tau) * (1 - smooth(arrive + 120, arrive + 900, tau))) : 0;
      if (glow) {
        const gs = (44 + 20 * flash) * beat * Math.max(scale, 0.8);
        ctx.globalAlpha = 0.85 + 0.15 * flash;
        ctx.drawImage(glow, ho.x - gs / 2, ho.y - gs / 2, gs, gs);
      }
      if (flash > 0.01) {
        ctx.globalAlpha = 0.6 * flash;
        ctx.strokeStyle = brand.arterialGlow;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(ho.x, ho.y, (8 + 10 * (1 - flash)) * beat, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = brand.arterialGlow;
      ctx.beginPath();
      ctx.arc(ho.x, ho.y, 5 * beat * Math.max(scale, 0.8), 0, Math.PI * 2);
      ctx.fill();
    }

    options.onFrame?.(performance.now() - t0, now);
  }

  /* ---------------- Loop, visibility and motion preference ---------------- */

  const motionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => options.reducedMotion ?? motionQuery?.matches ?? false;

  let wanted = false; // start() called and not stopped
  let onScreen = true;
  let pageVisible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
  let raf = 0;
  let last = 0;
  let origin = -1; // the first moment starts when the loop first runs
  let laidOut = false;

  const ensureLayout = () => {
    if (!laidOut) {
      layout();
      laidOut = true;
    }
  };

  const frame = (now: number) => {
    raf = 0;
    if (!shouldRun()) return;
    raf = requestAnimationFrame(frame);
    if (now - last < 1000 / opts.maxFps - 2) return;
    last = now;
    if (origin < 0) origin = now;
    draw(now - origin);
  };

  const shouldRun = () => wanted && onScreen && pageVisible && !reduced();

  const sync = () => {
    if (shouldRun()) {
      if (!raf) raf = requestAnimationFrame(frame);
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const renderStill = () => {
    ensureLayout();
    draw(0, true);
  };

  const onVisibility = () => {
    pageVisible = document.visibilityState !== 'hidden';
    sync();
  };
  const onMotionChange = () => {
    if (wanted && reduced()) renderStill();
    sync();
  };

  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          layout();
          laidOut = true;
          if (!shouldRun()) renderStill();
        })
      : null;
  const intersectionObserver =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          onScreen = entries.some((e) => e.isIntersecting);
          sync();
        })
      : null;

  resizeObserver?.observe(canvas);
  intersectionObserver?.observe(canvas);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  motionQuery?.addEventListener?.('change', onMotionChange);

  return {
    start() {
      wanted = true;
      ensureLayout();
      if (reduced()) renderStill();
      sync();
    },
    stop() {
      wanted = false;
      sync();
    },
    renderStill,
    destroy() {
      wanted = false;
      sync();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      motionQuery?.removeEventListener?.('change', onMotionChange);
      staticLayer = null;
      glow = null;
    },
  };
}
