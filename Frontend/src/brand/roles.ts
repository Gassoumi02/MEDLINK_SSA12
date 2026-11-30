import { useEffect } from 'react';
import type { AppRole } from '@/auth/roles';

/**
 * Per-role palettes (ROLE-SIGNUP-SPEC, "Role themes"). Same layout, type and pulse map for every role;
 * only these colours and the copy change.
 * - `hero` / `hero2`: the deep background of the role's first-impression surfaces (sign-up, pending screen).
 * - `glow`: the pulse map's hospital colour and the hint on the welcome role choice.
 * - `fill`: the AA-safe fill that carries white text (the spec's hospital #0E8A8A is 4.18:1 with white,
 *   so the fill is the deeper #0A7878 at 5.29:1, as on the Keycloak pages; #0E8A8A stays the icon / brand accent).
 */
export const rolePalette = {
  donor: { hero: '#2A0714', hero2: '#3E0B1E', glow: '#FF375F', fill: '#D3003F' },
  hospital: { hero: '#062A2E', hero2: '#0B3D42', glow: '#30C7C0', fill: '#0A7878' },
  pharmacy: { hero: '#08261A', hero2: '#0E3A27', glow: '#34C77B', fill: '#0F7A47' },
  admin: { hero: '#14151C', hero2: '#1E2030', glow: '#8B85FF', fill: '#4F46E5' },
} as const satisfies Record<AppRole, { hero: string; hero2: string; glow: string; fill: string }>;

/** In-app accent tokens (mirrors the `[data-role]` blocks of styles/index.css; roles.test.ts checks both). */
export const appAccent = {
  donor: { light: { accent: '#ff2d55', fill: '#d3003f', ink: '#c00d3e' }, dark: { accent: '#ff375f', fill: '#d0104a', ink: '#ff6482' } },
  hospital: { light: { accent: '#0e8a8a', fill: '#0a7878', ink: '#0a6b6b' }, dark: { accent: '#30c7c0', fill: '#0a7878', ink: '#4fd6cf' } },
  pharmacy: { light: { accent: '#13854f', fill: '#0f7a47', ink: '#0c6b3e' }, dark: { accent: '#34c77b', fill: '#0f7a47', ink: '#4cd68c' } },
  admin: { light: { accent: '#4f46e5', fill: '#4f46e5', ink: '#4338ca' }, dark: { accent: '#8b85ff', fill: '#4f46e5', ink: '#a5a0ff' } },
} as const satisfies Record<AppRole, Record<'light' | 'dark', { accent: string; fill: string; ink: string }>>;

/** Sets `<html data-role>` while mounted, so the accent tokens follow the role whose screen is showing. */
export function useRoleTheme(role: AppRole | undefined) {
  useEffect(() => {
    if (!role) return;
    const root = document.documentElement;
    const prev = root.getAttribute('data-role');
    root.setAttribute('data-role', role);
    return () => {
      if (prev) root.setAttribute('data-role', prev);
      else root.removeAttribute('data-role');
    };
  }, [role]);
}
