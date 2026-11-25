import path from 'node:path';

export const APP_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
export const GATEWAY_URL = process.env.E2E_GATEWAY_URL ?? 'http://localhost:8080';
export const KEYCLOAK_URL = process.env.E2E_KEYCLOAK_URL ?? 'http://localhost:8180';
export const REALM = 'medilink';

/** The test logins of the realm (password = username). */
export const ROLES = ['admin', 'hospital', 'pharmacy', 'donor'] as const;
export type Role = (typeof ROLES)[number];
export const HOME: Record<Role, string> = { admin: '/admin', hospital: '/hospital', pharmacy: '/pharmacy', donor: '/donor' };

export const E2E_DIR = path.resolve(__dirname, '..');
export const AUTH_DIR = path.join(E2E_DIR, '.auth');
export const REPORT_DIR = path.join(E2E_DIR, 'reports');
export const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR ?? path.resolve(E2E_DIR, '..', '..', 'screenshots', 'qa');

export const storageStateFor = (user: string) => path.join(AUTH_DIR, `${user}.json`);

/** Hôpital Charles Nicolle and the pharmacy, as seeded. */
export const HOSPITAL_SITE = 2;
export const PHARMACY_SITE = 4;
export const DEMO_NEED = 'demo-o-neg-charles-nicolle';

/** yyyy-MM-dd in Africa/Tunis (the stack and the browser both use it). */
export function tunisDate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
