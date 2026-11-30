#!/usr/bin/env bash
# Checks the submission layout: compose file valid and every build context exists.
cd "$(dirname "$0")/.."
docker compose -f docker-compose.yml config -q && echo "compose config OK"
grep -E "build: " docker-compose.yml | awk '{print $2}' | while read -r d; do [ -d "$d" ] && echo "ok  $d" || echo "MISSING $d"; done
