<h1 align="center">setup-homebrew</h1>

<p align="center">
  <img src="icon.svg" alt="Foaming mug" width="180" />
</p>

<p align="center">
  Prepare Homebrew and optionally install packages from Brewfiles.
</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/releases/latest"><img src="https://img.shields.io/github/v/release/tanaabased/actions?label=STABLE&amp;color=blue" alt="Latest stable catalog release" /></a>
  <a href="https://github.com/tanaabased/actions/actions/workflows/pr-setup-homebrew.yml?query=event%3Apull_request"><img src="https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-setup-homebrew.yml?event=pull_request&amp;label=TESTS" alt="setup-homebrew pull request test status" /></a>
</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/blob/main/.github/workflows/pr-setup-homebrew.yml"><img src="https://img.shields.io/badge/OS-Ubuntu%2024.04-6f42c1" alt="Ubuntu 24.04 runner" /></a>
  <a href="https://github.com/tanaabased/actions/blob/main/.github/workflows/pr-setup-homebrew.yml"><img src="https://img.shields.io/badge/OS-macOS%2026-6f42c1" alt="macOS 26 runner" /></a>
</p>

## Usage

On `ubuntu-24.04` and `macos-26`, use the runner's existing Homebrew without
checking out your repository or installing packages. No credentials are required.

```yaml
- uses: tanaabased/actions/setup-homebrew@v1
- run: brew --version
```

The action adds Homebrew's `bin` and `sbin` to `PATH`. It runs
`brew update-if-needed` once even if automatic updates were disabled, then sets
`HOMEBREW_NO_AUTO_UPDATE=1` for installs and later steps. It fails if Homebrew is missing.

## Inputs

| Input       | Default | Description                                                                                                                                  |
| ----------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `brewfiles` | Empty   | One literal workspace-relative path per nonblank line. No automatic discovery.                                                               |
| `debug`     | `auto`  | Enable diagnostics and verbose Homebrew output with `true`, disable action diagnostics with `false`, or follow `RUNNER_DEBUG=1` with `auto`. |

## Examples

Check out the repository first. Use `brewfiles: Brewfile` for a single file or
list multiple files in installation order:

```yaml
- uses: actions/checkout@v7
- uses: tanaabased/actions/setup-homebrew@v1
  with:
    brewfiles: |
      Brewfile
      examples/integration/Brewfile
```

The action checks every path before starting any install. It runs
`brew bundle install` with `--no-upgrade` for each file and stops on the first failure.
