/** Keycloak realm roles used by MediLink (lower case, as in `realm_access.roles`). */
export type AppRole = 'admin' | 'hospital' | 'pharmacy' | 'donor';

export const APP_ROLES: AppRole[] = ['admin', 'hospital', 'pharmacy', 'donor'];

export const roleLabel: Record<AppRole, string> = {
  admin: 'Administrator',
  hospital: 'Hospital',
  pharmacy: 'Pharmacy',
  donor: 'Donor',
};

export const roleHome: Record<AppRole, string> = {
  admin: '/admin',
  hospital: '/hospital',
  pharmacy: '/pharmacy',
  donor: '/donor',
};

export function rolesFromToken(parsed: { realm_access?: { roles?: string[] } } | undefined): AppRole[] {
  const raw = parsed?.realm_access?.roles ?? [];
  return APP_ROLES.filter((r) => raw.includes(r));
}

/** The role whose area opens after sign-in (admin wins, then site roles, then donor). */
export const primaryRole = (roles: AppRole[]): AppRole | undefined => APP_ROLES.find((r) => roles.includes(r));
