#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG_DIR="$ROOT/.tmp/animadex"
LOG_FILE="$LOG_DIR/generation-daemon.log"
PID_FILE="$LOG_DIR/generation-daemon.pid"
DELAY="${ANIMADEX_DAEMON_DELAY:-5}"
ERROR_DELAY="${ANIMADEX_DAEMON_ERROR_DELAY:-120}"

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

log "animadex daemon start delay=${DELAY}s"

while true; do
  output=""
  if output="$("$NPX" tsx "$ROOT/scripts/generate-animadex-collection.mts" --next-missing 2>&1)"; then
    if printf '%s' "$output" | grep -q "No pending AnimaDex combinations to generate."; then
      log "daemon done: all collections populated"
      rm -f "$PID_FILE"
      exit 0
    fi
    combo="$(printf '%s' "$output" | sed -n 's/^\[1\/1\] //p' | head -1)"
    remaining="$(printf '%s' "$output" | sed -n 's/^  remaining: //p' | head -1)"
    log "daemon ok: ${combo:-?} (remaining=${remaining:-?})"
    sleep "$DELAY"
  else
    log "daemon error: $(printf '%s' "$output" | tr '\n' ' ' | head -c 500)"
    sleep "$ERROR_DELAY"
  fi
done
