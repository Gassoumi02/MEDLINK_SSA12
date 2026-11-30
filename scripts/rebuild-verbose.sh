#!/usr/bin/env bash
# Kills a stuck compose build, then rebuilds one service with plain progress output (last lines shown).
# Usage: bash scripts/rebuild-verbose.sh user-service
cd "$(dirname "$0")/.."
pkill -f "docker compose .*--build" 2>/dev/null; sleep 2
COMPOSE_FILES="-f docker-compose.yml -f docker-compose.local.yml"
timeout 900 docker compose $COMPOSE_FILES build --progress=plain "$1" > /tmp/build-$1.log 2>&1
code=$?
tail -25 /tmp/build-$1.log
echo "build exit=$code"
[ $code -eq 0 ] && docker compose $COMPOSE_FILES up -d --no-deps "$1" 2>&1 | tail -3
