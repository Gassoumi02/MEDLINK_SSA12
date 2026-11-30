/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_KEYCLOAK_URL?: string;
  readonly VITE_KEYCLOAK_REALM?: string;
  readonly VITE_KEYCLOAK_CLIENT_ID?: string;
  readonly VITE_KEYCLOAK_HOSPITAL_CLIENT_ID?: string;
  readonly VITE_KEYCLOAK_PHARMACY_CLIENT_ID?: string;
  /** Optional tile URL overrides for MapView (runtime MAP_TILES_* in env.js wins; default: tile.openstreetmap.org). */
  readonly VITE_MAP_TILES_LIGHT?: string;
  readonly VITE_MAP_TILES_DARK?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
