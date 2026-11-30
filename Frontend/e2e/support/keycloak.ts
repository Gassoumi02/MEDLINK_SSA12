import { request, type APIRequestContext } from '@playwright/test';
import { GATEWAY_URL, KEYCLOAK_URL, REALM } from './env';

/** Keycloak admin REST API, as the master admin (admin/admin, client admin-cli). */
export class KeycloakAdmin {
  private constructor(
    private readonly api: APIRequestContext,
    private readonly token: string,
  ) {}

  static async connect(): Promise<KeycloakAdmin> {
    const api = await request.newContext({ baseURL: KEYCLOAK_URL });
    const res = await api.post('/realms/master/protocol/openid-connect/token', {
      form: { grant_type: 'password', client_id: 'admin-cli', username: 'admin', password: 'admin' },
    });
    if (!res.ok()) throw new Error(`Keycloak master token: ${res.status()} ${await res.text()}`);
    return new KeycloakAdmin(api, (await res.json()).access_token);
  }

  private get headers() {
    return { Authorization: `Bearer ${this.token}` };
  }

  /** Creates an enabled, verified user with a password and the given realm roles. Returns the Keycloak id. */
  async createUser(u: { username: string; password: string; email: string; firstName: string; lastName: string; roles: string[] }): Promise<string> {
    const res = await this.api.post(`/admin/realms/${REALM}/users`, {
      headers: this.headers,
      data: {
        username: u.username,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        enabled: true,
        emailVerified: true,
        requiredActions: [],
        credentials: [{ type: 'password', value: u.password, temporary: false }],
      },
    });
    if (res.status() !== 201) throw new Error(`create user ${u.username}: ${res.status()} ${await res.text()}`);
    const id = (res.headers()['location'] ?? '').split('/').pop()!;
    const roles = [];
    for (const name of u.roles) {
      const r = await this.api.get(`/admin/realms/${REALM}/roles/${name}`, { headers: this.headers });
      if (!r.ok()) throw new Error(`role ${name}: ${r.status()}`);
      roles.push(await r.json());
    }
    const map = await this.api.post(`/admin/realms/${REALM}/users/${id}/role-mappings/realm`, { headers: this.headers, data: roles });
    if (map.status() !== 204) throw new Error(`role mapping ${u.username}: ${map.status()} ${await map.text()}`);
    return id;
  }

  async findUser(username: string): Promise<{ id: string; username: string; enabled: boolean } | undefined> {
    const res = await this.api.get(`/admin/realms/${REALM}/users`, { headers: this.headers, params: { username, exact: 'true' } });
    return (await res.json())[0];
  }

  async dispose() {
    await this.api.dispose();
  }
}

export interface QaUser {
  username: string;
  password: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  keycloakId: string;
}

/** A fresh QA donor in Keycloak (realm role donor, no MediLink profile yet). */
export async function createQaDonor(prefix = 'qa-donor'): Promise<QaUser> {
  const ts = Date.now();
  // Names accept letters only (the onboarding validates them), so the unique suffix is spelled in letters.
  const suffix = String(ts).slice(-6).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!);
  const user = {
    username: `${prefix}-${ts}`,
    password: `Qa-${ts}!`,
    email: `${prefix}-${ts}@qa.medilink.test`,
    firstName: 'Qa',
    lastName: `Donor ${suffix[0]!.toUpperCase()}${suffix.slice(1)}`,
    roles: ['donor'],
  };
  const kc = await KeycloakAdmin.connect();
  try {
    const keycloakId = await kc.createUser(user);
    return { ...user, keycloakId, fullName: `${user.firstName} ${user.lastName}` };
  } finally {
    await kc.dispose();
  }
}

/** Password-grant token for a realm user (client medilink-frontend allows direct access grants for scripts). */
export async function userToken(username: string, password = username): Promise<string> {
  const api = await request.newContext({ baseURL: KEYCLOAK_URL });
  try {
    const res = await api.post(`/realms/${REALM}/protocol/openid-connect/token`, {
      form: { grant_type: 'password', client_id: 'medilink-frontend', username, password },
    });
    if (!res.ok()) throw new Error(`token for ${username}: ${res.status()} ${await res.text()}`);
    return (await res.json()).access_token;
  } finally {
    await api.dispose();
  }
}

/** Gateway client with a user's bearer token. Used for setup and cross-checks only, never in place of the UI step under test. */
export async function gatewayAs(username: string, password = username) {
  const token = await userToken(username, password);
  return request.newContext({ baseURL: GATEWAY_URL, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
}

/** O- units at a site, read through the gateway (cross-check for the Stock page). */
export async function bloodUnits(siteId: number, group: string): Promise<number> {
  const api = await gatewayAs('hospital');
  try {
    const res = await api.get(`/api/stocks/site/${siteId}`);
    const items: Array<{ type: string; bloodGroup?: string; quantity: number }> = (await res.json()).items ?? [];
    return items.find((i) => i.type === 'BLOOD' && i.bloodGroup === group)?.quantity ?? 0;
  } finally {
    await api.dispose();
  }
}
