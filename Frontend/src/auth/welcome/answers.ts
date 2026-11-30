import type { BloodGroup } from '@/api/types';
import type { PublicNeedsSummary } from '@/api/publicNeeds';
import { canDonate, canGiveTo, canReceiveFrom, groupLabel, listGroups } from '@/lib/bloodCompat';

/** Where "You" stands: Tunis centre unless the visitor shared a location. */
export interface YouAt {
  lat: number;
  lng: number;
  /** True when the position comes from the device ("Use my location"). */
  device: boolean;
}

export const TUNIS_CENTRE: YouAt = { lat: 36.8065, lng: 10.1815, device: false };

/** "Near Tunis" means within this distance of You. */
export const NEAR_KM = 50;

/** The answer line: the real ABO/Rh table (lib/bloodCompat), never a population figure. */
export function answerLine(g: BloodGroup): string {
  const name = groupLabel(g);
  const give = canGiveTo(g);
  const receive = canReceiveFrom(g);
  if (give.length === 8) return `${name} can give to all 8 blood groups. Hospitals call on you first.`;
  if (receive.length === 8) return `${name} can give only to ${listGroups(give)}, and you can receive from every group.`;
  return `${name} can give to ${listGroups(give)}, and receive from ${listGroups(receive)}.`;
}

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dx = (b.lng - a.lng) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180) * 111.32;
  return Math.hypot(dx, (b.lat - a.lat) * 110.57);
}

/** Sites in the live summary with an open need this group can give to. */
export function sitesYouCanHelp(g: BloodGroup, summary: PublicNeedsSummary) {
  return summary.hospitals.filter((h) => h.needs.some((n) => canDonate(g, n.bloodGroup)));
}

const hospitals = (n: number) => (n === 1 ? '1 hospital' : `${n} hospitals`);
const need = (n: number) => (n === 1 ? 'needs' : 'need');

/** The live line, from the public summary only. */
export function liveLine(g: BloodGroup, summary: PublicNeedsSummary, you: YouAt): string {
  const all = sitesYouCanHelp(g, summary);
  if (all.length === 0) return 'No open need for your group right now. We’ll alert you when there is.';
  const near = all.filter((h) => km(you, { lat: h.latitude, lng: h.longitude }) <= NEAR_KM).length;
  const place = you.device ? 'you' : 'Tunis';
  if (near > 0) return `Right now, ${hospitals(near)} near ${place} ${need(near)} blood you can give.`;
  return `Right now, ${hospitals(all.length)} in Tunisia ${need(all.length)} blood you can give.`;
}
