#!/usr/bin/env bash
# Rebuild several services one after another with visible progress (see rebuild-verbose.sh).
cd "$(dirname "$0")"
for s in "$@"; do echo "##### $s"; bash rebuild-verbose.sh "$s" | tail -6; done
