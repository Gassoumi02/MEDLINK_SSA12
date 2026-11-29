import Keycloak, { type KeycloakInitOptions, type KeycloakTokenParsed } from 'keycloak-js';
import { config } from '@/config';
import { rolesFromToken } from './roles';
import type { AuthState, TokenProfile } from './AuthContext';
import { CLIENT_KEY, clearSignupRole, clientForRole, forget, knownClients, readSignupRole, remember, SIGNUP_ROLE_KEY, type SignupRole } from './signup';

/**
 * Three public PKCE clients share the realm: `medilink-frontend` (donors, and every sign in),
 * `medilink-hospital` and `medilink-pharmacy` (their registration pages carry their own theme).
 * The authorization code must be exchanged by the client that started the flow, and refresh / logout
 * must use it too, so the app picks its client at load:
 *   1. sessionStorage `medilink.signupRole` (set just before a role registration redirect),
 *   2. else localStorage `medilink.kcClient` (the client of the current session),
 *   3. else `medilink-frontend`.
 */
export function resolveClientId(): string {
  const role = readSignupRole();
  if (role) return clientForRole(role);
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(CLIENT_KEY);
  } catch {
    /* storage blocked: use the default client */
  }
  return stored && knownClients().includes(stored) ? stored : config.keycloakClientId;
}

const newClient = (clientId: string) => new Keycloak({ url: config.keycloakUrl, realm: config.keycloakRealm, clientId });

let instance: Keycloak | null = null;

/** The Keycloak instance of this page, created on first use with the client resolved above. */
export function getKeycloak(): Keycloak {
  if (!instance) {
    const kc = newClient(resolveClientId());
    // Keep the session alive while the tab is open.
    kc.onTokenExpired = () => {
      kc.updateToken(30).catch(() => login());
    };
    instance = kc;
  }
  return instance;
}

const baseInit: KeycloakInitOptions = { pkceMethod: 'S256', checkLoginIframe: false, responseMode: 'fragment' };

let initPromise: Promise<boolean> | null = null;

/**
 * Initialises Keycloak once (React StrictMode mounts twice in dev).
 * check-sso: a signed-in visitor goes straight in; anyone else sees the welcome screen.
 * After a successful sign in the client is remembered, so a reload refreshes with the same client.
 */
export function initKeycloak(): Promise<boolean> {
  initPromise ??= (async () => {
    const kc = getKeycloak();
    const authenticated = await kc.init({
      ...baseInit,
      onLoad: 'check-sso',
      silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
    });
    if (authenticated && kc.clientId) remember(CLIENT_KEY, kc.clientId, 'local');
    return authenticated;
  })();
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
  azp?: string;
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
  const kc = getKeycloak();
  if (!kc.authenticated) return undefined;
  try {
    await kc.updateToken(30);
  } catch {
    void login();
    return undefined;
  }
  return kc.token;
}

/** Forces a token refresh (e.g. after an admin approved this account, so the new realm role arrives). */
export async function refreshNow(): Promise<boolean> {
  const kc = getKeycloak();
  if (!kc.authenticated) return false;
  return kc.updateToken(-1);
}

/**
 * Registration as a role. The role is stored first (so the app knows, on return, which client to init
 * and which onboarding to show), then the role's own client opens its themed registration page.
 * A client other than the page's one gets a light init (no check-sso round trip) so it can build its URL.
 */
export async function registerAs(role: SignupRole): Promise<void> {
  remember(SIGNUP_ROLE_KEY, role, 'session');
  const clientId = clientForRole(role);
  remember(CLIENT_KEY, clientId, 'local');
  const current = getKeycloak();
  const redirectUri = window.location.origin + '/';
  if (current.clientId === clientId) {
    await current.register({ redirectUri });
    return;
  }
  const kc = newClient(clientId);
  await kc.init(baseInit);
  await kc.register({ redirectUri });
}

/** Sign in always goes through `medilink-frontend`: SSO is realm-wide, so the role comes from the account. */
export async function login(): Promise<void> {
  const current = getKeycloak();
  clearSignupRole();
  remember(CLIENT_KEY, config.keycloakClientId, 'local');
  const redirectUri = window.location.href;
  if (current.clientId === config.keycloakClientId) {
    await current.login({ redirectUri });
    return;
  }
  const kc = newClient(config.keycloakClientId);
  await kc.init(baseInit);
  await kc.login({ redirectUri });
}

/** Signs out with the session's client, and forgets the stored role and client. */
export function logout() {
  clearSignupRole();
  forget(CLIENT_KEY, 'local');
  void getKeycloak().logout({ redirectUri: window.location.origin + '/' });
}

export function authStateFromKeycloak(): AuthState {
  const kc = getKeycloak();
  const parsed = kc.tokenParsed as Parsed | undefined;
  const roles = rolesFromToken(parsed);
  return {
    profile: profileFromToken(parsed),
    roles,
    hasRole: (...r) => r.some((x) => roles.includes(x)),
    clientId: parsed?.azp ?? kc.clientId,
    getToken: getFreshToken,
    refresh: refreshNow,
    logout,
  };
}

/** Tests only: forget the instance so the next call resolves the client again. */
export function resetKeycloakForTests() {
  instance = null;
  initPromise = null;
}
