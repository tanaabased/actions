#!/usr/bin/env bash

# The caller supplies error, run_setup_command and track_fixture for its setup lifecycle.
start_secret_service() {
  local state_dir="$1" socket_path dbus_pid keyring_pid attempt ready
  export DBUS_SESSION_BUS_ADDRESS="${DBUS_SESSION_BUS_ADDRESS:-unix:path=$state_dir/secret-service-bus}"
  [[ "$DBUS_SESSION_BUS_ADDRESS" == unix:path=/* && "$DBUS_SESSION_BUS_ADDRESS" != *$'\n'* && "$DBUS_SESSION_BUS_ADDRESS" != *,* ]] || error 'D-Bus address must name one absolute unix:path socket'
  socket_path="${DBUS_SESSION_BUS_ADDRESS#unix:path=}"
  [[ ! -e "$socket_path" && ! -L "$socket_path" ]] || error 'Secret Service socket already exists'
  run_setup_command sudo apt-get update
  run_setup_command sudo apt-get install --no-install-recommends --yes dbus-x11 gnome-keyring libsecret-tools
  secret_home="$state_dir/secret-service-home"
  mkdir -p "$secret_home"
  dbus_pid="$(dbus-daemon --session --fork --address="$DBUS_SESSION_BUS_ADDRESS" --print-pid=1)"
  [[ "$dbus_pid" =~ ^[1-9][0-9]*$ ]] || error 'D-Bus did not report a process ID'
  track_fixture "$dbus_pid"
  HOME="$secret_home" gnome-keyring-daemon --foreground --unlock --components=secrets \
    > "$state_dir/secret-service.log" 2>&1 <<< 'test-keyring-password' &
  keyring_pid=$!
  track_fixture "$keyring_pid"
  ready=false
  for ((attempt=0; attempt<30; attempt++)); do
    if printf fixture | timeout 3 secret-tool store --label=setup-openclaw fixture setup-openclaw >/dev/null 2>&1; then
      [[ "$(timeout 3 secret-tool lookup fixture setup-openclaw)" == fixture ]] || error 'Secret Service readback failed'
      timeout 3 secret-tool clear fixture setup-openclaw
      ready=true
      break
    fi
    kill -0 "$keyring_pid" 2>/dev/null || error 'Secret Service exited before readiness'
    sleep 1
  done
  [[ "$ready" == true ]] || error 'Secret Service did not become ready'
}
