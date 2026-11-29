/**
 * The pulse map: blood travelling from donors to the hospital that needs it, drawn on a 2D canvas.
 *
 * Framework-free and dependency-free on purpose (the Keycloak login theme reuses it as plain JS).
 * Spec: DESIGN-FIRST-IMPRESSION.md, "The pulse map"; WELCOME-EXPANSION-SPEC.md, "Act 1".
 *
 *   const map = createPulseMap(canvas, { layout: 'auto' });
 *   map.start();          // animates, or draws one still frame under prefers-reduced-motion
 *   map.stop();           // pauses the loop
 *   map.renderStill();    // draws the representative still frame (ring + 3 routes)
 *   map.destroy();        // stops and removes every listener and observer
 *
 * Welcome, act 1 ("What's your blood group?"):
 *   map.setFocus({ bloodGroup: 'O-', you: { lat: 36.8065, lng: 10.1815 } });  // the map answers; null resets
 *   map.setLiveHospitals([{ name, lat, lng, needs: [{ bloodGroup: 'O-' }] }]);  // live needs; null = demo hospitals
 *   createPulseMap(canvas, { onRoutes: (targets) => … });                      // the ≤ 3 hospitals a route goes to
 *
 * Geography for other surfaces (read-only): `PROJECTION`, `cameraFor(w, h, { layout, insetTop })`,
 * `project(lat, lng, camera?)`, `map.getCamera()`.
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
  /**
   * Colour of the hospitals, their ripple and the end of each route, as #rrggbb. Default Arterial-glow
   * (#FF375F). Role screens pass their glow (hospital teal #30C7C0, pharmacy green #34C77B, admin #8B85FF).
   */
  glowColor?: string;
  /** Called after each drawn frame with the time spent drawing (ms). For profiling. */
  onFrame?: (drawMs: number, now: number) => void;
  /**
   * Called whenever the focus or the hospitals change, with the (at most 3) nearest hospitals the focused
   * blood group can help, nearest first: the ones a route is drawn to. [] when nothing is focused or nobody can be helped.
   */
  onRoutes?: (routes: RouteTarget[]) => void;
}

/** A hospital from the public needs summary (`GET /api/public/needs/summary`). */
export interface LiveHospital {
  name: string;
  lat: number;
  lng: number;
  needs: ReadonlyArray<{ bloodGroup: BloodGroup; urgency?: string; units?: number }>;
}

/** What the visitor told the welcome page: their blood group and where they are. */
export interface PulseFocus {
  bloodGroup: BloodGroup;
  you: { lat: number; lng: number };
}

/** A hospital the focused group can help, with its distance from "You". */
export interface RouteTarget {
  name: string;
  lat: number;
  lng: number;
  km: number;
  /** True when the need comes from live data (false for the demo hospitals). */
  live: boolean;
}

/**
 * How lat/lng become CSS pixels: x = ox + (lng − lngMin)·cos·k, y = oy + (latMax − lat)·k.
 * `scale` is the engine's size factor for dots and rings (1 at k = 600 px per degree, clamped 0.6–1.2).
 */
export interface Camera {
  k: number;
  ox: number;
  oy: number;
  scale: number;
  mode: 'hero' | 'fit';
}

export interface PulseMap {
  start(): void;
  stop(): void;
  destroy(): void;
  renderStill(): void;
  /** Make the map answer for a blood group: hospitals it can help light up, a "You" pin, routes to the 3 nearest. `null` resets. */
  setFocus(focus: PulseFocus | null): void;
  /** Use live hospitals (open needs beat faster and carry a group badge; a new need ripples once). `null` = the demo hospitals. */
  setLiveHospitals(hospitals: readonly LiveHospital[] | null): void;
  /** The camera of the last layout, for drawing over the map. */
  getCamera(): Camera;
}

type LatLng = readonly [lat: number, lng: number];

/* ---------------- Geography (real coordinates) ---------------- */

const LAT_MAX = 37.2;
const LAT_MIN = 35.6;
const LNG_MIN = 9.7;
const LNG_MAX = 11.2;
/** Projection window: lat 35.6–37.2, lng 9.7–11.2 (the east edge only matters for the fit box below). */
const COS = Math.cos((((LAT_MAX + LAT_MIN) / 2) * Math.PI) / 180);
const TUNIS: LatLng = [36.8, 10.18];

