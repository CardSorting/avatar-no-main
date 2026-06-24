#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG_DIR="$ROOT/.tmp/animadex"
PID_FILE="$LOG_DIR/generation-daemon.pid"
LOOP="$ROOT/scripts/run-animadex-collection-daemon-loop.sh"

mkdir -p "$LOG_DIR"
command -v npx >/dev/null && printf '%s' "$(command -v npx)" >"$LOG_DIR/npx.path" || true

if [[ -f "$PID_FILE" ]]; then
  old_pid="$(tr -d '\n' <"$PID_FILE")"
  if kill -0 "$old_pid" 2>/dev/null; then
    echo "AnimaDex population daemon already running (pid $old_pid)"
    echo "Log: $LOG_DIR/generation-daemon.log"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

nohup bash "$LOOP" >>"$LOG_DIR/generation-daemon.log" 2>&1 &
echo $! >"$PID_FILE"

echo "AnimaDex collection population daemon started (pid $(cat "$PID_FILE"))"
echo "Strategy: gacha recipe × character × @artist PFP via admin anima API"
echo "Log: $LOG_DIR/generation-daemon.log"
echo "Media: $ROOT/collection/animadex/media/<collection>/"
echo "Stop: npm run populate:animadex:stop"
