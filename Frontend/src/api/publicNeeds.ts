import { useEffect, useState } from 'react';
import { config } from '@/config';
import { BLOOD_GROUPS, type BloodGroup } from './types';

/**
 * The public, anonymised summary of open blood needs (request-service `GET /api/public/needs/summary`, no token).
 * Only hospital/pharmacy name, position, group, urgency and units: never notes, ids or contacts.
 */
export interface PublicNeed {
  bloodGroup: BloodGroup;
  urgency: string;
  units: number;
}

export interface PublicNeedSite {
  siteName: string;
  latitude: number;
  longitude: number;
  needs: PublicNeed[];
}

export interface PublicNeedsSummary {
  updatedAt: string;
  openNeeds: number;
  byBloodGroup: Partial<Record<BloodGroup, number>>;
  hospitals: PublicNeedSite[];
}

export const PUBLIC_NEEDS_PATH = '/api/public/needs/summary';
export const PUBLIC_NEEDS_POLL_MS = 15_000;

const isGroup = (g: unknown): g is BloodGroup => typeof g === 'string' && (BLOOD_GROUPS as readonly string[]).includes(g);
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Keeps only well-formed entries; throws if the body is not a summary at all. */
export function parsePublicNeeds(body: unknown): PublicNeedsSummary {
  const b = body as Partial<PublicNeedsSummary> | null;
  if (!b || typeof b !== 'object' || !Array.isArray(b.hospitals)) throw new Error('Not a needs summary');
  const hospitals = b.hospitals
    .filter((h): h is PublicNeedSite => !!h && typeof h.siteName === 'string' && isNum(h.latitude) && isNum(h.longitude) && Array.isArray(h.needs))
    .map((h) => ({
      siteName: h.siteName,
      latitude: h.latitude,
      longitude: h.longitude,
      needs: h.needs
        .filter((n) => n && isGroup(n.bloodGroup))
        .map((n) => ({ bloodGroup: n.bloodGroup, urgency: String(n.urgency ?? 'NORMAL'), units: isNum(n.units) ? n.units : 0 })),
    }));
  return {
    updatedAt: typeof b.updatedAt === 'string' ? b.updatedAt : new Date().toISOString(),
    openNeeds: isNum(b.openNeeds) ? b.openNeeds : hospitals.reduce((n, h) => n + h.needs.length, 0),
    byBloodGroup: b.byBloodGroup && typeof b.byBloodGroup === 'object' ? b.byBloodGroup : {},
    hospitals,
  };
}

/** One anonymous fetch (no bearer token, no toast): the welcome page must never prompt or fail loudly. */
export async function fetchPublicNeeds(): Promise<PublicNeedsSummary> {
  const res = await fetch(config.apiUrl + PUBLIC_NEEDS_PATH, { headers: { Accept: 'application/json' }, credentials: 'omit' });
  if (!res.ok) throw new Error(`Needs summary ${res.status}`);
  return parsePublicNeeds(await res.json());
}

/**
 * Polls the public summary every 15 s while the page is visible (paused while hidden, refreshed on return).
 * `live` is true only while the last answer was a real summary; on any error `summary` goes back to null,
 * so callers fall back to the demo hospitals without a word.
 */
export function usePublicNeeds(intervalMs = PUBLIC_NEEDS_POLL_MS): { summary: PublicNeedsSummary | null; live: boolean } {
  const [summary, setSummary] = useState<PublicNeedsSummary | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let generation = 0; // a newer fetch, or hiding the page, makes older answers stale
    const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && !hidden()) timer = setTimeout(tick, intervalMs);
    };
    const tick = async () => {
      if (stopped || hidden()) return;
      const mine = ++generation;
      let next: PublicNeedsSummary | null;
      try {
        next = await fetchPublicNeeds();
      } catch {
        next = null;
      }
      if (stopped || mine !== generation) return;
      setSummary(next);
      schedule();
    };
    const onVisibility = () => {
      if (hidden()) {
        clearTimeout(timer);
        generation++;
      } else {
        void tick();
      }
    };

    void tick();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs]);

  return { summary, live: summary !== null };
}
