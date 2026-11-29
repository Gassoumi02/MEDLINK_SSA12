import { config } from '@/config';
import type { Role } from '@/api/types';
import type { AppRole } from './roles';

/** The roles anyone can sign up as. Admin accounts are only created by MediLink. */
export type SignupRole = 'donor' | 'hospital' | 'pharmacy';
export const SIGNUP_ROLES: SignupRole[] = ['donor', 'hospital', 'pharmacy'];

export const SIGNUP_ROLE_KEY = 'medilink.signupRole';
export const CLIENT_KEY = 'medilink.kcClient';

type Area = 'session' | 'local';
const store = (area: Area): Storage | null => {
  try {
    return area === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
};

/** Storage writes never throw: private mode or blocked storage only means the value isn't remembered. */
export function remember(key: string, value: string, area: Area) {
  try {
    store(area)?.setItem(key, value);
  } catch {
    /* not remembered */
  }
}

export function forget(key: string, area: Area) {
  try {
    store(area)?.removeItem(key);
  } catch {
    /* nothing to forget */
  }
}

const isSignupRole = (v: unknown): v is SignupRole => typeof v === 'string' && (SIGNUP_ROLES as string[]).includes(v);

export function readSignupRole(): SignupRole | null {
  try {
    const v = store('session')?.getItem(SIGNUP_ROLE_KEY);
    return isSignupRole(v) ? v : null;
  } catch {
    return null;
  }
}

export const clearSignupRole = () => forget(SIGNUP_ROLE_KEY, 'session');

export function clientForRole(role: SignupRole): string {
  if (role === 'hospital') return config.keycloakHospitalClientId;
  if (role === 'pharmacy') return config.keycloakPharmacyClientId;
  return config.keycloakClientId;
}

export const knownClients = () => [config.keycloakClientId, config.keycloakHospitalClientId, config.keycloakPharmacyClientId];

export function roleForClient(clientId: string | undefined): SignupRole | null {
  if (!clientId) return null;
  if (clientId === config.keycloakHospitalClientId) return 'hospital';
  if (clientId === config.keycloakPharmacyClientId) return 'pharmacy';
  if (clientId === config.keycloakClientId) return 'donor';
  return null;
}

/** Which sign-up this person started: the stored role, else the client that issued the token (`azp`). */
export function signupIntent(clientId: string | undefined): SignupRole {
  return readSignupRole() ?? roleForClient(clientId) ?? 'donor';
}

export const apiRole: Record<SignupRole, Role> = { donor: 'DONOR', hospital: 'HOSPITAL', pharmacy: 'PHARMACY' };

export const appRoleFromApi: Record<Role, AppRole> = { DONOR: 'donor', HOSPITAL: 'hospital', PHARMACY: 'pharmacy', ADMIN: 'admin' };
