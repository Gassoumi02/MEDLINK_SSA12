import { describe, expect, it } from 'vitest';
import { addDays, format } from 'date-fns';
import { dayPhrase, formatKm, formatTime, nextDays, timeAgo } from './format';
import { rolesFromToken, primaryRole } from '@/auth/roles';

describe('format', () => {
  it('keeps the service wall-clock time', () => {
    expect(formatTime('2026-11-24T08:30:00')).toBe('08:30');
  });
  it('formats distances', () => {
    expect(formatKm(1.75)).toBe('1.8 km');
    expect(formatKm(118.4)).toBe('118 km');
  });
  it('lists the next 7 days from today', () => {
    const days = nextDays(7);
    expect(days).toHaveLength(7);
    expect(days[0]).toBe(format(new Date(), 'yyyy-MM-dd'));
  });
  it('says today / tomorrow in running text', () => {
    expect(dayPhrase(new Date())).toBe('today');
    expect(dayPhrase(addDays(new Date(), 1))).toBe('tomorrow');
  });
  it('time ago', () => {
    const now = new Date('2026-11-24T12:00:00Z');
    expect(timeAgo('2026-11-24T11:56:00Z', now)).toBe('4 min ago');
    expect(timeAgo('2026-11-24T09:00:00Z', now)).toBe('3 h ago');
  });
});

describe('roles', () => {
  it('reads realm roles and picks the primary one', () => {
    const roles = rolesFromToken({ realm_access: { roles: ['offline_access', 'donor', 'hospital'] } });
    expect(roles).toEqual(['hospital', 'donor']);
    expect(primaryRole(roles)).toBe('hospital');
    expect(primaryRole([])).toBeUndefined();
  });
});
