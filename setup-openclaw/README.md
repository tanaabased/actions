<h1 align="center">setup-openclaw</h1>

<p align="center">
  <img src="icon.svg" alt="OpenClaw lobster silhouette" width="180" />
</p>

<p align="center">
  OpenClaw setup and test helpers.
</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/releases/latest"><img src="https://img.shields.io/github/v/release/tanaabased/actions?label=STABLE&amp;color=blue" alt="Latest stable catalog release" /></a>
  <a href="https://github.com/tanaabased/actions/actions/workflows/pr-setup-openclaw.yml?query=event%3Apull_request"><img src="https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-setup-openclaw.yml?event=pull_request&amp;label=TESTS" alt="setup-openclaw pull request test status" /></a>
</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/blob/main/.github/workflows/pr-setup-openclaw.yml"><img src="https://img.shields.io/badge/OS-Ubuntu%2024.04-6f42c1" alt="Ubuntu 24.04 runner" /></a>
  <a href="https://github.com/tanaabased/actions/blob/main/.github/workflows/pr-setup-openclaw.yml"><img src="https://img.shields.io/badge/OS-macOS%2026-6f42c1" alt="macOS 26 runner" /></a>
</p>

Installs OpenClaw with compatible Node.js and provides helpers for OpenClaw
and Agent System tests.

## Usage

### Install mode

