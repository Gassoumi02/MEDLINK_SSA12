#!/usr/bin/env bash
# Demo through the gateway without stopping any container (no resilience section).
cd "$(dirname "$0")/.."
sed -i 's/\r$//' scripts/*.sh
MODE=${MODE:-gateway} SKIP_RESILIENCE=1 bash scripts/demo.sh
