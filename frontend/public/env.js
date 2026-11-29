// Runtime configuration. The Docker entrypoint overwrites this file from the
// API_URL, KEYCLOAK_URL, KEYCLOAK_REALM, KEYCLOAK_CLIENT_ID,
// KEYCLOAK_HOSPITAL_CLIENT_ID, KEYCLOAK_PHARMACY_CLIENT_ID,
// MAP_TILES_LIGHT and MAP_TILES_DARK env vars.
// Empty values fall back to the VITE_* build-time variables, then to defaults.
window.__MEDILINK_ENV__ = {};
