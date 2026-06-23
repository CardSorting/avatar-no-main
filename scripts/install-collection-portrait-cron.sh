#!/usr/bin/env bash
# Install collection portrait generation on a schedule (launchd on macOS, cron elsewhere).
#
# Usage:
#   ./scripts/install-collection-portrait-cron.sh
#   PORTRAIT_CRON_INTERVAL=120 ./scripts/install-collection-portrait-cron.sh
#   PORTRAIT_CRON_BATCH=2 ./scripts/install-collection-portrait-cron.sh
#
# Remove:
#   ./scripts/install-collection-portrait-cron.sh --uninstall

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RUNNER="$ROOT/scripts/run-collection-portrait-cron.sh"
LOG_DIR="$ROOT/.tmp/gacha/cron"
MARKER="# galx-collection-portrait-cron"
LABEL="com.galx.collection-portrait"
INTERVAL="${PORTRAIT_CRON_INTERVAL:-60}"
BATCH="${PORTRAIT_CRON_BATCH:-1}"
DELAY="${PORTRAIT_CRON_DELAY:-3}"
SCHEDULE="${PORTRAIT_CRON_SCHEDULE:-* * * * *}"

chmod +x "$RUNNER"
mkdir -p "$LOG_DIR"

write_npx_path() {
  export PATH="${PATH:-/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin}"
  if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
    # shellcheck disable=SC1090
    source "$HOME/.nvm/nvm.sh"
  fi
  local npx_path
  npx_path="$(command -v npx || true)"
  if [[ -z "$npx_path" ]]; then
    echo "error: npx not found in PATH. Install Node.js first." >&2
    exit 1
  fi
  printf '%s\n' "$npx_path" >"$LOG_DIR/npx.path"
  echo "Pinned npx: $npx_path"
}

uninstall_launchd() {
  local plist="$HOME/Library/LaunchAgents/${LABEL}.plist"
  if [[ -f "$plist" ]]; then
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || launchctl unload "$plist" 2>/dev/null || true
    rm -f "$plist"
    echo "Removed launchd job: $LABEL"
  fi
}

uninstall_cron() {
  if crontab -l 2>/dev/null | grep -qF "$MARKER"; then
    crontab -l 2>/dev/null | grep -vF "$MARKER" | grep -vF "$RUNNER" | crontab -
    echo "Removed cron job."
  fi
}

install_launchd() {
  local plist="$HOME/Library/LaunchAgents/${LABEL}.plist"
  local template="$ROOT/scripts/com.galx.collection-portrait.plist.template"
  mkdir -p "$HOME/Library/LaunchAgents"
  sed \
    -e "s|__ROOT__|$ROOT|g" \
    -e "s|__RUNNER__|$RUNNER|g" \
    -e "s|__LOG_DIR__|$LOG_DIR|g" \
    -e "s|__INTERVAL__|$INTERVAL|g" \
    -e "s|__BATCH__|$BATCH|g" \
    -e "s|__DELAY__|$DELAY|g" \
    "$template" >"$plist"

  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || launchctl unload "$plist" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$plist"
  launchctl enable "gui/$(id -u)/$LABEL"
  launchctl kickstart -k "gui/$(id -u)/$LABEL"
  echo "Installed launchd job: $LABEL (every ${INTERVAL}s)"
}

install_cron() {
  local entry="$SCHEDULE PORTRAIT_CRON_BATCH=$BATCH PORTRAIT_CRON_DELAY=$DELAY $RUNNER $MARKER"
  local tmp
  tmp="$(mktemp)"
  if crontab -l 2>/dev/null | grep -vF "$MARKER" | grep -vF "$RUNNER" >"$tmp"; then
    :
  else
    : >"$tmp"
  fi
  printf '%s\n' "$entry" >>"$tmp"
  crontab "$tmp"
  rm -f "$tmp"
  echo "Installed cron: $entry"
}

if [[ "${1:-}" == "--uninstall" ]]; then
  uninstall_launchd
  uninstall_cron
  exit 0
fi

write_npx_path
uninstall_cron
uninstall_launchd

echo ""
echo "Note: macOS blocks launchd/cron from ~/Downloads (Operation not permitted)."
echo "Use the background daemon instead:"
echo "  npm run generate:collection-portrait:daemon"
echo ""
echo "To use launchd, move the repo outside Downloads or grant Full Disk Access"
echo "to /bin/bash in System Settings → Privacy & Security → Full Disk Access."
echo ""

if [[ "${INSTALL_LAUNCHD:-0}" == "1" && "$(uname -s)" == "Darwin" ]]; then
  install_launchd
else
  echo "Skipped launchd/cron install (use daemon)."
fi

echo ""
echo "Log: $LOG_DIR/portrait-generation.log"
echo "Progress: $ROOT/.tmp/gacha/portrait-generation-progress.json"
echo "Uninstall: $ROOT/scripts/install-collection-portrait-cron.sh --uninstall"
