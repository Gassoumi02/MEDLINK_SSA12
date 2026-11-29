import { describe, expect, it } from 'vitest';
import { BLOOD_GROUPS } from '@/api/types';
import { canGiveTo, canReceiveFrom, groupLabel, listGroups } from '@/lib/bloodCompat';
import { publicNeeds } from '@/test/fixtures';
import { answerLine, liveLine, TUNIS_CENTRE } from './answers';

describe('welcome answers', () => {
  it('states the real ABO/Rh table for all 8 groups, with no population figure', () => {
    expect(answerLine('O-')).toBe('O− can give to all 8 blood groups. Hospitals call on you first.');
    expect(answerLine('AB+')).toBe('AB+ can give only to AB+, and you can receive from every group.');
    for (const g of BLOOD_GROUPS.filter((x) => x !== 'O-' && x !== 'AB+')) {
      expect(answerLine(g)).toBe(`${groupLabel(g)} can give to ${listGroups(canGiveTo(g))}, and receive from ${listGroups(canReceiveFrom(g))}.`);
    }
    expect(answerLine('A+')).toBe('A+ can give to A+ and AB+, and receive from A+, A−, O+ and O−.');
    expect(answerLine('AB-')).toBe('AB− can give to AB+ and AB−, and receive from A−, B−, AB− and O−.');
    for (const g of BLOOD_GROUPS) expect(answerLine(g)).not.toMatch(/%|\d+ ?(people|patients|donors)/);
  });

  it('counts only sites with an open need the group can give to, near Tunis or near the visitor', () => {
    // O− fits Charles Nicolle (O−) and Mami (A+) near Tunis, and Sahloul in Sousse.
    expect(liveLine('O-', publicNeeds, TUNIS_CENTRE)).toBe('Right now, 2 hospitals near Tunis need blood you can give.');
    // A+ fits only Mami's A+ need.
    expect(liveLine('A+', publicNeeds, TUNIS_CENTRE)).toBe('Right now, 1 hospital near Tunis needs blood you can give.');
    expect(liveLine('A+', publicNeeds, { ...TUNIS_CENTRE, device: true })).toBe('Right now, 1 hospital near you needs blood you can give.');
    // B+ fits only Sahloul, 113 km from Tunis.
    expect(liveLine('B+', publicNeeds, TUNIS_CENTRE)).toBe('Right now, 1 hospital in Tunisia needs blood you can give.');
    expect(liveLine('AB+', publicNeeds, TUNIS_CENTRE)).toBe('No open need for your group right now. We’ll alert you when there is.');
    expect(liveLine('O-', { ...publicNeeds, openNeeds: 0, byBloodGroup: {}, hospitals: [] }, TUNIS_CENTRE)).toBe(
      'No open need for your group right now. We’ll alert you when there is.',
    );
  });
});
