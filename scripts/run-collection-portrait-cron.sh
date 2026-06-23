#!/usr/bin/env bash
# Cron-safe runner: generates collection primary portraits one at a time until done.
#
# Env (optional):
#   PORTRAIT_CRON_BATCH   portraits per invocation (default: 1)
#   PORTRAIT_CRON_DELAY   seconds between portraits in a batch (default: 3)
#
# Logs: .tmp/gacha/cron/portrait-generation.log

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

LOG_DIR="$ROOT/.tmp/gacha/cron"
LOG_FILE="$LOG_DIR/portrait-generation.log"
LOCK_DIR="$LOG_DIR/portrait-generation.lockdir"
BATCH="${PORTRAIT_CRON_BATCH:-1}"
DELAY="${PORTRAIT_CRON_DELAY:-3}"

mkdir -p "$LOG_DIR"

log() {
  printf '%s %s\n' "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" "$*" >>"$LOG_FILE"
}

# Prevent overlapping cron invocations (mkdir lock — portable on macOS).
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  log "skip: previous portrait cron run still active"
  exit 0
fi
trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT

export PATH="${PATH:-/usr/local/bin:/usr/bin:/bin}:/usr/sbin:/sbin"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  # shellcheck disable=SC1090
  source "$HOME/.nvm/nvm.sh"
fi

NPX=""
if [[ -f "$LOG_DIR/npx.path" ]]; then
  NPX="$(tr -d '\n' <"$LOG_DIR/npx.path")"
fi
if [[ -z "$NPX" || ! -x "$NPX" ]]; then
  NPX="$(command -v npx || true)"
fi
if [[ -z "$NPX" || ! -x "$NPX" ]]; then
  log "error: npx not found — re-run npm run generate:collection-portrait:cron:install"
  exit 1
fi

if [[ ! -f "$ROOT/.env" && ! -f "$ROOT/.env.local" ]]; then
  log "error: missing .env — OPENROUTER_API_KEY required"
  exit 1
fi

log "cron start batch=$BATCH delay=${DELAY}s"

generated=0
for ((i = 1; i <= BATCH; i++)); do
  output=""
  if ! output="$("$NPX" tsx "$ROOT/scripts/generate-collection-primary-portrait.mts" --next-missing 2>&1)"; then
    log "error: $(printf '%s' "$output" | tr '\n' ' ' | head -c 500)"
    exit 1
  fi

  if printf '%s' "$output" | grep -q "No mystery placeholder portraits left to generate."; then
    log "done: backlog complete"
    exit 0
  fi

  character="$(printf '%s' "$output" | sed -n 's/^  character: //p' | head -1)"
  remaining="$(printf '%s' "$output" | sed -n 's/^  remaining: //p' | head -1)"
  log "ok: $character (remaining=${remaining:-?})"
  generated=$((generated + 1))

  if [[ "$i" -lt "$BATCH" ]]; then
    sleep "$DELAY"
  fi
done

log "cron end generated=$generated"
