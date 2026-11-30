#!/usr/bin/env bash
# Rebuild and restart only the given compose services, keeping data volumes.
# Usage: bash scripts/rebuild.sh frontend [api-gateway ...]
cd "$(dirname "$0")/.."
COMPOSE_FILES=${COMPOSE_FILES:-"-f docker-compose.yml -f docker-compose.local.yml"}
docker compose $COMPOSE_FILES up -d --build --no-deps "$@" 2>&1 | grep -iE "error|fail|built|started|recreated" | tail -20
for i in $(seq 1 60); do
  s=$(docker compose $COMPOSE_FILES ps --format '{{.Service}} {{.Health}}' "$@")
  echo "$s" | grep -qv healthy || break; sleep 3
done
docker compose $COMPOSE_FILES ps --format '{{.Service}}\t{{.Status}}' "$@"
