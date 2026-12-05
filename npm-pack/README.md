<h1 align="center">npm-pack</h1>

<p align="center">
  <img src="icon.svg" alt="npm wordmark with a package symbol" width="180" />
</p>

<p align="center">
  Pack a package for testing and release.
</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/releases/latest"><img src="https://img.shields.io/github/v/release/tanaabased/actions?label=STABLE&amp;color=blue" alt="Latest stable catalog release" /></a>
  <a href="https://github.com/tanaabased/actions/actions/workflows/pr-npm-pack.yml?query=event%3Apull_request"><img src="https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-npm-pack.yml?event=pull_request&amp;label=TESTS" alt="npm-pack pull request test status" /></a>
</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/blob/main/.github/workflows/pr-npm-pack.yml"><img src="https://img.shields.io/badge/OS-Ubuntu%2024.04-6f42c1" alt="Ubuntu 24.04 runner" /></a>
</p>

Prepare release files before packing. The action disables npm lifecycle scripts.

## Usage

```yaml
- name: Pack package
  id: pack
  uses: tanaabased/actions/npm-pack@v1
  with:
    package-directory: packages/cli

- name: Test packed artifact
  run: npm install --ignore-scripts "${{ steps.pack.outputs.tarball-path }}"
```

## Inputs

| Input               | Required | Default | Description                                                                   |
| ------------------- | -------- | ------- | ----------------------------------------------------------------------------- |
| `debug`             | No       | `auto`  | `auto`, `true`, or `false`; `auto` enables diagnostics when `RUNNER_DEBUG=1`. |
| `package-directory` | No       | `.`     | Directory containing `package.json`, relative to the workspace or absolute.   |
| `node-version`      | No       | `auto`  | [Project discovery](../setup-node/README.md) or explicit Node version.        |

Runtime discovery uses `package-directory`.

## Outputs

| Output            | Description                             |
| ----------------- | --------------------------------------- |
| `tarball-path`    | Absolute path to the produced tarball.  |
| `package-name`    | Package name recorded by `npm pack`.    |
| `package-version` | Package version recorded by `npm pack`. |

Each call writes one tarball to a separate directory under `RUNNER_TEMP`, even
when the project sets `dry-run=true`. Use `tarball-path` in later steps.
