#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PID_FILE="$ROOT/.tmp/animadex/generation-daemon.pid"

if [[ ! -f "$PID_FILE" ]]; then
  echo "No AnimaDex population daemon pid file."
  exit 0
fi

pid="$(tr -d '\n' <"$PID_FILE")"
if kill -0 "$pid" 2>/dev/null; then
  kill "$pid" || true
  echo "Stopped AnimaDex population daemon (pid $pid)"
else
  echo "Daemon pid $pid not running"
fi
rm -f "$PID_FILE"
