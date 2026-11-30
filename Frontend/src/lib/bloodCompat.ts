import { BLOOD_GROUPS, type BloodGroup } from '@/api/types';

/**
 * Red-cell compatibility (ABO + RhD), the table transfusion services use:
 * a donor can give to a recipient when every antigen on the donor's cells
 * (A, B, RhD) is also on the recipient's.
 */
function antigens(g: BloodGroup) {
  const abo = g.slice(0, -1);
  return { a: abo.includes('A'), b: abo.includes('B'), d: g.endsWith('+') };
}

export function canDonate(donor: BloodGroup, recipient: BloodGroup): boolean {
  const d = antigens(donor);
  const r = antigens(recipient);
  return (!d.a || r.a) && (!d.b || r.b) && (!d.d || r.d);
}

/** Groups this blood can be given to, in the picker's order. */
export const canGiveTo = (g: BloodGroup): BloodGroup[] => BLOOD_GROUPS.filter((r) => canDonate(g, r));

/** Groups this person can safely receive from, in the picker's order. */
export const canReceiveFrom = (g: BloodGroup): BloodGroup[] => BLOOD_GROUPS.filter((d) => canDonate(d, g));

/** "O−" with a real minus sign, for display. */
export const groupLabel = (g: BloodGroup) => g.replace('-', '−');

/** How a screen reader says it: "O negative", "AB positive". */
export const groupSpoken = (g: BloodGroup) => `${g.slice(0, -1)} ${g.endsWith('+') ? 'positive' : 'negative'}`;

/** "O−, O+ and A−", or "all 8 groups". */
export function listGroups(groups: BloodGroup[], spoken = false): string {
  if (groups.length === BLOOD_GROUPS.length) return 'all 8 groups';
  const names = groups.map(spoken ? groupSpoken : groupLabel);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
