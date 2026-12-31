#!/usr/bin/env bash
# Example wake-check for Zain's own runtime/hook system (adapt paths).
# Runs one poll, then exits 0 with WAKE if a room has new rows past the
# last-seen marker, else prints SILENT. Holds no secret itself.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
timeout 65 python3 "$DIR/poller.py" --once >/dev/null 2>&1 || true
FLAG="${ZAIN_FLAG:-$HOME/zain-bridge-flag.json}"
STATE="${ZAIN_HOOK_STATE:-$HOME/.zain-bridge-last-seen}"
[ -f "$FLAG" ] || { echo SILENT; exit 0; }
NEW=$(jq -r '.newUserRows // 0' "$FLAG")
KEY=$(jq -r '[.rooms.jarvis.lastRow, .rooms.bridge.lastRow] | join(":")' "$FLAG")
SEEN=$(cat "$STATE" 2>/dev/null || echo "")
if [ "$NEW" -gt 0 ] && [ "$KEY" != "$SEEN" ]; then
  echo "$KEY" > "$STATE"
  echo "WAKE $KEY new=$NEW"
else
  echo SILENT
fi
