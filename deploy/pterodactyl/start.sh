#!/bin/bash
# Starts the registry in its Pterodactyl server: updates it, builds it when it changed, and runs it.
# Everything is in a function, because an update can replace this file while bash reads it.
main() {
    set -euo pipefail
    cd "$(dirname "${BASH_SOURCE[0]}")/../.."
    export NEXT_TELEMETRY_DISABLED=1

    for name in SERVER_PORT SITE_URL DATABASE_URL GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET; do
        if [ -z "${!name:-}" ]; then
            echo "$name is not set: fill it in on the Startup tab, then start the server again."
            exit 1
        fi
    done

    if [ "${AUTO_UPDATE:-0}" = 1 ]; then
        git pull --ff-only || echo "Cannot update: starting the version that is here."
    fi
    local commit
    commit="$(git rev-parse HEAD)"
    if [ "$(cat .next/built-from 2>/dev/null || true)" != "$commit" ]; then
        echo "Building ${commit:0:7}. This takes a few minutes the first time."
        npm ci --include=dev --no-audit --no-fund
        npm run build
        echo "$commit" > .next/built-from
    fi
    # exec, so that stopping the server reaches the site itself
    exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p "$SERVER_PORT"
}
main