/** The projection, read-only: equirectangular with a cos(mid-latitude) correction. */
export const PROJECTION = {
  latMin: LAT_MIN,
  latMax: LAT_MAX,
  lngMin: LNG_MIN,
  lngMax: LNG_MAX,
  /** cos(36.4°): longitude degrees are multiplied by this. */
  cos: COS,
  /** The point the `hero` camera anchors in the upper-right third. */
  anchor: { lat: TUNIS[0], lng: TUNIS[1] },
  /** Where "You" stands when the visitor does not share a location: Tunis centre. */
  tunisCentre: { lat: 36.8065, lng: 10.1815 },
} as const;

/**
 * lat/lng → [x, y]. With a camera: CSS pixels on that canvas. Without: map units
 * (degrees of latitude from the north edge, x cos-corrected), so a caller can scale them itself.
 */
export function project(lat: number, lng: number, camera?: Pick<Camera, 'k' | 'ox' | 'oy'>): [number, number] {
  const ux = (lng - LNG_MIN) * COS;
  const uy = LAT_MAX - lat;
  return camera ? [camera.ox + ux * camera.k, camera.oy + uy * camera.k] : [ux, uy];
}

/** The camera the engine uses for a canvas of `width` × `height` CSS px. */
export function cameraFor(
  width: number,
  height: number,
  { layout = 'auto', insetTop = 0 }: { layout?: 'auto' | 'hero' | 'fit'; insetTop?: number } = {},
): Camera {
  const regionH = LAT_MAX - LAT_MIN;
  const mode = layout === 'auto' ? (width / height >= 1.1 ? 'hero' : 'fit') : layout;
  let k: number;
  let ox: number;
  let oy: number;
  if (mode === 'hero') {
    // Greater Tunis in the upper-right third; keep Cap Bon (lng 11.12) on screen.
    const fx = 0.65;
    const fy = 0.26;
    k = Math.min((height * 1.14) / regionH, (width * (1 - fx) - 24) / ((11.12 - TUNIS[1]) * COS));
    ox = width * fx - (TUNIS[1] - LNG_MIN) * COS * k;
    oy = height * fy - (LAT_MAX - TUNIS[0]) * k;
  } else {
    // The interesting part: Bizerte (37.3) to Monastir (35.72), lng 9.62 – 11.14.
    const top = 37.32;
    const bottom = 35.68;
    const left = 9.62;
    const w = (11.16 - left) * COS;
    const h = top - bottom;
    const availH = height - insetTop;
    k = Math.min((width * 0.94) / w, (availH * 0.96) / h);
    ox = (width - w * k) / 2 - (left - LNG_MIN) * COS * k;
    oy = insetTop + (availH - h * k) / 2 - (LAT_MAX - top) * k;
  }
  return { k, ox, oy, scale: Math.max(0.6, Math.min(1.2, k / 600)), mode };
}

/** Distance in km (equirectangular; plenty at this scale). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dx = (b.lng - a.lng) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180) * 111.32;
  const dy = (b.lat - a.lat) * 110.57;
  return Math.hypot(dx, dy);
}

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
export const LAND: readonly LatLng[] = [...COAST, [35.3, 11.05], [35.3, 9.2], [37.05, 9.2]];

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

/** Only shapes the decorative dot colours of the seeded donors; never shown as a figure. */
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

