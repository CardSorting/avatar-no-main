#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG_DIR="$ROOT/.tmp/gacha/cron"
LOG_FILE="$LOG_DIR/portrait-generation.log"
PID_FILE="$LOG_DIR/portrait-daemon.pid"
DELAY="${PORTRAIT_DAEMON_DELAY:-5}"
ERROR_DELAY="${PORTRAIT_DAEMON_ERROR_DELAY:-60}"

NPX=""
if [[ -f "$LOG_DIR/npx.path" ]]; then
  NPX="$(tr -d '\n' <"$LOG_DIR/npx.path")"
fi
if [[ -z "$NPX" || ! -x "$NPX" ]]; then
  NPX="$(command -v npx || true)"
fi
if [[ -z "$NPX" ]]; then
  echo "error: npx not found" >&2
  exit 1
fi

log() {
  printf '%s %s\n' "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" "$*" >>"$LOG_FILE"
}

log "daemon start delay=${DELAY}s"

while true; do
  output=""
  if output="$("$NPX" tsx "$ROOT/scripts/generate-collection-primary-portrait.mts" --next-missing 2>&1)"; then
    if printf '%s' "$output" | grep -q "No mystery placeholder portraits left to generate."; then
      log "daemon done: backlog complete"
      rm -f "$PID_FILE"
      exit 0
    fi
    character="$(printf '%s' "$output" | sed -n 's/^  character: //p' | head -1)"
    remaining="$(printf '%s' "$output" | sed -n 's/^  remaining: //p' | head -1)"
    log "daemon ok: $character (remaining=${remaining:-?})"
    sleep "$DELAY"
  else
    log "daemon error: $(printf '%s' "$output" | tr '\n' ' ' | head -c 500)"
    sleep "$ERROR_DELAY"
  fi
done
