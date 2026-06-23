#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PID_FILE="$ROOT/.tmp/gacha/cron/portrait-daemon.pid"

if [[ ! -f "$PID_FILE" ]]; then
  echo "Portrait daemon is not running."
  exit 0
fi

pid="$(cat "$PID_FILE")"
if kill -0 "$pid" 2>/dev/null; then
  kill "$pid"
  echo "Stopped portrait daemon (pid $pid)"
else
  echo "Portrait daemon pid $pid was not running."
fi
rm -f "$PID_FILE"
