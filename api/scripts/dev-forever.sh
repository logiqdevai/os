#!/usr/bin/env bash
# Dev runner for heavy parallel editing on Windows (nest --watch never settles when many files change).
# Every few seconds: if src/ changed and has been quiet for QUIET seconds, run an SWC build and restart the API.
# Each build runs from its own snapshot of dist/ (the next rebuild wipes dist/ while the API is still loading).
# If a new build does not become healthy (e.g. a half-finished edit crashes on start), the last good build is restarted.
cd "$(dirname "$0")/.."
QUIET=${QUIET:-6}
BOOT_TIMEOUT=${BOOT_TIMEOUT:-150}
HANG_TIMEOUT=${HANG_TIMEOUT:-120}
PID=""
SLOT=""
GOOD=""

stamp() { find src -type f -name '*.ts' -newer .dev-stamp 2>/dev/null | head -1; }
healthy() { curl -s -m 2 localhost:3000/health 2>/dev/null | grep -q '"ok"'; }

free_port() {
  [ -n "$PID" ] && kill "$PID" 2>/dev/null
  powershell -NoProfile -Command "\$p=(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue).OwningProcess | Select-Object -Unique; foreach(\$i in \$p){ Stop-Process -Id \$i -Force -ErrorAction SilentlyContinue }" >/dev/null 2>&1
}

run_slot() {
  free_port
  npx dotenv run -f .env.staging -- node "$1/main.js" 2>&1 | grep --line-buffered -E "ERROR|Error|started|EADDRINUSE|Exception" &
  PID=$!
  local waited=0
  while [ $waited -lt "$BOOT_TIMEOUT" ]; do
    sleep 3; waited=$((waited+3))
    healthy && return 0
  done
  return 1
}

build_and_start() {
  echo "[dev] building $(date +%T)"
  touch .dev-stamp
  if npx nest build >/tmp/lq-build.log 2>&1; then
    SLOT=$([ "$GOOD" = ".dev-run-a" ] && echo ".dev-run-b" || echo ".dev-run-a")
    rm -rf "$SLOT" && cp -r dist "$SLOT"
    if run_slot "$SLOT"; then
      GOOD="$SLOT"; echo "[dev] started $(date +%T) ($SLOT)"
    else
      echo "[dev] new build failed to start $(date +%T)"
      if [ -n "$GOOD" ]; then run_slot "$GOOD" && echo "[dev] restored last good build ($GOOD)"; fi
    fi
  else
    echo "[dev] build failed:"; tail -20 /tmp/lq-build.log
  fi
}

build_and_start
while true; do
  sleep 3
  if [ -n "$(stamp)" ]; then
    newest=$(find src -type f -name '*.ts' -printf '%T@\n' 2>/dev/null | sort -n | tail -1 | cut -d. -f1)
    now=$(date +%s)
    if [ $((now - newest)) -ge "$QUIET" ]; then build_and_start; fi
  fi
  # Restart the last good build if the API process died, or hangs for HANG_TIMEOUT. A live process that is only busy is
  # left alone: heavy work (a very large board, for example) can block the API for a while.
  if ! healthy; then
    waited=5; sleep 5
    while ! healthy && [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null && [ $waited -lt "$HANG_TIMEOUT" ]; do
      sleep 3; waited=$((waited+3))
    done
    if ! healthy; then
      if [ -n "$GOOD" ]; then echo "[dev] API down, restarting $GOOD"; run_slot "$GOOD"; else build_and_start; fi
    fi
  fi
done
