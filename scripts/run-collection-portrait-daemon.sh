#!/usr/bin/env bash
# Long-running portrait generator — works on macOS where cron/launchd cannot
# access ~/Downloads without Full Disk Access.
#
# Start:  npm run generate:collection-portrait:daemon
# Stop:   npm run generate:collection-portrait:daemon:stop
# Log:    tail -f .tmp/gacha/cron/portrait-generation.log

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

LOG_DIR="$ROOT/.tmp/gacha/cron"
PID_FILE="$LOG_DIR/portrait-daemon.pid"
LOOP="$ROOT/scripts/run-collection-portrait-daemon-loop.sh"
LOG_FILE="$LOG_DIR/portrait-generation.log"

mkdir -p "$LOG_DIR"
chmod +x "$LOOP"

if [[ -f "$PID_FILE" ]]; then
  old_pid="$(cat "$PID_FILE")"
  if kill -0 "$old_pid" 2>/dev/null; then
    echo "Portrait daemon already running (pid $old_pid)"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

export PATH="${PATH:-/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin}"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  # shellcheck disable=SC1090
  source "$HOME/.nvm/nvm.sh"
fi

NPX="$(command -v npx || true)"
if [[ -n "$NPX" ]]; then
  printf '%s\n' "$NPX" >"$LOG_DIR/npx.path"
fi

nohup "$LOOP" >>"$LOG_FILE" 2>&1 &
echo $! >"$PID_FILE"
echo "Portrait daemon started (pid $(cat "$PID_FILE"))"
echo "Log: $LOG_FILE"
