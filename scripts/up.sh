#!/usr/bin/env bash
# Fresh start of the whole platform: wipes the volumes, rebuilds every image from the local sibling folders
# (docker-compose.local.yml), starts everything, then prints the status.
# Usage (Docker runs in WSL):  wsl -d Ubuntu-22.04 --cd /mnt/c/Users/MSI/medlink-platform -- bash scripts/up.sh
# Monorepo checkout (no sibling folders): COMPOSE_FILES="-f docker-compose.yml" bash scripts/up.sh
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"
COMPOSE_FILES=${COMPOSE_FILES:-"-f docker-compose.yml -f docker-compose.local.yml"}
sed -i 's/\r$//' scripts/*.sh 2>/dev/null   # in case Windows checked them out with CRLF
docker compose $COMPOSE_FILES down -v --remove-orphans
docker compose $COMPOSE_FILES up -d --build 2>&1 | grep -iE "error|fail|built|started|healthy" | tail -40
COMPOSE_FILES="$COMPOSE_FILES" bash scripts/status.sh
