# shellcheck shell=bash

error_message() {
  printf 'error: %s\n' "$1" >&2
}

error() {
  local message="$1"
  local exit_code="${2:-1}"

  error_message "$message"
  exit "$exit_code"
}

require_positive_integer() {
  local label="$1"
  local value="$2"

  if [[ ! "$value" =~ ^[1-9][0-9]*$ ]]; then
    error "$label must be a positive integer: $value" 2
  fi
}

configure_debug() {
  local setting="${1:-auto}"

  case "$setting" in
    auto)
      if [[ "${RUNNER_DEBUG:-}" == '1' ]]; then
        debug_enabled=true
      else
        debug_enabled=false
      fi
      ;;
    true | false)
      debug_enabled="$setting"
      ;;
    *)
      error 'debug must be auto, true, or false' 2
      ;;
  esac

  if [[ -z "${OPENCLAW_LOG_LEVEL:-}" ]]; then
    if [[ "$debug_enabled" == 'true' ]]; then
      export OPENCLAW_LOG_LEVEL=debug
    else
      export OPENCLAW_LOG_LEVEL=warn
    fi
  fi
}

debug() {
  if [[ "${debug_enabled:-false}" == 'true' ]]; then
    printf 'debug: %s\n' "$*" >&2
  fi
}

require_github_actions() {
  [[ "${GITHUB_ACTIONS:-}" == 'true' ]] || error 'this command may run only in GitHub Actions'
}