Adds OpenClaw and its [CLI helpers](#cli-commands) to `PATH` without onboarding.
Selected when no setup inputs or `run` commands are supplied.

```yaml
- uses: tanaabased/actions/setup-openclaw@v1
```

### Setup mode

Installs and onboards OpenClaw. Supplying any setup input (`profile` through
`yolo` in [Inputs](#inputs)), even `false`, selects this mode.

```yaml
- uses: tanaabased/actions/setup-openclaw@v1
  id: openclaw
  with:
    agent-system: 0.8.0
    needs-secret-service: true
    needs-ssh-key: true
    yolo: true
```

### Run mode

Installs the CLI, then executes `run` as Bash with `-eo pipefail`. Do not combine
`run` with setup inputs; pass setup options to the helper inside the block.
Version-selection inputs and `debug` work in all three modes.

```yaml
- uses: tanaabased/actions/setup-openclaw@v1
  with:
    run: |
      openclaw-setup --workspace "$RUNNER_TEMP/main"
      trap 'openclaw-gateway stop' EXIT
      openclaw-gateway start
      openclaw gateway call agents.list --json --timeout 3000
```

Use disposable GitHub Actions runners. Without `profile`, setup writes to
normal OpenClaw paths (`~/.openclaw` on fresh runners). Set `profile` to select
isolated state instead; in run mode, pass `--profile` to `openclaw-setup`.
Helper logs and process records stay under `state-dir` in both cases.
No publication credentials or write permissions are needed. Installation needs network access; source downloads need
repository read access. Linux Secret Service setup uses `sudo apt-get`.
Caller commands and source build scripts run with the job's permissions and credentials.

## Inputs

| Input                  | Default                              | Description                                                                                                                   |
| ---------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `debug`                | `auto`                               | `auto`, `true`, or `false`; `auto` enables diagnostics when `RUNNER_DEBUG=1`. Also applies to later helpers.                  |
| `version`              | `auto`                               | OpenClaw version or npm semver range; resolves to one exact published version. Use `auto` for [manifest discovery](#version). |
| `package-json`         | `package.json`                       | Workspace-relative or absolute manifest used by `version: auto`.                                                              |
| `package-field`        | —                                    | Dot-delimited manifest field overriding automatic discovery.                                                                  |
| `export-env`           | `false`                              | Set to `true` for all three paths below or list variable names one per line. Works in install-only mode.                      |
| `run`                  | —                                    | Bash commands to execute after installation; selects run mode.                                                                |
| `profile`              | —                                    | Optional non-default profile for isolation.                                                                                   |
| `workspace`            | OpenClaw workspace                   | Absolute, non-root agent workspace. With explicit `profile`, defaults below `state-dir`.                                      |
| `state-dir`            | unique directory below `RUNNER_TEMP` | Absolute, non-root helper state directory.                                                                                    |
| `model`                | —                                    | `openai/model`; requires `OPENAI_API_KEY`.                                                                                    |
| `agent-system`         | —                                    | Exact version, local tarball/source, or repository ref. See [Agent System](#agent-system).                                    |
| `needs-secret-service` | — (disabled)                         | `true` or `false`; prepare Linux Secret Service. Skipped on macOS.                                                            |
| `needs-ssh-key`        | — (disabled)                         | `true` or `false`; create the SSH fixture.                                                                                    |
| `op-cache`             | process-lifetime, 128 entries        | Cache policy as a JSON object; requires `agent-system`.                                                                       |
| `yolo`                 | — (disabled)                         | `true` or `false`; allow unattended execution for this setup.                                                                 |

### `version`

With `version: auto`, read `devDependencies.openclaw`, then `dependencies.openclaw`
from `package-json`. Both declarations must match when present; peer dependencies
are ignored. `package-field` selects a different field instead.

When the manifest or dependency declaration is absent, `auto` uses npm `latest`.
An explicit `version` bypasses discovery. Pin a version in the caller's manifest
or action input for repeatable selection; ranges and `latest` can change between runs.
Malformed manifests, conflicting or invalid declarations, missing explicit
`package-field` values, URLs, dist-tags other than `latest`, and packages without
`engines.node` fail rather than falling back. The action installs Node.js to
satisfy the resolved OpenClaw package's requirement.

### `agent-system`

| Selector                                                  | Source                                                                                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `0.8.0`                                                   | Exact published `@tanaab/openclaw-agent-system` version; ranges and dist-tags are rejected. |
| `/absolute/plugin.tgz`, `./plugin.tgz`, `file:plugin.tgz` | Existing npm tarball, installed without rebuilding.                                         |
| `.`, `./checkout`, `/absolute/checkout`, `file:checkout`  | Existing source directory, staged without changing the checkout.                            |
| `github:tanaabased/openclaw-agent-system#<ref>`           | Repository source; the ref resolves to a recorded commit.                                   |

Source builds require `@tanaab/openclaw-agent-system` or `@tanaab/agent-system`
with `scripts.build` in `package.json`. Setup reads Bun settings from your selected
Agent System checkout. `.bun-version` works without `packageManager`.
Setup installs dependencies with lifecycle scripts disabled, freezes existing Bun
lockfiles, then runs `bun run build`. Setup skips `plugin:check`.

Git checkouts use matching release tags or commit descriptions such as
`0.10.0-3-gabcd`. Without reachable release tags, setup uses
`0.0.0-unreleased.g<short-sha>`. For local checkouts, use `fetch-depth: 0`
to include tag history. Sources without Git metadata need exact versions
in `package.json`. Setup stamps only temporary build copies.

When invoking `openclaw-setup` directly for source installs, put Bun on `PATH` first.

Installation authorizes the plugin’s capabilities and conversation hooks.

## Outputs

Context outputs are available in every mode. If `openclaw-setup` selects a new
workspace or profile inside `run`, use those final values in later steps.
Agent System and fixture outputs are populated when their setup is requested.

| Output                       | Description                                                             |
| ---------------------------- | ----------------------------------------------------------------------- |
| `mode`                       | Selected mode: `install`, `setup`, or `run`.                            |
| `version`                    | Exact installed OpenClaw version.                                       |
| `executable-path`            | Absolute OpenClaw executable path; its directory is added to `PATH`.    |
| `helper-path`                | CLI command directory, added to `PATH`.                                 |
| `profile`                    | Isolated profile name; empty when using normal paths.                   |
| `workspace`                  | Absolute agent workspace.                                               |
| `state-dir`                  | Absolute helper state directory.                                        |
| `config-path`                | Absolute OpenClaw configuration path; the file is created during setup. |
| `agent-system-version`       | Exact installed Agent System version.                                   |
| `agent-system-source`        | Resolved package, local path, or repository commit.                     |
| `agent-system-artifact-path` | Verified Agent System npm tarball.                                      |
| `agent-system-plugin-path`   | Loaded Agent System plugin directory.                                   |
| `private-key-path`           | SSH private-key path; never key contents.                               |
| `public-key-path`            | SSH public-key path.                                                    |
| `dbus-address`               | Linux Secret Service D-Bus address.                                     |
| `secret-service-home`        | Isolated Linux Secret Service home.                                     |

### Environment for later steps

The action establishes context and fixture addresses before caller commands run.
With `export-env`, the installed OpenClaw SDK fills missing or empty paths and preserves nonempty overrides. If the SDK lacks a requested resolver, select a compatible OpenClaw version or supply that path.

Successful helpers export their results through `GITHUB_ENV` for later steps.

| Variable                     | Value                                             |
| ---------------------------- | ------------------------------------------------- |
| `AGENT_SYSTEM_ARTIFACT_PATH` | Agent System npm tarball.                         |
| `AGENT_SYSTEM_PLUGIN_PATH`   | Loaded plugin directory.                          |
| `AGENT_SYSTEM_SOURCE`        | Resolved Agent System provenance.                 |
| `AGENT_SYSTEM_VERSION`       | Installed Agent System version.                   |
| `DBUS_SESSION_BUS_ADDRESS`   | Selected Linux D-Bus address.                     |
| `OPENCLAW_CONFIG_PATH`       | Config path with a profile or when requested.     |
| `OPENCLAW_OAUTH_DIR`         | OAuth directory when requested.                   |
| `OPENCLAW_PROFILE`           | Explicit profile only.                            |
| `OPENCLAW_STATE_DIR`         | State directory with a profile or when requested. |
| `OPENCLAW_WORKSPACE`         | Agent workspace.                                  |
| `SECRET_SERVICE_HOME`        | Isolated Linux Secret Service home.               |
| `SETUP_OPENCLAW_STATE_DIR`   | Helper state directory.                           |
| `SSH_PRIVATE_KEY_PATH`       | SSH private-key path.                             |
| `SSH_PUBLIC_KEY_PATH`        | SSH public-key path.                              |

A helper cannot update its parent shell's environment. After overriding a profile
or state directory, pass that context to subsequent commands in the same shell.
Gateway and diagnostic helpers read the saved profile/workspace, including after
a workspace change in Leia; explicit flags take precedence.

When `debug` resolves to `true`, later steps in this job get these defaults
regardless of `export-env`. Only unset variables get defaults. Set overrides
at job level to keep them across steps. With debugging off, all six stay untouched.

```sh
OPENCLAW_DEBUG_CODE_MODE=1
OPENCLAW_DEBUG_MODEL_PAYLOAD=tools
OPENCLAW_DEBUG_MODEL_TRANSPORT=1
OPENCLAW_DEBUG_SSE=events
OPENCLAW_LOG_LEVEL=debug
OPENCLAW_PLUGIN_LIFECYCLE_TRACE=1
```

Explicit non-empty `OPENCLAW_LOG_LEVEL` takes precedence over each helper's
debug setting; otherwise helpers select `debug` or `warn` from that setting.

## CLI commands

The action adds these commands to `PATH` for the rest of the job. They require
GitHub Actions and share the action's context.

### `openclaw-setup`

Onboard OpenClaw and prepare optional Agent System, model, and fixtures.
Gateway startup is separate.

```sh
openclaw-setup [options]
```

| Option                      | Default                          | Description                                                   |
| --------------------------- | -------------------------------- | ------------------------------------------------------------- |
| `--profile <name>`          | `OPENCLAW_PROFILE`               | Isolated, non-default profile.                                |
| `--workspace <path>`        | `OPENCLAW_WORKSPACE`             | Absolute, non-root agent workspace.                           |
| `--state-dir <path>`        | `SETUP_OPENCLAW_STATE_DIR`       | Absolute directory containing helper state and saved context. |
| `--agent-system <selector>` | —                                | Install from any [Agent System selector](#agent-system).      |
| `--model <openai/model>`    | —                                | Authenticate with `OPENAI_API_KEY` and select a model.        |
| `--needs-secret-service`    | `false`                          | Prepare Linux Secret Service; skip on macOS.                  |
| `--needs-ssh-key`           | `false`                          | Create `~/.ssh/big-test-bucket-ssh` and its public key.       |
| `--op-cache <json>`         | process-lifetime, 128 entries    | Agent System cache policy; requires `--agent-system`.         |
| `--yolo`                    | `false`                          | Enable unattended execution in this profile.                  |
| `--debug`                   | `SETUP_OPENCLAW_DEBUG` or `auto` | Enable verbose helper and OpenClaw logging.                   |
| `-h`, `--help`              | —                                | Display command help.                                         |

Setup booleans are bare switches. Unknown or repeated options fail. Without action
context, supply `--workspace` and `--state-dir`; `--profile` remains optional.

Setup skips channels, daemon installation, hooks, and skills. Provider authentication
runs only when a model is requested; Agent System adds its own hooks. GPT-5.4
models use direct Codex tool loading.

### `openclaw-gateway`

Manage Gateway startup and shutdown for saved setup context.

```sh
openclaw-gateway <command> [options]
```

| Command       | Description                                                            |
| ------------- | ---------------------------------------------------------------------- |
| `start`       | Start the gateway and wait for a successful CLI `agents.list` request. |
| `wait`        | Wait for an already-started gateway to pass the same readiness check.  |
| `restart`     | Stop, then start the gateway.                                          |
| `stop`        | Stop the owned gateway; leave fixtures available for later scenarios.  |
| `diagnostics` | Print bounded, redacted gateway evidence.                              |
| `log-path`    | Print only the absolute raw gateway log path.                          |

| Option                | Default                                     | Description                                                                          |
| --------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------ |
| `--profile <name>`    | Saved profile, otherwise `OPENCLAW_PROFILE` | Select and verify the isolated profile.                                              |
| `--workspace <path>`  | Saved workspace, then `OPENCLAW_WORKSPACE`  | Select and verify the absolute agent workspace.                                      |
| `--state-dir <path>`  | `SETUP_OPENCLAW_STATE_DIR`                  | Absolute directory containing helper state and saved context.                        |
| `--timeout <seconds>` | `90`; `30` for `stop`                       | Positive integer bounding readiness or shutdown; `restart` applies it to each phase. |
| `--debug`             | `SETUP_OPENCLAW_DEBUG` or `auto`            | Enable verbose helper and OpenClaw logging.                                          |
| `-h`, `--help`        | —                                           | Display command help.                                                                |

Gateway listens on loopback with its configured authentication. Use
`openclaw-gateway diagnostics` for redacted output or `openclaw-gateway log-path`
when you need the raw log file.

### `openclaw-diagnostics`

Report the OpenClaw version, configuration validity, and bounded, redacted gateway
evidence, including the last completed stage and selected source after incomplete
setup. Use `--exit-code` to retain the failure that prompted diagnostics.

```sh
openclaw-diagnostics [options]
```

| Option               | Default                                     | Description                                                    |
| -------------------- | ------------------------------------------- | -------------------------------------------------------------- |
| `--profile <name>`   | Saved profile, otherwise `OPENCLAW_PROFILE` | Select and verify the isolated profile.                        |
| `--workspace <path>` | Saved workspace, then `OPENCLAW_WORKSPACE`  | Select and verify the absolute agent workspace.                |
| `--state-dir <path>` | `SETUP_OPENCLAW_STATE_DIR`                  | Absolute directory containing helper state and saved context.  |
| `--exit-code <code>` | `0`                                         | Exit with this integer from `0` through `255` after reporting. |
| `--debug`            | `SETUP_OPENCLAW_DEBUG` or `auto`            | Enable verbose diagnostic detail.                              |
| `-h`, `--help`       | —                                           | Display command help.                                          |

## Notes

- SSH fixtures use mode `600` for the private key and `644` for the public key.
  Existing files or symlinks are rejected.
- Linux Secret Service uses an isolated home and disposable D-Bus socket. An
  existing `DBUS_SESSION_BUS_ADDRESS` must select an unused absolute `unix:path=` socket.
- Fixtures last for the runner job. Failed setup stops services it started and
  removes its new SSH key. Source staging is removed; successful tarballs and
  diagnostic state remain for inspection.
- `setup-agent-system` is retired. Use the `agent-system` input or
  `openclaw-setup --agent-system`; the old `version` maps to `agent-system`, and
  `source-directory` maps to an explicit local directory selector.
