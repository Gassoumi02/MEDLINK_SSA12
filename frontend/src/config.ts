/**
 * Runtime configuration. `public/env.js` (rewritten by the container entrypoint)
 * wins over the build-time `VITE_*` variables, so one build runs anywhere.
 */
export interface RuntimeEnv {
  API_URL?: string;
  KEYCLOAK_URL?: string;
  KEYCLOAK_REALM?: string;
  KEYCLOAK_CLIENT_ID?: string;
  /** Public PKCE client whose registration page is themed for hospitals. Default medilink-hospital. */
  KEYCLOAK_HOSPITAL_CLIENT_ID?: string;
  /** Public PKCE client whose registration page is themed for pharmacies. Default medilink-pharmacy. */
  KEYCLOAK_PHARMACY_CLIENT_ID?: string;
  /** Optional map tile URL templates (e.g. a keyed provider). Default: tile.openstreetmap.org. */
  MAP_TILES_LIGHT?: string;
  MAP_TILES_DARK?: string;
}

declare global {
  interface Window {
    __MEDILINK_ENV__?: RuntimeEnv;
  }
}

const pick = (...values: Array<string | undefined>): string | undefined =>
  values.find((v) => typeof v === 'string' && v.trim() !== '' && !v.startsWith('${'));

const runtime: RuntimeEnv = (typeof window !== 'undefined' && window.__MEDILINK_ENV__) || {};

/** Standard OpenStreetMap tile server. MapView calms it per theme with CSS filters on the tile pane. */
export const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export const config = {
  apiUrl: (pick(runtime.API_URL, import.meta.env.VITE_API_URL) ?? 'http://localhost:8080').replace(/\/+$/, ''),
  keycloakUrl: (pick(runtime.KEYCLOAK_URL, import.meta.env.VITE_KEYCLOAK_URL) ?? 'http://localhost:8180').replace(/\/+$/, ''),
  keycloakRealm: pick(runtime.KEYCLOAK_REALM, import.meta.env.VITE_KEYCLOAK_REALM) ?? 'medilink',
  keycloakClientId: pick(runtime.KEYCLOAK_CLIENT_ID, import.meta.env.VITE_KEYCLOAK_CLIENT_ID) ?? 'medilink-frontend',
  keycloakHospitalClientId:
    pick(runtime.KEYCLOAK_HOSPITAL_CLIENT_ID, import.meta.env.VITE_KEYCLOAK_HOSPITAL_CLIENT_ID) ?? 'medilink-hospital',
  keycloakPharmacyClientId:
    pick(runtime.KEYCLOAK_PHARMACY_CLIENT_ID, import.meta.env.VITE_KEYCLOAK_PHARMACY_CLIENT_ID) ?? 'medilink-pharmacy',
  mapTilesLight: pick(runtime.MAP_TILES_LIGHT, import.meta.env.VITE_MAP_TILES_LIGHT) ?? OSM_TILES,
  mapTilesDark: pick(runtime.MAP_TILES_DARK, import.meta.env.VITE_MAP_TILES_DARK) ?? OSM_TILES,
} as const;
