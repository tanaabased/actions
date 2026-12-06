#!/usr/bin/env bash
set -euo pipefail
umask 077
source "$GITHUB_ACTION_PATH/../.lib/secret-service.sh"
error() { echo "$1" >&2; exit 1; }
run_setup_command() { "$@"; }
fixture_pids=()
track_fixture() { fixture_pids+=("$1"); }
trap 'for pid in "${fixture_pids[@]}"; do kill "$pid" 2>/dev/null || true; done' EXIT
export DBUS_SESSION_BUS_ADDRESS="unix:path=$SETUP_CODEX_STATE_DIR/secret-service-bus"
start_secret_service "$SETUP_CODEX_STATE_DIR"
echo "DBUS_SESSION_BUS_ADDRESS=$DBUS_SESSION_BUS_ADDRESS" >> "$GITHUB_ENV"
trap - EXIT
