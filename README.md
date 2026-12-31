<h1 align="center">Tanaab Actions</h1>

<p align="center">
  <a href="https://github.com/actions"><img src="https://avatars.githubusercontent.com/u/44036562?v=4" alt="GitHub Actions" width="180" /></a>
</p>

<p align="center">
  Reusable composite actions for setting up runtimes and OpenClaw, validating plugins, preparing releases, packing artifacts, and publishing them to GitHub, npm, and ClawHub.
</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/releases/latest"><img src="https://img.shields.io/github/v/release/tanaabased/actions?label=STABLE&amp;color=blue" alt="Latest stable catalog release" /></a>
  <a href="https://github.com/tanaabased/actions/releases"><img src="https://img.shields.io/github/v/release/tanaabased/actions?include_prereleases&amp;sort=date&amp;label=EDGE&amp;color=blue" alt="Latest catalog release including prereleases" /></a>
  <a href="https://github.com/tanaabased/actions/actions/workflows/pr-run-leia.yml?query=event%3Apull_request"><img src="https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-run-leia.yml?event=pull_request&amp;label=LEIA" alt="run-leia pull request test status" /></a>
</p>

## Catalog

Use `tanaabased/actions/<action>@v1`. Select an action below for examples, inputs,
outputs, and supported runners.

Composed actions use same-repository `$/` references, which GitHub Enterprise
Server does not support.

| Action                                                   | Purpose                                                           | PR tests                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [npm-pack](npm-pack/README.md)                           | Pack a package and expose its exact artifact and metadata.        | [![npm-pack](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-npm-pack.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-npm-pack.yml?query=event%3Apull_request)                                        |
| [prepare-release](prepare-release/README.md)             | Prepare release files without pushing Git changes.                | [![prepare-release](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-prepare-release.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-prepare-release.yml?query=event%3Apull_request)                   |
| [publish-clawhub](publish-clawhub/README.md)             | Publish a code-plugin tarball and wait for the result.            | [![publish-clawhub](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-publish-clawhub.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-publish-clawhub.yml?query=event%3Apull_request)                   |
| [publish-npm](publish-npm/README.md)                     | Publish a tested npm tarball to its release channel.              | [![publish-npm](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-publish-npm.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-publish-npm.yml?query=event%3Apull_request)                               |
| [publish-repo](publish-repo/README.md)                   | Synchronize prepared release changes and Git tags.                | [![publish-repo](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-publish-repo.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-publish-repo.yml?query=event%3Apull_request)                            |
| [run-leia](run-leia/README.md)                           | Run Leia scenarios with isolated cross-platform temporary state.  | [![run-leia](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-run-leia.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-run-leia.yml?query=event%3Apull_request)                                        |
| [setup-node](setup-node/README.md)                       | Discover and install the caller’s Node version.                   | [![setup-node](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-setup-node.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-setup-node.yml?query=event%3Apull_request)                                  |
| [setup-bun](setup-bun/README.md)                         | Discover and install the caller’s Bun version.                    | [![setup-bun](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-setup-bun.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-setup-bun.yml?query=event%3Apull_request)                                     |
| [setup-codex](setup-codex/README.md)                     | Set up standalone Codex and optionally bind an agent workspace.   | [![setup-codex](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-setup-codex.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-setup-codex.yml?query=event%3Apull_request)                               |
| [setup-homebrew](setup-homebrew/README.md)               | Prepare Homebrew and optionally install Brewfiles.                | [![setup-homebrew](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-setup-homebrew.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-setup-homebrew.yml?query=event%3Apull_request)                      |
| [setup-openclaw](setup-openclaw/README.md)               | Install OpenClaw and prepare isolated Agent System test fixtures. | [![setup-openclaw](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-setup-openclaw.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-setup-openclaw.yml?query=event%3Apull_request)                      |
| [ssh-test-key](ssh-test-key/README.md)                   | Generate a local Ed25519 SSH key pair for test fixtures.          | [![ssh-test-key](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-ssh-test-key.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-ssh-test-key.yml?query=event%3Apull_request)                            |
| [test-discovery](test-discovery/README.md)               | Apply group labels, then `ci:discovery-done` to select files.     | [![test-discovery](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-test-discovery.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-test-discovery.yml?query=event%3Apull_request)                      |
| [validate-codex-plugin](validate-codex-plugin/README.md) | Check installer requirements for local Codex plugin manifests.    | [![validate-codex-plugin](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-validate-codex-plugin.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-validate-codex-plugin.yml?query=event%3Apull_request) |
| [vitepress-build-check](vitepress-build-check/README.md) | Run optional VitePress preparation and a required build command.  | [![vitepress-build-check](https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-vitepress-build-check.yml?event=pull_request&label=TESTS)](https://github.com/tanaabased/actions/actions/workflows/pr-vitepress-build-check.yml?query=event%3Apull_request) |

### Deprecated actions

| Action                                                 | Purpose                                                       | Migration                                                                                                         |
| ------------------------------------------------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [publish-codex-plugin](publish-codex-plugin/README.md) | Prepare and optionally upload a Codex plugin release archive. | For new releases, pack with [npm-pack](npm-pack/README.md) and publish with [publish-npm](publish-npm/README.md). |

`publish-codex-plugin@v1` remains functional for existing callers. Removing it
requires a breaking release after known callers migrate or have a supported
archive alternative.

## Issues, Questions and Support

[Report a problem or request an action](https://github.com/tanaabased/actions/issues).

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for changes and
[GitHub Releases](https://github.com/tanaabased/actions/releases) for published versions.

## Contributors

<a href="https://github.com/tanaabased/actions/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=tanaabased/actions" alt="Contributors" />
</a>

Made with [contrib.rocks](https://contrib.rocks).

## License

- Repository-owned actions and helpers: [MIT](LICENSE), Tanaab Maneuvering Systems LLC.
