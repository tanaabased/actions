<h1 align="center">setup-codex</h1>

<p align="center">
  <img src="icon.svg" alt="Terminal prompt in a green circle" width="180" />
</p>

<p align="center">Set up standalone Codex and optionally bind an Agent System workspace.</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/releases/latest"><img src="https://img.shields.io/github/v/release/tanaabased/actions?label=STABLE&amp;color=blue" alt="Latest stable catalog release" /></a>
  <a href="https://github.com/tanaabased/actions/actions/workflows/pr-setup-codex.yml?query=event%3Apull_request"><img src="https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-setup-codex.yml?event=pull_request&amp;label=TESTS" alt="setup-codex pull request test status" /></a>
</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/blob/main/.github/workflows/pr-setup-codex.yml"><img src="https://img.shields.io/badge/OS-Ubuntu%2024.04-6f42c1" alt="Ubuntu 24.04 runner" /></a>
  <a href="https://github.com/tanaabased/actions/blob/main/.github/workflows/pr-setup-codex.yml"><img src="https://img.shields.io/badge/OS-macOS%2026-6f42c1" alt="macOS 26 runner" /></a>
</p>

## Usage

Until the first release containing this action, replace `@v1` in the examples with the commit SHA you want to test.

After checkout, install the CLI and create an isolated Codex home for the rest of the job.

```yaml
- uses: tanaabased/actions/setup-codex@v1
- run: codex --version
```

To install Agent System and expose its bound CLI on `PATH`, supply its package. By default the checked-out repository is the agent workspace and must contain a valid agent manifest.

```yaml
- uses: tanaabased/actions/setup-codex@v1
  with:
    agent-system: ${{ steps.pack.outputs.tarball-path }}
- run: agent-system binding inspect --json
```

Setup and binding require no model login or GitHub secret. Public package and source downloads need network access. A workflow checking out its repository can use `permissions: { contents: read }`.

## Inputs

| Input                  | Default                             | Description                                                                                                                                                                                               |
| ---------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`              | `auto`                              | Exact CLI version or npm range. Auto reads `@openai/codex` from devDependencies or dependencies, falling back to latest.                                                                                  |
| `package-json`         | `package.json`                      | Manifest for automatic discovery, absolute or relative to the checkout.                                                                                                                                   |
| `package-field`        | —                                   | Dot-delimited manifest field overriding automatic discovery.                                                                                                                                              |
| `agent-system`         | —                                   | Exact published version, local npm tarball, local source directory, or `github:owner/repo#ref`. Source builds use the package's pinned Bun.                                                               |
| `workspace`            | `github.workspace`                  | Directory to bind when installing Agent System, absolute or relative to the checkout. Pass `''` to install without binding. Binding requires an Agent System build that provides the standalone launcher. |
| `state-dir`            | Fresh directory under `RUNNER_TEMP` | Absolute directory for this setup's tools, plugin, marketplace and Codex home.                                                                                                                            |
| `needs-secret-service` | `false`                             | On Linux, start a disposable keyring for credential-storage tests. Requires sudo.                                                                                                                         |
| `debug`                | `auto`                              | Enable verbose setup commands with `true`, silence them with `false`, or follow `RUNNER_DEBUG=1`.                                                                                                         |

## Outputs

| Output                                                   | Description                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `version`, `executable-path`                             | Installed CLI version and absolute path to `codex`.                                  |
| `state-dir`, `codex-home`                                | Setup directory and home exported as both `CODEX_HOME` and `CODEX_TOOLS_CODEX_HOME`. |
| `agent-system-version`, `agent-system-source`            | Installed package version and resolved source.                                       |
| `agent-system-artifact-path`, `agent-system-plugin-path` | Verified tarball and installed plugin cache directory.                               |
| `workspace`                                              | Absolute bound directory, or empty when unbound.                                     |

## Examples

### Bind a fixture workspace

```yaml
- uses: tanaabased/actions/setup-codex@v1
  with:
    agent-system: ./dist/agent-system.tgz
    workspace: test/fixtures/reviewer
- run: agent-system binding inspect --json
```

### Test cold binding

Set `workspace: ''` when the test itself needs to bind a workspace. For native skill or hook checks, the test can start `codex app-server` and communicate with it over stdio.
