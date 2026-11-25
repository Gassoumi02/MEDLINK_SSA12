#!/usr/bin/env bash
# Resilience e2e: stops matching-service, checks the donor gets a friendly
# "matching service unavailable" toast when booking, then starts it again.
#
# Run from Windows (Git Bash), Docker running inside WSL:
#   bash /c/Users/MSI/medlink-frontend/frontend/e2e/run-resilience.sh
# or from inside WSL (Playwright still runs on Windows through cmd.exe):
#   bash /mnt/c/Users/MSI/medlink-frontend/frontend/e2e/run-resilience.sh
#
# The spec itself runs the stop/start commands below (RESILIENCE_STOP_CMD / RESILIENCE_START_CMD),
# from the platform root C:\Users\MSI\medlink-platform with the local compose override.
set -u
DISTRO=${WSL_DISTRO:-Ubuntu-22.04}
PLATFORM_WSL=/mnt/c/Users/MSI/medlink-platform
COMPOSE="docker compose -f docker-compose.yml -f docker-compose.local.yml"
E2E_WIN='C:\Users\MSI\medlink-frontend\frontend\e2e'

in_wsl() { grep -qi microsoft /proc/version 2>/dev/null && [ -n "${WSL_DISTRO_NAME:-}" ]; }

# docker compose for the platform, whichever side we are on.
dc() {
  if in_wsl; then (cd "$PLATFORM_WSL" && $COMPOSE "$@")
  else MSYS_NO_PATHCONV=1 wsl.exe -d "$DISTRO" --cd "$PLATFORM_WSL" -- $COMPOSE "$@"; fi
}

# Safety net: whatever happens, matching-service is started again.
trap 'echo "== making sure matching-service is running"; dc start matching-service >/dev/null 2>&1' EXIT

echo "== stack before"
dc ps matching-service appointment-service api-gateway

# Commands the spec runs (it executes on Windows, so they go through wsl.exe).
export RESILIENCE_STOP_CMD="wsl -d $DISTRO --cd $PLATFORM_WSL -- $COMPOSE stop -t 2 matching-service"
export RESILIENCE_START_CMD="wsl -d $DISTRO --cd $PLATFORM_WSL -- $COMPOSE start matching-service"

echo "== running the resilience spec"
if in_wsl; then
  cmd.exe /c "cd /d $E2E_WIN && set RESILIENCE_STOP_CMD=$RESILIENCE_STOP_CMD&& set RESILIENCE_START_CMD=$RESILIENCE_START_CMD&& npx playwright test --project=resilience"
else
  cd "$(dirname "$0")" && npx playwright test --project=resilience
fi
status=$?

echo "== stack after"
dc ps matching-service
exit $status
