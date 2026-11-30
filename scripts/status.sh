#!/usr/bin/env bash
# State of every container of the platform, then the Eureka registrations and the main URLs.
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"
if [ -z "${COMPOSE_FILES:-}" ]; then
  COMPOSE_FILES="-f docker-compose.yml"
  [ -f docker-compose.local.yml ] && COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.local.yml"
fi
docker compose $COMPOSE_FILES ps -a --format '{{.Service}}\t{{.State}}\t{{.Status}}' | sort
echo
echo "Eureka registrations:"
curl -s -m 3 -H 'Accept: application/json' http://localhost:8761/eureka/apps \
  | grep -o '"name":"[A-Z-]*"' | cut -d'"' -f4 | sort -u | sed 's/^/  /' || echo "  (eureka not reachable)"
echo
echo "App http://localhost:3000 | Gateway http://localhost:8080 | Swagger http://localhost:8080/swagger-ui.html"
echo "Eureka http://localhost:8761 | Keycloak http://localhost:8180 (admin/admin)"