configure_context() {
  local requested_profile="$1"
  local requested_workspace="$2"
  local requested_state_dir="$3"
  local create_paths="${4:-false}"

  [[ -z "$requested_profile" || "$requested_profile" =~ ^[A-Za-z0-9][A-Za-z0-9_-]*$ ]] || error "profile contains unsupported characters: $requested_profile" 2
  [[ "$requested_profile" != 'default' ]] || error 'profile must name an isolated non-default profile' 2
  [[ "$requested_workspace" == /* && "$requested_workspace" != '/' ]] || error "workspace must be an absolute non-root path: $requested_workspace" 2
  [[ "$requested_state_dir" == /* && "$requested_state_dir" != '/' ]] || error "state directory must be an absolute non-root path: $requested_state_dir" 2
  [[ "$requested_workspace" != *$'\n'* && "$requested_state_dir" != *$'\n'* ]] || error 'workspace and state directory must not contain newlines' 2

  if [[ "$create_paths" == 'true' ]]; then
    mkdir -p "$requested_workspace" "$requested_state_dir"
  fi
  if [[ "$create_paths" != inspect ]]; then
    [[ -d "$requested_workspace" ]] || error "workspace directory does not exist: $requested_workspace"
    [[ -d "$requested_state_dir" ]] || error "state directory does not exist: $requested_state_dir"
  fi

  profile="$requested_profile"
  if [[ "$create_paths" == inspect ]]; then
    workspace="$(diagnostic_path "$requested_workspace")"
    state_dir="$(diagnostic_path "$requested_state_dir")"
  else
    workspace="$(cd "$requested_workspace" && pwd -P)"
    state_dir="$(cd "$requested_state_dir" && pwd -P)"
  fi
  [[ "$workspace" != '/' && "$state_dir" != '/' ]] || error 'workspace and state directory must not resolve to root' 2
  if [[ -n "$profile" ]]; then
    openclaw_state_dir="$state_dir/openclaw"
  else
    openclaw_state_dir="${OPENCLAW_HOME:-$HOME}/.openclaw"
  fi
  openclaw_config_path="$openclaw_state_dir/openclaw.json"
  if [[ "${SETUP_OPENCLAW_EXPORT_ENV:-}" == true && "$profile" == "${OPENCLAW_PROFILE:-}" ]]; then
    openclaw_state_dir="${OPENCLAW_STATE_DIR:-$openclaw_state_dir}"
    openclaw_config_path="${OPENCLAW_CONFIG_PATH:-$openclaw_state_dir/openclaw.json}"
  fi
  gateway_state_dir="$state_dir/gateway"
  gateway_log_path="$gateway_state_dir/gateway.log"
  context_path="$state_dir/context"
  if [[ "$create_paths" != inspect ]]; then
    mkdir -p "$gateway_state_dir"
    if [[ -n "$profile" ]]; then mkdir -p "$openclaw_state_dir"; fi
  fi
}

diagnostic_path() {
  node -e '
    const fs = require("node:fs"), path = require("node:path");
    const missing = [];
    let current = path.resolve(process.argv[1]);
    while (!fs.existsSync(current)) { missing.unshift(path.basename(current)); current = path.dirname(current); }
    console.log(path.join(fs.realpathSync(current), ...missing));
  ' "$1"
}

write_context() {
  printf 'profile=%s\nworkspace=%s\n' "$profile" "$workspace" > "$context_path"
  {
    if [[ -n "$profile" ]]; then
      printf 'OPENCLAW_PROFILE=%s\n' "$profile"
      printf 'OPENCLAW_CONFIG_PATH=%s\n' "$openclaw_config_path"
      printf 'OPENCLAW_STATE_DIR=%s\n' "$openclaw_state_dir"
    fi
    printf 'OPENCLAW_WORKSPACE=%s\n' "$workspace"
    printf 'SETUP_OPENCLAW_STATE_DIR=%s\n' "$state_dir"
  } >> "$GITHUB_ENV"
  if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
    printf 'profile=%s\nworkspace=%s\nstate-dir=%s\nconfig-path=%s\n' \
      "$profile" "$workspace" "$state_dir" "$openclaw_config_path" >> "$GITHUB_OUTPUT"
  fi
}

run_setup_command() {
  local log_file status
  log_file="$(mktemp "$state_dir/setup-log.XXXXXX")"
  if "$@" > "$log_file" 2>&1; then
    status=0
  else
    status=$?
  fi
  if ((status != 0)) || [[ "$debug_enabled" == true ]]; then
    redact_stream < "$log_file" | tail -n 30 | tail -c 8192 >&2 || error_message 'setup diagnostic output unavailable'
  fi
  rm -f "$log_file"
  return "$status"
}

run_setup_stage() {
  local stage="$1"
  shift
  node "$command_dir/lib/setup-progress.mjs" start "$stage"
  run_setup_command "$@"
  node "$command_dir/lib/setup-progress.mjs" complete "$stage"
}

verify_context() {
  local saved_profile
  local saved_workspace

  [[ -f "$context_path" ]] || error "setup context is missing: $context_path"
  saved_profile="$(sed -n 's/^profile=//p' "$context_path")"
  saved_workspace="$(sed -n 's/^workspace=//p' "$context_path")"
  [[ "$saved_profile" == "$profile" ]] || error "profile does not match setup context: $profile"
  [[ "$saved_workspace" == "$workspace" ]] || error "workspace does not match setup context: $workspace"
}

resolve_saved_context() {
  # A subprocess cannot update its parent shell after setup overrides the workspace.
  if [[ -f "$state_dir/context" ]]; then
    profile="${profile:-$(sed -n 's/^profile=//p' "$state_dir/context")}"
    workspace="${workspace:-$(sed -n 's/^workspace=//p' "$state_dir/context")}"
  else
    profile="${profile:-${OPENCLAW_PROFILE:-}}"
    workspace="${workspace:-${OPENCLAW_WORKSPACE:-}}"
  fi
}

configure_openclaw_environment() {
  if [[ -n "$profile" ]]; then
    export OPENCLAW_PROFILE="$profile" OPENCLAW_CONFIG_PATH="$openclaw_config_path" OPENCLAW_STATE_DIR="$openclaw_state_dir"
  else
    unset OPENCLAW_PROFILE
    if [[ "${SETUP_OPENCLAW_EXPORT_ENV:-}" != true ]]; then unset OPENCLAW_CONFIG_PATH OPENCLAW_STATE_DIR; fi
  fi
}

exec_openclaw() {
  configure_openclaw_environment
  if [[ -n "$profile" ]]; then set -- --profile "$profile" "$@"; fi
  exec openclaw "$@"
}

run_openclaw() (
  exec_openclaw "$@"
)

redact_stream() {
  # Supplied by each executable entrypoint.
  # shellcheck disable=SC2154
  node "$command_dir/redact-stream.mjs"
}

read_gateway_pid() {
  pid_path="$gateway_state_dir/gateway.pid"
  [[ -f "$pid_path" ]] || return 1
  gateway_pid="$(sed -n '1p' "$pid_path")"
  [[ "$gateway_pid" =~ ^[1-9][0-9]{0,9}$ ]] || return 1
  ((gateway_pid > 1 && gateway_pid <= 2147483647)) || return 1
  gateway_started="$(sed -n '2p' "$pid_path")"
  [[ -n "$gateway_started" ]] || return 1
}

gateway_process_start() {
  LC_ALL=C ps -p "$1" -o lstart= 2>/dev/null
}

gateway_is_running() {
  read_gateway_pid || return 1
  # A reused PID must not grant authority over the replacement process.
  [[ "$(gateway_process_start "$gateway_pid")" == "$gateway_started" ]] || return 1
  kill -0 "$gateway_pid" 2>/dev/null || return 1
}

print_gateway_diagnostics() {
  local log_path="$gateway_log_path"
  local call_log_path="$gateway_state_dir/gateway-call.log"

  printf 'OpenClaw gateway diagnostics\n' >&2
  if gateway_is_running; then
    printf 'gateway process: running (pid %s)\n' "$gateway_pid" >&2
  elif [[ -f "$gateway_state_dir/gateway.pid" ]]; then
    printf 'gateway process: stale or invalid PID file\n' >&2
  else
    printf 'gateway process: stopped\n' >&2
  fi

  if [[ -f "$call_log_path" ]]; then
    printf 'latest readiness failure:\n' >&2
    redact_stream < "$call_log_path" | tail -n 20 | tail -c 8192 >&2 || error_message 'readiness diagnostic output unavailable'
  fi
  if [[ -f "$log_path" ]]; then
    printf 'recent gateway warnings and errors:\n' >&2
    # Multiline redaction needs the full stream before warnings or tails are selected.
    local warnings
    warnings="$(redact_stream < "$log_path" \
      | grep -E '(^|[^[:alpha:]])(warn|WARN|error|ERROR|fatal|FATAL)([^[:alpha:]]|$)' \
      | tail -n 40 | tail -c 8192)" || true
    if [[ -n "$warnings" ]]; then
      printf '%s\n' "$warnings" >&2
    elif [[ "${debug_enabled:-false}" == 'true' ]]; then
      printf 'recent gateway output (redacted):\n' >&2
      redact_stream < "$log_path" | tail -n 20 | tail -c 8192 >&2 || error_message 'gateway diagnostic output unavailable'
    fi
    if [[ "${debug_enabled:-false}" == 'true' ]]; then
      printf 'gateway log: %s bytes at %s\n' "$(wc -c < "$log_path" | tr -d ' ')" "$log_path" >&2
    fi
  fi
}
