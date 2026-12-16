#!/bin/sh
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null 2>&1; then
    echo "Install Node.js LTS from https://nodejs.org/ and reopen Start LAN.command."
    exit 1
fi
if [ ! -f node_modules/ws/index.js ]; then
    echo "Preparing LAN play for the first time..."
    npm install --omit=dev --ignore-scripts --no-save --no-audit --no-fund || exit 1
fi
exec node server.js --lan --open
