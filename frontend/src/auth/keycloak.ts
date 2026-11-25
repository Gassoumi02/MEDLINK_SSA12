import Keycloak, { type KeycloakTokenParsed } from 'keycloak-js';
import { config } from '@/config';
import { rolesFromToken } from './roles';
import type { AuthState, TokenProfile } from './AuthContext';

export const keycloak = new Keycloak({
  url: config.keycloakUrl,
  realm: config.keycloakRealm,
  clientId: config.keycloakClientId,
});

let initPromise: Promise<boolean> | null = null;

/**
 * Initialises Keycloak once (React StrictMode mounts twice in dev).
 * check-sso: a signed-in visitor goes straight in; anyone else sees the welcome screen
 * with "Create account" (keycloak.register) and "Sign in" (keycloak.login).
 */
export function initKeycloak(): Promise<boolean> {
  initPromise ??= keycloak.init({
    onLoad: 'check-sso',
    silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
    pkceMethod: 'S256',
    checkLoginIframe: false,
    responseMode: 'fragment',
  });
  initPromise.catch(() => {
    initPromise = null;
  });
  return initPromise;
}

type Parsed = KeycloakTokenParsed & {
  preferred_username?: string;
  email?: string;
  given_name?: string;
  family_name?: string;
  name?: string;
  phone_number?: string;
};

export function profileFromToken(t: Parsed | undefined): TokenProfile {
  return {
    sub: t?.sub ?? '',
    username: t?.preferred_username ?? '',
    email: t?.email,
    givenName: t?.given_name,
    familyName: t?.family_name,
    name: t?.name,
    phone: t?.phone_number,
  };
}

export async function getFreshToken(): Promise<string | undefined> {
  if (!keycloak.authenticated) return undefined;
  try {
    await keycloak.updateToken(30);
  } catch {
    keycloak.login();
    return undefined;
  }
  return keycloak.token;
}

/** Keycloak registration page; new accounts get the donor role and land on onboarding. */
export function register() {
  keycloak.register({ redirectUri: window.location.origin + '/' });
}

export function login() {
  keycloak.login({ redirectUri: window.location.href });
}

export function logout() {
  keycloak.logout({ redirectUri: window.location.origin + '/' });
}

export function authStateFromKeycloak(): AuthState {
  const parsed = keycloak.tokenParsed as Parsed | undefined;
  const roles = rolesFromToken(parsed);
  return {
    profile: profileFromToken(parsed),
    roles,
    hasRole: (...r) => r.some((x) => roles.includes(x)),
    getToken: getFreshToken,
    logout,
  };
}

// Keep the session alive while the tab is open.
keycloak.onTokenExpired = () => {
  keycloak.updateToken(30).catch(() => keycloak.login());
};
