#!/usr/bin/env bash
# Kept for old instructions: same as `npm run typecheck` in api/ or app/ (one heavy job at a time, see scripts/heavy-lock.mjs).
# Usage: bash scripts/typecheck.sh api|app
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/${1:-api}"
exec npm run --silent typecheck
