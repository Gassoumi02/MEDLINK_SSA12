import { describe, expect, it } from 'vitest';
import { BLOOD_GROUPS, type BloodGroup } from '@/api/types';
import { canDonate, canGiveTo, canReceiveFrom, groupSpoken, listGroups } from './bloodCompat';

/** The red-cell table as transfusion services print it. */
const GIVES_TO: Record<BloodGroup, BloodGroup[]> = {
  'A+': ['A+', 'AB+'],
  'A-': ['A+', 'A-', 'AB+', 'AB-'],
  'B+': ['B+', 'AB+'],
  'B-': ['B+', 'B-', 'AB+', 'AB-'],
  'AB+': ['AB+'],
  'AB-': ['AB+', 'AB-'],
  'O+': ['A+', 'B+', 'AB+', 'O+'],
  'O-': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
};

const RECEIVES_FROM: Record<BloodGroup, BloodGroup[]> = {
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'A-': ['A-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
  'AB-': ['A-', 'B-', 'AB-', 'O-'],
  'O+': ['O+', 'O-'],
  'O-': ['O-'],
};

describe('ABO/Rh compatibility', () => {
  it.each(BLOOD_GROUPS)('%s: can give to and receive from', (g) => {
    expect(canGiveTo(g)).toEqual(GIVES_TO[g]);
    expect(canReceiveFrom(g)).toEqual(RECEIVES_FROM[g]);
  });

  it('is the same table read both ways (64 pairs)', () => {
    for (const d of BLOOD_GROUPS)
      for (const r of BLOOD_GROUPS) expect(canDonate(d, r)).toBe(GIVES_TO[d].includes(r) && RECEIVES_FROM[r].includes(d));
  });

  it('O− is the universal donor and AB+ the universal recipient', () => {
    expect(canGiveTo('O-')).toHaveLength(8);
    expect(canReceiveFrom('AB+')).toHaveLength(8);
    expect(canReceiveFrom('O-')).toEqual(['O-']);
  });

  it('writes groups for people and for screen readers', () => {
    expect(listGroups(['A+', 'A-', 'O-'])).toBe('A+, A− and O−');
    expect(listGroups(['O-'])).toBe('O−');
    expect(listGroups(canGiveTo('O-'))).toBe('all 8 groups');
    expect(groupSpoken('AB-')).toBe('AB negative');
    expect(listGroups(['O+', 'O-'], true)).toBe('O positive and O negative');
  });
});
