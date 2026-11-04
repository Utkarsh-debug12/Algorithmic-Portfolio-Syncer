#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NODE_BIN="$(which node)"
TARGET_PLIST="${HOME}/Library/LaunchAgents/com.aps.syncer.plist"

mkdir -p "${HOME}/Library/LaunchAgents"

sed -e "s|/usr/local/bin/node|${NODE_BIN}|g" \
    -e "s|/Users/REPLACE_WITH_USERNAME/Algorithmic-Portfolio-Syncer|${REPO_DIR}|g" \
    "${REPO_DIR}/deploy/macos/com.aps.syncer.plist" > "${TARGET_PLIST}"

# Unload previous instance if present
launchctl unload "${TARGET_PLIST}" 2>/dev/null || true

# Load and start
launchctl load "${TARGET_PLIST}"

echo "✅ Algorithmic Portfolio Syncer background service installed and started!"
echo "   Plist: ${TARGET_PLIST}"
echo "   Logs: /tmp/aps-syncer.stdout.log /tmp/aps-syncer.stderr.log"
