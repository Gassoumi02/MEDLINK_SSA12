#!/bin/sh
# Writes /usr/share/nginx/html/env.js from the container environment, so one image runs anywhere.
# Variables: API_URL, KEYCLOAK_URL, KEYCLOAK_REALM, KEYCLOAK_CLIENT_ID,
# KEYCLOAK_HOSPITAL_CLIENT_ID, KEYCLOAK_PHARMACY_CLIENT_ID,
# MAP_TILES_LIGHT, MAP_TILES_DARK (empty = build-time default).
set -eu

TARGET="${MEDILINK_ENV_FILE:-/usr/share/nginx/html/env.js}"

# Escape backslashes and double quotes for a JS string literal.
esc() { printf '%s' "$1" | sed 's/[\\"]/\\&/g'; }

{
  echo 'window.__MEDILINK_ENV__ = {'
  echo "  API_URL: \"$(esc "${API_URL:-}")\","
  echo "  KEYCLOAK_URL: \"$(esc "${KEYCLOAK_URL:-}")\","
  echo "  KEYCLOAK_REALM: \"$(esc "${KEYCLOAK_REALM:-}")\","
  echo "  KEYCLOAK_CLIENT_ID: \"$(esc "${KEYCLOAK_CLIENT_ID:-}")\","
  echo "  KEYCLOAK_HOSPITAL_CLIENT_ID: \"$(esc "${KEYCLOAK_HOSPITAL_CLIENT_ID:-}")\","
  echo "  KEYCLOAK_PHARMACY_CLIENT_ID: \"$(esc "${KEYCLOAK_PHARMACY_CLIENT_ID:-}")\","
  echo "  MAP_TILES_LIGHT: \"$(esc "${MAP_TILES_LIGHT:-}")\","
  echo "  MAP_TILES_DARK: \"$(esc "${MAP_TILES_DARK:-}")\""
  echo '};'
} > "$TARGET"

echo "medilink: wrote $TARGET (API_URL=${API_URL:-default}, KEYCLOAK_URL=${KEYCLOAK_URL:-default})"
