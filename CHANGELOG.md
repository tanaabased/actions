## {{ UNRELEASED_VERSION }} - [{{ UNRELEASED_DATE }}]({{ UNRELEASED_LINK }})

## v1.4.0 - [December 31, 2026](https://github.com/tanaabased/actions/releases/tag/v1.4.0)

- Added `setup-homebrew` to prepare Homebrew and optionally install packages from Brewfiles in the order listed. [#91](https://github.com/tanaabased/actions/issues/91)
- Fixed `setup-openclaw` so later steps inherit missing OpenClaw logging and tracing defaults when debugging is enabled. Explicit settings stay intact. [#89](https://github.com/tanaabased/actions/issues/89)

## v1.3.1 - [December 26, 2026](https://github.com/tanaabased/actions/releases/tag/v1.3.1)

- Fixed catalog tags per major: Latest moves `v<major>` and `v<major>-edge`, prereleases move only `v<major>-edge`, and maintenance releases move neither. [#86](https://github.com/tanaabased/actions/issues/86) [#87](https://github.com/tanaabased/actions/pull/87)
- Fixed `publish-clawhub` and `publish-npm` defaults so maintenance releases publish exact versions without moving `latest` or `edge`. [#86](https://github.com/tanaabased/actions/issues/86) [#87](https://github.com/tanaabased/actions/pull/87)
- Prevented GitHub prereleases from moving `latest` through mixed-case `publish-clawhub` tags or whitespace around `publish-npm` channel names. [#86](https://github.com/tanaabased/actions/issues/86) [#87](https://github.com/tanaabased/actions/pull/87)

## v1.3.0 - [December 15, 2026](https://github.com/tanaabased/actions/releases/tag/v1.3.0)

- Added `export-env` to `setup-openclaw`. Set it to `true` for state, config and OAuth paths in later steps, or list variable names one per line. [#84](https://github.com/tanaabased/actions/issues/84)

## v1.2.0 - [December 15, 2026](https://github.com/tanaabased/actions/releases/tag/v1.2.0)

- Added `test-discovery` to return selected files when `ci:discovery-done` is added or a commit is pushed while it remains on the PR. Inspect candidate tests and labels across workflows that subscribe to `pull_request.labeled` through `@tanaab/actions/test-discovery`.
- Added `setup-codex` to install standalone Codex and optionally bind an Agent System workspace in CI.
- Added Git-derived Agent System versions for source builds in `setup-openclaw` and `setup-codex`. [#82](https://github.com/tanaabased/actions/issues/82)
- Fixed `setup-openclaw` and `setup-codex` to discover Bun from Agent System sources without requiring `packageManager`, `bun.lock`, or `plugin:check`. [#82](https://github.com/tanaabased/actions/issues/82)

## v1.1.0 - [November 20, 2026](https://github.com/tanaabased/actions/releases/tag/v1.1.0)

### Behavior changes and deprecations

- Changed `publish-clawhub` to use the CLI’s default tag outside GitHub release events when `tags` is omitted. Set `tags: edge` for manual previews.
- Deprecated `publish-npm`’s `channel-token`. Omit tokens for trusted publishing or use `registry-token` for both publishing and channel updates.
- Deprecated `validate-codex-plugin`’s `python-version` input. The action ignores it, so you can remove it from workflows. [#72](https://github.com/tanaabased/actions/pull/72)

### Features and improvements

- Added support for comments in `.nvmrc` and `.tool-versions` during runtime discovery.
- Aligned `validate-codex-plugin` with the Codex installer, adding support for portable manifests and unfamiliar metadata. [#71](https://github.com/tanaabased/actions/issues/71) [#72](https://github.com/tanaabased/actions/pull/72)
- Excluded Python bytecode caches from the npm catalog package.

### Bug fixes

- Fixed `npm-pack` and `publish-npm` to read tarball metadata from both npm 11 and npm 12.
- Fixed `npm-pack` to write each tarball to its own temporary directory, even when the project enables npm dry runs. Use the `tarball-path` output to find it.
- Fixed `setup-openclaw` Agent System source builds to preserve relative symlinks and accept Bun version pins with build metadata.
- Fixed `setup-openclaw` gateway diagnostics to redact multiline secrets before selecting log excerpts and report the exit status when the gateway exits during startup.
- Fixed `setup-openclaw` to accept workspace-only setup on macOS and return the profile and paths selected by `openclaw-setup` in run mode.

## v1.0.9 - [November 16, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.9)

- Added caller dependency discovery to `publish-clawhub` with `clawhub-version: auto` as the default and npm `latest` as the fallback. Explicit versions remain supported. [#69](https://github.com/tanaabased/actions/issues/69)
- Kept `setup-openclaw`'s `auto` default and added npm `latest` fallback when the caller has no OpenClaw declaration. [#70](https://github.com/tanaabased/actions/pull/70)

## v1.0.8 - [October 28, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.8)

- Updated `publish-clawhub` to CLI `0.24.1` and removed forced staged uploads. [#65](https://github.com/tanaabased/actions/issues/65)

## v1.0.7 - [October 27, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.7)

- fixed `publish-clawhub` uploads by staging every code-plugin archive. [#63](https://github.com/tanaabased/actions/issues/63) [#64](https://github.com/tanaabased/actions/pull/64)

## v1.0.6 - [October 25, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.6)

- Fixed `setup-openclaw` Agent System setup failures from large command output and npm pack JSON changes. [#62](https://github.com/tanaabased/actions/pull/62)
- Fixed `setup-openclaw` diagnostics after incomplete setup to retain the original failure, source, and last completed stage. [#62](https://github.com/tanaabased/actions/pull/62)

## v1.0.5 - [October 6, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.5)

- Fixed `publish-npm` to synchronize `edge` through trusted publishing without npm tokens. [#59](https://github.com/tanaabased/actions/issues/59) [#60](https://github.com/tanaabased/actions/pull/60)
- Updated `publish-npm` to install npm `^11.21.0` by default and reject incompatible versions before publication. [#59](https://github.com/tanaabased/actions/issues/59) [#60](https://github.com/tanaabased/actions/pull/60)
- Updated the catalog release workflow to publish and sync npm tags without `TANAAB_NPM_DEPLOY`. [#59](https://github.com/tanaabased/actions/issues/59) [#60](https://github.com/tanaabased/actions/pull/60)

## v1.0.4 - [October 6, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.4)

- Added `version: dev` support to `prepare-release` without release metadata or changelog substitution. [#57](https://github.com/tanaabased/actions/issues/57) [#58](https://github.com/tanaabased/actions/pull/58)

## v1.0.3 - [September 29, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.3)

- Fixed `publish-clawhub` tag selection to follow GitHub release status and package SemVer. [#47](https://github.com/tanaabased/actions/issues/47) [#48](https://github.com/tanaabased/actions/pull/48)

## v1.0.2 - [September 27, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.2)

- Added preferred `publish-npm` inputs `latest-tag`, `edge-tag`, and `sync-edge-tag`, retaining old aliases. [#44](https://github.com/tanaabased/actions/issues/44) [#46](https://github.com/tanaabased/actions/pull/46)
- Deprecated `publish-codex-plugin`; use `npm-pack` and `publish-npm` for new Codex plugin releases. [#43](https://github.com/tanaabased/actions/issues/43) [#45](https://github.com/tanaabased/actions/pull/45)
- Deprecated the redundant `publish-npm` `release-type` output; it remains available in v1. [#44](https://github.com/tanaabased/actions/issues/44) [#46](https://github.com/tanaabased/actions/pull/46)
- Fixed `publish-npm` tag selection to follow GitHub Latest status for release events. [#44](https://github.com/tanaabased/actions/issues/44) [#46](https://github.com/tanaabased/actions/pull/46)

## v1.0.1 - [September 21, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.1)

- Fixed catalog releases to supply credentials for updating the npm `edge` tag after stable publication.
- Updated `publish-npm` to advance `edge` on stable releases by default; supply a channel token or explicitly disable the update.

## v1.0.0 - [September 21, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.0)

### Action catalog

- Added [`npm-pack`](https://github.com/tanaabased/actions/tree/main/npm-pack) to pack a package and expose its exact tarball and metadata.
- Added [`prepare-release`](https://github.com/tanaabased/actions/tree/main/prepare-release) to prepare release files without pushing Git changes.
- Added [`publish-clawhub`](https://github.com/tanaabased/actions/tree/main/publish-clawhub) to publish a tested code-plugin tarball and wait for ClawHub's result.
- Added [`publish-codex-plugin`](https://github.com/tanaabased/actions/tree/main/publish-codex-plugin) to prepare and optionally upload a Codex plugin release archive.
- Added [`publish-npm`](https://github.com/tanaabased/actions/tree/main/publish-npm) to publish a tested tarball using trusted publishing or tokens, with stable and prerelease channels.
- Added [`publish-repo`](https://github.com/tanaabased/actions/tree/main/publish-repo) to synchronize prepared release changes, branches, and tags.
- Added [`run-leia`](https://github.com/tanaabased/actions/tree/main/run-leia) to run Leia scenarios with isolated cross-platform temporary state.
- Added [`setup-bun`](https://github.com/tanaabased/actions/tree/main/setup-bun) to discover and install the caller's Bun version.
- Added [`setup-node`](https://github.com/tanaabased/actions/tree/main/setup-node) to discover and install the caller's Node.js version.
- Added [`setup-openclaw`](https://github.com/tanaabased/actions/tree/main/setup-openclaw) to install OpenClaw and prepare isolated Agent System tests on Linux and macOS.
- Added [`ssh-test-key`](https://github.com/tanaabased/actions/tree/main/ssh-test-key) to generate local Ed25519 SSH keys for test fixtures.
- Added [`validate-codex-plugin`](https://github.com/tanaabased/actions/tree/main/validate-codex-plugin) to validate Codex plugins against a pinned OpenAI validator.
- Added [`vitepress-build-check`](https://github.com/tanaabased/actions/tree/main/vitepress-build-check) to run optional preparation and a required VitePress build.

### OpenClaw and Agent System

- Added Agent System installation from exact versions, local tarballs or source directories, and explicit GitHub refs. [#37](https://github.com/tanaabased/actions/pull/37)
- Added inferred install, setup, and run modes with optional Secret Service, SSH, model, opCache, and YOLO configuration. [#37](https://github.com/tanaabased/actions/pull/37)
- Added setup, gateway, and diagnostics CLI commands with saved context, readiness checks, bare `--debug` switches, and gateway log paths. [#37](https://github.com/tanaabased/actions/pull/37) [#39](https://github.com/tanaabased/actions/pull/39)

### Shared behavior and release reliability

- Added `debug: auto|true|false` across the catalog; `auto` follows `RUNNER_DEBUG=1`.
- Added credential-free publisher dry runs that validate local artifacts without external publication or mutation. [#35](https://github.com/tanaabased/actions/pull/35)
- Fixed parallel release checkout failures by pinning each publication job to the triggering commit, preserving independent publishers. [#41](https://github.com/tanaabased/actions/pull/41)
- Removed registry visibility polling and redundant Git readbacks; successful publication commands determine success. [#40](https://github.com/tanaabased/actions/pull/40)

### Upgrading from early betas

- Removed `setup-agent-system`; use `setup-openclaw` with `agent-system` or the `openclaw-setup --agent-system` helper. [#37](https://github.com/tanaabased/actions/pull/37)
- Removed `test-mode` from non-mutating actions and renamed it to `dry-run` on publishers; update existing workflows accordingly. [#35](https://github.com/tanaabased/actions/pull/35)

## v1.0.0-beta.5 - [September 17, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.0-beta.5)

- Fixed parallel release checkout failures by pinning each job to the triggering commit. [#41](https://github.com/tanaabased/actions/pull/41)

## v1.0.0-beta.4 - [September 17, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.0-beta.4)

- Removed registry visibility polling and redundant registry lookups from `publish-npm`; publication command results determine success. [#40](https://github.com/tanaabased/actions/pull/40)
- Removed remote branch and tag readback from `publish-repo`; the upstream synchronization result determines success. [#40](https://github.com/tanaabased/actions/pull/40)
- Simplified `setup-openclaw` verification while retaining final configuration validation, plugin loading checks, and service readiness. [#40](https://github.com/tanaabased/actions/pull/40)

## v1.0.0-beta.3 - [September 17, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.0-beta.3)

- Added `openclaw-gateway log-path` to print the absolute raw gateway log path. [#39](https://github.com/tanaabased/actions/pull/39)
- Added bare `--debug` switches to all `setup-openclaw` CLI commands. [#39](https://github.com/tanaabased/actions/pull/39)
- Fixed OpenClaw helpers overwriting an explicit `OPENCLAW_LOG_LEVEL`. [#39](https://github.com/tanaabased/actions/pull/39)
- Updated `setup-openclaw` to emit bare setup switches while preserving its existing action inputs. [#39](https://github.com/tanaabased/actions/pull/39)

## v1.0.0-beta.2 - [September 17, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.0-beta.2)

- Added Agent System installation from exact versions, local tarballs or source directories, and explicit GitHub refs. [#37](https://github.com/tanaabased/actions/pull/37)
- Added inferred install, setup, and run modes to `setup-openclaw`, sharing one helper contract with later Leia commands. [#37](https://github.com/tanaabased/actions/pull/37)
- Added optional Secret Service, SSH, model, opCache, and YOLO setup with verified Agent System runtime and fixture path outputs. [#37](https://github.com/tanaabased/actions/pull/37)
- Fixed gateway and diagnostic helpers to reuse saved context after Leia workspace changes. [#37](https://github.com/tanaabased/actions/pull/37)
- Fixed gateway readiness to require an OpenClaw CLI request and retain onboarding authentication. [#37](https://github.com/tanaabased/actions/pull/37)
- Removed `setup-agent-system`; use `setup-openclaw` with `agent-system` or the `openclaw-setup --agent-system` helper. [#37](https://github.com/tanaabased/actions/pull/37)
- Removed the no-op `test-mode` input from non-mutating actions; these actions now always run normally. [#35](https://github.com/tanaabased/actions/pull/35)
- Renamed publishers' `test-mode` input to `dry-run`; consumers must update it before adopting this release. [#35](https://github.com/tanaabased/actions/pull/35)
- Updated action check names to `Test action / <action-name>` with concise runner and case labels. [#37](https://github.com/tanaabased/actions/pull/37)

## v1.0.0-beta.1 - [September 17, 2026](https://github.com/tanaabased/actions/releases/tag/v1.0.0-beta.1)

- Added [`npm-pack`](https://github.com/tanaabased/actions/tree/main/npm-pack) to pack a package and expose its exact artifact and metadata.
- Added [`prepare-release`](https://github.com/tanaabased/actions/tree/main/prepare-release) to prepare release files without pushing Git changes.
- Added [`publish-clawhub`](https://github.com/tanaabased/actions/tree/main/publish-clawhub) to publish a tested code-plugin tarball to ClawHub.
- Added [`publish-codex-plugin`](https://github.com/tanaabased/actions/tree/main/publish-codex-plugin) to prepare and upload a Codex plugin release archive.
- Added [`publish-npm`](https://github.com/tanaabased/actions/tree/main/publish-npm) to publish a tested tarball and verify its registry artifact and channels.
- Added [`publish-repo`](https://github.com/tanaabased/actions/tree/main/publish-repo) to synchronize prepared release changes and verify Git branches and tags.
- Added [`run-leia`](https://github.com/tanaabased/actions/tree/main/run-leia) to run Leia scenarios with isolated cross-platform temporary state.
- Added [`setup-agent-system`](https://github.com/tanaabased/actions/tree/main/setup-agent-system) to install Agent System from a release or source into isolated OpenClaw.
- Added [`setup-bun`](https://github.com/tanaabased/actions/tree/main/setup-bun) to discover and install the caller's Bun version.
- Added [`setup-node`](https://github.com/tanaabased/actions/tree/main/setup-node) to discover and install the caller's Node version.
- Added [`setup-openclaw`](https://github.com/tanaabased/actions/tree/main/setup-openclaw) to install an exact OpenClaw CLI and expose isolated CI helpers.
- Added [`ssh-test-key`](https://github.com/tanaabased/actions/tree/main/ssh-test-key) to generate local Ed25519 SSH keys for test fixtures.
- Added [`validate-codex-plugin`](https://github.com/tanaabased/actions/tree/main/validate-codex-plugin) to validate Codex plugins against a pinned OpenAI validator.
- Added [`vitepress-build-check`](https://github.com/tanaabased/actions/tree/main/vitepress-build-check) to run optional preparation and a required VitePress build.
