import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface FakeKc {
  clientId: string;
  authenticated: boolean;
  tokenParsed?: Record<string, unknown>;
  init: ReturnType<typeof vi.fn>;
  register: ReturnType<typeof vi.fn>;
  login: ReturnType<typeof vi.fn>;
  logout: ReturnType<typeof vi.fn>;
  updateToken: ReturnType<typeof vi.fn>;
}

// Read only when a fake client is built or inited (inside tests), so a plain module constant is enough.
const h = { instances: [] as FakeKc[], authenticated: false };

class FakeKeycloak {
  clientId: string;
  authenticated = false;
  tokenParsed?: Record<string, unknown>;
  init = vi.fn(async (opts: { onLoad?: string }) => {
    this.authenticated = opts.onLoad === 'check-sso' && h.authenticated;
    if (this.authenticated) this.tokenParsed = { sub: 'u1', azp: this.clientId, realm_access: { roles: [] } };
    return this.authenticated;
  });
  register = vi.fn(async () => {});
  login = vi.fn(async () => {});
  logout = vi.fn(async () => {});
  updateToken = vi.fn(async () => true);
  constructor(cfg: { clientId: string }) {
    this.clientId = cfg.clientId;
    h.instances.push(this as unknown as FakeKc);
  }
}

// Not hoisted on purpose: the fake needs the module state above.
vi.doMock('keycloak-js', () => ({ default: FakeKeycloak }));
const { authStateFromKeycloak, getKeycloak, initKeycloak, login, logout, registerAs, resetKeycloakForTests, resolveClientId } = await import('./keycloak');

beforeEach(() => {
  h.instances.length = 0;
  h.authenticated = false;
  resetKeycloakForTests();
});
afterEach(() => vi.restoreAllMocks());

describe('Keycloak client selection at init', () => {
  it('defaults to medilink-frontend', () => {
    expect(resolveClientId()).toBe('medilink-frontend');
  });

  it('uses the client of the stored session, and ignores unknown values', () => {
    localStorage.setItem('medilink.kcClient', 'medilink-hospital');
    expect(resolveClientId()).toBe('medilink-hospital');
    localStorage.setItem('medilink.kcClient', 'evil-client');
    expect(resolveClientId()).toBe('medilink-frontend');
  });

  it('lets the sign-up role stored before the redirect win, so the code is exchanged by the client that started it', async () => {
    localStorage.setItem('medilink.kcClient', 'medilink-frontend');
    sessionStorage.setItem('medilink.signupRole', 'pharmacy');
    expect(resolveClientId()).toBe('medilink-pharmacy');

    h.authenticated = true;
    await expect(initKeycloak()).resolves.toBe(true);
    expect(h.instances).toHaveLength(1);
    expect(h.instances[0]!.clientId).toBe('medilink-pharmacy');
    expect(h.instances[0]!.init).toHaveBeenCalledWith(expect.objectContaining({ onLoad: 'check-sso', pkceMethod: 'S256' }));
    // Remembered, so a reload (refresh, logout) keeps using it.
    expect(localStorage.getItem('medilink.kcClient')).toBe('medilink-pharmacy');
    expect(authStateFromKeycloak().clientId).toBe('medilink-pharmacy');
  });

  it('falls back to the default client when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(resolveClientId()).toBe('medilink-frontend');
  });
});

describe('Role registration and sign in', () => {
  it('stores the role, then registers with the hospital client', async () => {
    await initKeycloak();
    await registerAs('hospital');
    expect(sessionStorage.getItem('medilink.signupRole')).toBe('hospital');
    expect(localStorage.getItem('medilink.kcClient')).toBe('medilink-hospital');
    const kc = h.instances.find((i) => i.clientId === 'medilink-hospital')!;
    expect(kc.init).toHaveBeenCalledWith(expect.not.objectContaining({ onLoad: expect.anything() }));
    expect(kc.register).toHaveBeenCalledWith({ redirectUri: `${window.location.origin}/` });
    // The page's own client did not open a registration.
    expect(h.instances[0]!.register).not.toHaveBeenCalled();
  });

  it('registers donors with the page client when it is medilink-frontend', async () => {
    await initKeycloak();
    await registerAs('donor');
    expect(sessionStorage.getItem('medilink.signupRole')).toBe('donor');
    expect(h.instances).toHaveLength(1);
    expect(h.instances[0]!.register).toHaveBeenCalledOnce();
  });

  it('still stores the role when sessionStorage throws, without breaking registration', async () => {
    await initKeycloak();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    await expect(registerAs('pharmacy')).resolves.toBeUndefined();
    expect(h.instances.find((i) => i.clientId === 'medilink-pharmacy')!.register).toHaveBeenCalledOnce();
  });

  it('signs in through medilink-frontend, forgetting an abandoned sign-up', async () => {
    sessionStorage.setItem('medilink.signupRole', 'hospital');
    await initKeycloak(); // the page started on the hospital client
    await login();
    expect(sessionStorage.getItem('medilink.signupRole')).toBeNull();
    expect(localStorage.getItem('medilink.kcClient')).toBe('medilink-frontend');
    const kc = h.instances.find((i) => i.clientId === 'medilink-frontend')!;
    expect(kc.login).toHaveBeenCalledOnce();
  });

  it('signs out with the session client and clears the stored role and client', async () => {
    sessionStorage.setItem('medilink.signupRole', 'pharmacy');
    h.authenticated = true;
    await initKeycloak();
    logout();
    expect(getKeycloak().logout).toHaveBeenCalledWith({ redirectUri: `${window.location.origin}/` });
    expect(getKeycloak().clientId).toBe('medilink-pharmacy');
    expect(sessionStorage.getItem('medilink.signupRole')).toBeNull();
    expect(localStorage.getItem('medilink.kcClient')).toBeNull();
  });
});
