/**
 * Geography of the journey stage. The coast, hospitals and demo donors are read from the pulse map engine
 * (`@/brand/pulse-engine`, read-only). The projection is copied from that file (equirectangular on
 * lat 35.6–37.2, lng 9.7–11.2 with a cos(lat) correction) because the engine doesn't export it yet;
 * once it exports `project()`, this copy can go.
 */
import { COAST, DEMO_DONORS, HOSPITALS } from '@/brand/pulse-engine';

export type LatLng = readonly [lat: number, lng: number];

const LAT_MAX = 37.2;
const LAT_MIN = 35.6;
const LNG_MIN = 9.7;
const LNG_MAX = 11.2;
const COS = Math.cos((((LAT_MAX + LAT_MIN) / 2) * Math.PI) / 180);

/** World units: degrees of latitude, x corrected by cos(lat), origin at the north-west corner of the window. */
export const toWorld = ([lat, lng]: LatLng): [number, number] => [(lng - LNG_MIN) * COS, LAT_MAX - lat];

/** The projection window in world units. */
export const REGION = { w: (LNG_MAX - LNG_MIN) * COS, h: LAT_MAX - LAT_MIN } as const;

/** Same closure as the engine's LAND: the coast closed round the hinterland. */
const LAND: readonly LatLng[] = [...COAST, [35.3, 11.05], [35.3, 9.2], [37.05, 9.2]];
/** Drawn land runs further west than the stage can show, so no edge appears at full zoom-out. */
const LAND_DRAWN: readonly LatLng[] = [...COAST, [35.3, 11.05], [35.3, 7.5], [37.05, 7.5]];

const path = (pts: readonly LatLng[], close: boolean) =>
  pts.map((p, i) => `${i ? 'L' : 'M'}${toWorld(p).map((v) => v.toFixed(4)).join(' ')}`).join('') + (close ? 'Z' : '');

export const COAST_PATH = path(COAST, false);
export const LAND_PATH = path(LAND_DRAWN, true);

export const CHARLES_NICOLLE: LatLng = HOSPITALS.find((h) => h.name.includes('Charles Nicolle'))?.at ?? [36.8024, 10.1625];
export const OTHER_HOSPITALS: LatLng[] = HOSPITALS.filter((h) => !h.name.includes('Charles Nicolle')).map((h) => h.at);

/** Great-circle distance in km. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r;
  const dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** The demo donors, nearest to Charles Nicolle first. The first one is Amira (about 1.8 km away). */
export const DONORS_BY_DISTANCE: LatLng[] = [...DEMO_DONORS].sort((a, b) => distanceKm(a, CHARLES_NICOLLE) - distanceKm(b, CHARLES_NICOLLE));
export const NEAREST_THREE = DONORS_BY_DISTANCE.slice(0, 3);
export const AMIRA = DONORS_BY_DISTANCE[0]!;

function inLand(lat: number, lng: number) {
  let inside = false;
  for (let i = 0, j = LAND.length - 1; i < LAND.length; j = i++) {
    const [yi, xi] = LAND[i]!;
    const [yj, xj] = LAND[j]!;
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A quiet, deterministic crowd of other donors on land (same picture every load). */
export const CROWD: LatLng[] = (() => {
  let a = 20261129;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const towns: [number, number, number, number][] = [
    [36.8, 10.17, 26, 0.05], [36.86, 10.2, 8, 0.03], [36.74, 10.24, 6, 0.03], [35.82, 10.6, 8, 0.04],
    [37.26, 9.86, 5, 0.04], [36.46, 10.72, 5, 0.04], [36.6, 10.5, 4, 0.05], [36.4, 10.2, 4, 0.06], [36.84, 9.85, 3, 0.04],
  ];
  const out: LatLng[] = [];
  for (const [lat, lng, n, spread] of towns) {
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 10; tries++) {
        const p: LatLng = [lat + (rand() - 0.5) * 2 * spread, lng + ((rand() - 0.5) * 2 * spread) / COS];
        if (inLand(p[0], p[1]) && !DEMO_DONORS.some((d) => d[0] === p[0])) {
          out.push(p);
          break;
        }
      }
    }
  }
  return out;
})();