/** "Lub-dub" every `period` ms (2.4 s at rest): scale 1 → 1.25 → 1 → 1.12 → 1. */
function heartbeat(t: number, period = 2400): number {
  const p = (t % period) / period;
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

const label = (g: BloodGroup) => g.replace('-', '−');

/* ---------------- Engine ---------------- */

interface Donor { at: LatLng; group: BloodGroup; phase: number; speed: number; x: number; y: number }

/** A hospital on the map: a demo one (`need` drives the ambient moment) or a live one (`needs` from the summary). */
interface Site {
  name: string;
  at: LatLng;
  /** The group of the ambient moment (demo need, or the first live need). Null: no moment here. */
  need: BloodGroup | null;
  /** Open needs from live data (empty for demo hospitals). */
  needs: BloodGroup[];
  live: boolean;
  x: number;
  y: number;
  /** performance.now() when a new need appeared here (one ripple), or -1. */
  rippleAt: number;
}

/** Timeline of one moment, in ms from its start. */
const T = { ring: 1500, firstLight: 150, stagger: 110, routeGap: 120, route: 700, fadeFrom: 3300, fadeTo: 4500 };
/** Timeline of the answer after a blood group is chosen, in ms from the choice. */
const F = { dim: 400, ringFrom: 80, ringGap: 90, ring: 1100, routeFrom: 320, routeGap: 140, route: 800, cometFrom: 1500, cometEvery: 2800, comet: 1500 };
const MAX_LIT = 10;
const STILL_AT = 2000;
/** Live hospitals with an open need beat twice as fast. */
const NEED_BEAT = 1200;

/** #rrggbb + alpha → rgba(), for the glow sprite gradient. */
function rgba(hex: string, a: number): string {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const demoSites = (): Site[] =>
  HOSPITALS.map((h) => ({ name: h.name, at: h.at, need: h.need, needs: [], live: false, x: 0, y: 0, rippleAt: -1 }));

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
  const glowColor = options.glowColor ?? brand.arterialGlow;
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
  let camera: Camera = { k: 1, ox: 0, oy: 0, scale: 1, mode: 'fit' };
  let ring = opts.ringRadius;
  let scale = 1;
  const at = ([lat, lng]: LatLng): [number, number] => project(lat, lng, camera);
  let staticLayer: HTMLCanvasElement | null = null;
  let glow: HTMLCanvasElement | null = null;

  /* Hospitals: the demo ones until live data arrives. */
  let sites: Site[] = demoSites();
  let liveMode = false;
  let seenNeeds: Set<string> | null = null;

  /* The answer to "What's your blood group?". */
  let focus: PulseFocus | null = null;
  let focusAt = 0;
  const youPt = { x: 0, y: 0 };
  /** Hospitals the focused group can help, nearest first; the first 3 get a route. */
  let helpable: { s: Site; km: number }[] = [];

  /** Per moment hospital: donors to light (nearest first) and the 3 that get a route. */
  let plans = new Map<Site, { lit: { d: Donor; dist: number }[]; routes: Donor[] }>();
  /** The hospitals the ambient moment cycles through: live ones with an open need, else the demo ones. */
  let cycle: Site[] = [];

  const canHelp = (s: Site, g: BloodGroup) => (s.live ? s.needs.some((n) => canGive(g, n)) : !liveMode && !!s.need && canGive(g, s.need));

  function computeHelpable() {
    if (!focus) {
      helpable = [];
    } else {
      const g = focus.bloodGroup;
      helpable = sites
        .filter((s) => canHelp(s, g))
        .map((s) => ({ s, km: distanceKm(focus!.you, { lat: s.at[0], lng: s.at[1] }) }))
        .sort((a, b) => a.km - b.km);
    }
    options.onRoutes?.(helpable.slice(0, 3).map(({ s, km }) => ({ name: s.name, lat: s.at[0], lng: s.at[1], km, live: s.live })));
  }

  function placeAll() {
    for (const d of donors) [d.x, d.y] = at(d.at);
    for (const s of sites) [s.x, s.y] = at(s.at);
    if (focus) [youPt.x, youPt.y] = project(focus.you.lat, focus.you.lng, camera);
  }

  function computePlans() {
    const live = sites.filter((s) => s.live && s.need);
    cycle = live.length ? live : sites.filter((s) => s.need);
    plans = new Map();
    for (const h of cycle) {
      const need = h.need!;
      const ranked = donors
        .filter((d) => canGive(d.group, need))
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
      plans.set(h, { lit, routes: routes.map((r) => r.d) });
    }
  }

  function layout() {
    const rect = canvas.getBoundingClientRect();
    cssW = Math.round(rect.width) || canvas.clientWidth || canvas.width || 300;
    cssH = Math.round(rect.height) || canvas.clientHeight || canvas.height || 150;
    dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, opts.maxDpr);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    camera = cameraFor(cssW, cssH, { layout: opts.layout, insetTop: opts.insetTop });
    scale = camera.scale;
    ring = opts.ringRadius * scale;

    placeAll();
    computePlans();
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
        const [x, y] = at(p);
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
        const [x, y] = at(p);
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
      grad.addColorStop(0, rgba(glowColor, 0.55));
      grad.addColorStop(0.35, rgba(glowColor, 0.18));
      grad.addColorStop(1, rgba(glowColor, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
    } else {
      glow = null;
    }
  }

  /** Point on the gently curved route from a to b at progress t. */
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

  function strokeRoute(c: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, p: number) {
    c.beginPath();
    c.moveTo(ax, ay);
    const steps = 24;
    for (let s = 1; s <= steps; s++) {
      const [x, y] = routePoint(ax, ay, bx, by, (s / steps) * p);
      c.lineTo(x, y);
    }
    c.stroke();
  }

  /** A small pill with the open need groups, up-right of a live hospital. */
  function drawBadge(c: CanvasRenderingContext2D, s: Site, groups: BloodGroup[], strong: boolean, alpha: number, taken: number[][]) {
    if (!groups.length) return;
    const shown = groups.slice(0, 2).map(label).join(' ');
    const text = groups.length > 2 ? `${shown} +${groups.length - 2}` : shown;
    const fs = Math.round(11 * Math.max(scale, 0.9));
    c.font = `600 ${fs}px "Inter Variable", Inter, -apple-system, "Segoe UI", system-ui, sans-serif`;
    const m = c.measureText?.(text) as TextMetrics | undefined;
    const tw = m && typeof m.width === 'number' ? m.width : text.length * fs * 0.6;
    const h = fs + 8;
    const w = tw + 12;
    // Up-right of the hospital, else the first free corner, so badges in a dense city never stack.
    const o = 8 * Math.max(scale, 0.85);
    const corners: [number, number][] = [[s.x + o, s.y - o - h], [s.x + o, s.y + o], [s.x - o - w, s.y - o - h], [s.x - o - w, s.y + o]];
    const free = (bx: number, by: number) => taken.every(([tx, ty, tw2, th]) => bx + w < tx! || bx > tx! + tw2! || by + h < ty! || by > ty! + th!);
    const [x, y] = corners.find(([bx, by]) => free(bx, by)) ?? corners[0]!;
    taken.push([x, y, w, h]);
    c.globalAlpha = alpha;
    c.fillStyle = strong ? brand.arterial : rgba(brand.venous, 0.9);
    c.strokeStyle = strong ? rgba(brand.onPlum, 0.5) : rgba(glowColor, 0.55);
    c.lineWidth = 1;
    c.beginPath();
    const r = h / 2;
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
    c.lineTo(x + r, y + h);
    c.arc(x + r, y + r, r, Math.PI / 2, (Math.PI * 3) / 2);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = brand.onPlum;
    c.textBaseline = 'middle';
    c.fillText(text, x + 6, y + h / 2 + 0.5);
    c.globalAlpha = 1;
  }

  /**
   * Draws one frame. `now` is the loop clock (ms since the first frame); `still` draws the representative
   * frame (ambient: ring part-way with 3 routes; answer: everything settled).
   */
  function draw(now: number, still = false) {
    if (!ctx) return;
    const t0 = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (staticLayer) ctx.drawImage(staticLayer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const wall = performance.now();
    const ft = still ? Infinity : wall - focusAt; // time since the blood group was chosen
    const baseR = 2.5 * Math.max(scale, 0.85);

    /* Ambient moment (only while nothing is focused). */
    const index = cycle.length ? (still ? 0 : Math.floor(now / opts.cycleMs) % cycle.length) : -1;
    const active = !focus && index >= 0 ? cycle[index] : undefined;
    const plan = active ? plans.get(active) : undefined;
    const tau = still ? STILL_AT : now % opts.cycleMs;
    const fade = 1 - smooth(T.fadeFrom, T.fadeTo, tau);

    // Donors: base twinkle, lit ones grow and brighten nearest first. With an answer showing they step back.
    const litLevel = new Map<Donor, number>();
    plan?.lit.forEach((r, i) => {
      const onset = T.firstLight + i * T.stagger;
      litLevel.set(r.d, smooth(onset, onset + 260, tau) * fade);
    });
    const dim = focus ? 1 - 0.55 * (still ? 1 : smooth(0, F.dim, ft)) : 1;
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
      ctx.globalAlpha = Math.min(1, 0.55 + tw + 0.45 * lit) * dim;
      ctx.fillStyle = lit > 0.5 ? brand.oxygenLight : brand.oxygen;
      ctx.beginPath();
      ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (active && plan) {
      // Ripple.
      const rp = still ? 0.72 : tau / T.ring;
      if (rp > 0 && rp < 1) {
        ctx.globalAlpha = still ? 0.42 : 0.9 * Math.pow(1 - rp, 1.3);
        ctx.strokeStyle = glowColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(active.x, active.y, ring * easeOut(rp), 0, Math.PI * 2);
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
        const grad = ctx.createLinearGradient(d.x, d.y, active.x, active.y);
        grad.addColorStop(0, brand.oxygenLight);
        grad.addColorStop(1, glowColor);
        ctx.strokeStyle = grad;
        ctx.globalAlpha = 0.95 * fade;
        strokeRoute(ctx, d.x, d.y, active.x, active.y, p);
      });
      ctx.globalAlpha = 1;
    }

    /* The answer: rings on every hospital you can help, routes from You to the 3 nearest. */
    const helped = new Set(helpable.map((h) => h.s));
    if (focus) {
      if (!still) {
        helpable.forEach(({ s }, i) => {
          const rp = (ft - F.ringFrom - i * F.ringGap) / F.ring;
          if (rp <= 0 || rp >= 1) return;
          ctx.globalAlpha = 0.85 * Math.pow(1 - rp, 1.4);
          ctx.strokeStyle = glowColor;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(s.x, s.y, ring * 0.5 * easeOut(rp), 0, Math.PI * 2);
          ctx.stroke();
        });
        ctx.globalAlpha = 1;
      }
      ctx.lineWidth = 1.75;
      ctx.lineCap = 'round';
      helpable.slice(0, 3).forEach(({ s }, j) => {
        const p = still ? 1 : easeOut((ft - F.routeFrom - j * F.routeGap) / F.route);
        if (p <= 0) return;
        const grad = ctx.createLinearGradient(youPt.x, youPt.y, s.x, s.y);
        grad.addColorStop(0, brand.oxygenLight);
        grad.addColorStop(1, glowColor);
        ctx.strokeStyle = grad;
        ctx.globalAlpha = 0.95;
        strokeRoute(ctx, youPt.x, youPt.y, s.x, s.y, p);
        // A drop travels each route now and then.
        if (!still) {
          const ct = ft - F.cometFrom - j * 420;
          if (ct > 0) {
            const u = (ct % F.cometEvery) / F.comet;
            if (u < 1) {
              const [cx, cy] = routePoint(youPt.x, youPt.y, s.x, s.y, easeOut(u));
              ctx.globalAlpha = Math.sin(Math.PI * u);
              ctx.fillStyle = brand.onPlum;
              ctx.beginPath();
              ctx.arc(cx, cy, 2.2 * Math.max(scale, 0.85), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      });
      ctx.globalAlpha = 1;
    }

    /** Screen boxes already used by labels, so the badges find a free corner. */
    const taken: number[][] = [];

    // You: under the hospitals, so a hospital round the corner stays visible on top of the pin.
    if (focus) {
      const appear = still ? 1 : easeOut(ft / 360);
      const pulse = still ? 0 : (wall % 2400) / 2400;
      const s = Math.max(scale, 0.85);
      if (!still) {
        ctx.globalAlpha = 0.45 * (1 - pulse) * appear;
        ctx.strokeStyle = brand.oxygenLight;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(youPt.x, youPt.y, (6 + 14 * easeOut(pulse)) * s, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = appear;
      ctx.fillStyle = brand.onPlum;
      ctx.beginPath();
      ctx.arc(youPt.x, youPt.y, 5.5 * s * appear, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = brand.oxygen;
      ctx.beginPath();
      ctx.arc(youPt.x, youPt.y, 3.4 * s * appear, 0, Math.PI * 2);
      ctx.fill();
      const fs = Math.round(12 * s);
      ctx.font = `600 ${fs}px "Inter Variable", Inter, -apple-system, "Segoe UI", system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = brand.onPlum;
      const m = ctx.measureText?.('You') as TextMetrics | undefined;
      const tw = m && typeof m.width === 'number' ? m.width : fs * 1.7;
      // Below the pin: hospitals and their badges sit up and to the sides in a city.
      const ly = youPt.y + 15 * s + fs / 2;
      ctx.fillText('You', youPt.x - tw / 2, ly);
      taken.push([youPt.x - tw / 2 - 2, ly - fs / 2 - 2, tw + 4, fs + 4]);
      ctx.globalAlpha = 1;
    }

    // Hospitals: glow + core with a lub-dub heartbeat (faster with an open need); the active one flashes when
    // the routes arrive. With an answer showing, the ones you can't help step back.
    const arrive = T.firstLight + 3 * T.stagger + 150 + 2 * T.routeGap + T.route;
    sites.forEach((ho, i) => {
      const needy = ho.live && ho.needs.length > 0;
      const beat = still ? 1 : heartbeat(now + i * 800, needy ? NEED_BEAT : 2400);
      const flash = ho === active ? (still ? 0.6 : smooth(arrive - 60, arrive + 120, tau) * (1 - smooth(arrive + 120, arrive + 900, tau))) : 0;
      const away = focus && !helped.has(ho) ? (still ? 1 : smooth(0, F.dim, ft)) : 0;
      const presence = 1 - 0.7 * away;
      if (glow && presence > 0.35) {
        const gs = (44 + 20 * flash) * beat * Math.max(scale, 0.8);
        ctx.globalAlpha = (0.85 + 0.15 * flash) * presence;
        ctx.drawImage(glow, ho.x - gs / 2, ho.y - gs / 2, gs, gs);
      }
      if (flash > 0.01) {
        ctx.globalAlpha = 0.6 * flash;
        ctx.strokeStyle = glowColor;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(ho.x, ho.y, (8 + 10 * (1 - flash)) * beat, 0, Math.PI * 2);
        ctx.stroke();
      }
      // A new need: one ripple.
      if (!still && ho.rippleAt >= 0) {
        const rp = (wall - ho.rippleAt) / T.ring;
        if (rp >= 1) ho.rippleAt = -1;
        else if (rp > 0) {
          ctx.globalAlpha = 0.9 * Math.pow(1 - rp, 1.3);
          ctx.strokeStyle = glowColor;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(ho.x, ho.y, ring * 0.6 * easeOut(rp), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      // A hospital you can help keeps a crisp ring, so it reads even when its route is short.
      if (focus && helped.has(ho)) {
        ctx.globalAlpha = 0.9 * (still ? 1 : smooth(F.ringFrom, F.ringFrom + 400, ft));
        ctx.strokeStyle = brand.onPlum;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ho.x, ho.y, 9.5 * beat * Math.max(scale, 0.85), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = presence;
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(ho.x, ho.y, 5 * beat * Math.max(scale, 0.8), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    // Group badges on live hospitals with open needs (the ones you can give first).
    for (const ho of sites) {
      if (!ho.live || !ho.needs.length) continue;
      if (focus) {
        const g = focus.bloodGroup;
        const mine = ho.needs.filter((n) => canGive(g, n));
        const rest = ho.needs.filter((n) => !canGive(g, n));
        drawBadge(ctx, ho, [...mine, ...rest], mine.length > 0, mine.length ? 1 : 0.4, taken);
      } else {
        drawBadge(ctx, ho, ho.needs, false, 0.95, taken);
      }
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

  /** After a change of focus or hospitals: the running loop picks it up; otherwise redraw the still frame. */
  const changed = () => {
    if (wanted && !shouldRun()) renderStill();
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
    setFocus(next) {
      const same =
        next && focus && next.bloodGroup === focus.bloodGroup && next.you.lat === focus.you.lat && next.you.lng === focus.you.lng;
      if (same || (!next && !focus)) return;
      focus = next ? { bloodGroup: next.bloodGroup, you: { lat: next.you.lat, lng: next.you.lng } } : null;
      focusAt = performance.now();
      if (laidOut && focus) [youPt.x, youPt.y] = project(focus.you.lat, focus.you.lng, camera);
      computeHelpable();
      changed();
    },
    setLiveHospitals(list) {
      if (!list) {
        if (!liveMode) return;
        liveMode = false;
        seenNeeds = null;
        sites = demoSites();
      } else {
        const keys = new Set<string>();
        const prev = seenNeeds;
        const now = performance.now();
        sites = list.map((h) => {
          const needs = [...new Set(h.needs.map((n) => n.bloodGroup))];
          const site: Site = { name: h.name, at: [h.lat, h.lng], need: needs[0] ?? null, needs, live: true, x: 0, y: 0, rippleAt: -1 };
          for (const g of needs) {
            const key = `${h.name}|${g}`;
            keys.add(key);
            if (prev && !prev.has(key)) site.rippleAt = now;
          }
          return site;
        });
        // The demo hospitals stay on the map unless a live one stands in for them. They never count as a need
        // you can help (no badge, no answer); their decorative moment only plays while no live need is open.
        for (const d of demoSites()) {
          if (!sites.some((s) => s.name === d.name || distanceKm({ lat: s.at[0], lng: s.at[1] }, { lat: d.at[0], lng: d.at[1] }) < 0.5)) {
            sites.push(d);
          }
        }
        liveMode = true;
        seenNeeds = keys;
      }
      if (laidOut) {
        placeAll();
        computePlans();
      }
      computeHelpable();
      changed();
    },
    getCamera: () => ({ ...camera }),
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
