<h1 align="center">test-discovery</h1>

<p align="center">
  <img src="icon.svg" alt="Magnifying glass around a check mark" width="180" />
</p>

<p align="center">Select groups of test files from pull request labels.</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/releases/latest"><img src="https://img.shields.io/github/v/release/tanaabased/actions?label=STABLE&amp;color=blue" alt="Latest stable catalog release" /></a>
  <a href="https://github.com/tanaabased/actions/actions/workflows/pr-test-discovery.yml?query=event%3Apull_request"><img src="https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-test-discovery.yml?event=pull_request&amp;label=TESTS" alt="test-discovery pull request test status" /></a>
</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/blob/main/.github/workflows/pr-test-discovery.yml"><img src="https://img.shields.io/badge/OS-Ubuntu%2024.04-6f42c1" alt="Ubuntu 24.04 runner" /></a>
  <a href="https://github.com/tanaabased/actions/blob/main/.github/workflows/pr-test-discovery.yml"><img src="https://img.shields.io/badge/OS-macOS%2026-6f42c1" alt="macOS 26 runner" /></a>
</p>

## Usage

**Apply the group labels first, then add `ci:discovery-done` in a separate operation.** Until the selection is ready, the action returns an empty `files` list and an empty test matrix. The full `inventory` is always available.

Subscribe to both PR activity types for the usual review workflow. `labeled` starts the selected tests when you add the done label. `synchronize` reruns the current selection when you push a commit while the done label is still on the PR.

```yaml
on:
  pull_request:
    types: [labeled, synchronize]
```

Add these steps to the discovery job. Files use their immediate parent directory as the group name, so `ci:api` selects `test/api/login.spec.js`.

```yaml
- uses: actions/checkout@v7
- id: tests
  uses: tanaabased/actions/test-discovery@v1
  with:
    patterns: |
      test/**/*.spec.js
      !test/fixtures/**
```

A later step in the same job can read `steps.tests.outputs.files` directly. To run those files in another job, expose them as a job output and use `needs`. See [run the selected tests](#run-the-selected-tests) or [choose labels from JavaScript](#choose-labels-from-javascript).

## Inputs

| Input      | Required | Default | Description                                                                                            |
| ---------- | -------- | ------- | ------------------------------------------------------------------------------------------------------ |
| `patterns` | Yes      | —       | One repository-relative glob per line. Prefix an exclusion with `!`; exclusions apply to all includes. |
| `prefix`   | No       | `ci:`   | Prefix for group labels and the final label. For example, `qa:` uses `qa:discovery-done`.              |
| `color`    | No       | —       | Optional six-digit hexadecimal color (without `#`) included in group metadata.                         |
| `debug`    | No       | `auto`  | `true`, `false`, or `auto` to follow `RUNNER_DEBUG=1`.                                                 |

## Outputs

| Output        | Description                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------ |
| `inventory`   | JSON array of all groups. Each has an `id`, `label`, `directory`, `files`, and optional `color`. |
| `groups`      | JSON array of groups selected by the PR event's labels.                                          |
| `files`       | JSON array of selected repository-relative file paths.                                           |
| `matrix`      | JSON object with one `include` entry per selected group.                                         |
| `file-count`  | Number of selected files.                                                                        |
| `group-count` | Number of selected groups.                                                                       |

## Examples

### Trigger a run when the selection is ready

In the [Leia workflow](examples/leia.yml), adding `ci:api` prepares a selection. Adding `ci:discovery-done` returns the selected files.

Adding another group or unrelated label produces no selected files on that event. To run a revised selection immediately, remove the done label, edit the groups, then reapply it.

### Run the selected tests

In the [Mocha workflow](examples/mocha.yml), a later step reads the JSON file list and passes those paths to Mocha. In the [Leia workflow](examples/leia.yml), the discovery job exposes that list as `files`. The downstream job runs one scenario per runner:

```yaml
needs: discover
if: needs.discover.outputs.files != '[]'
strategy:
  matrix:
    scenario: ${{ fromJSON(needs.discover.outputs.files) }}
```

After checkout and dependency installation, each runner passes its scenario to Leia:

```yaml
- uses: tanaabased/actions/run-leia@v1
  with:
    scenarios: ${{ matrix.scenario }}
    shell: bash
```

### Choose labels from JavaScript

Use Node.js 24.8 or later with `@tanaab/actions` installed. From the PR checkout, list the labels a reviewer can choose. The catalog includes workflows that directly use the action and explicitly subscribe to `pull_request.labeled`. Each workflow’s `rerunsOnPush` flag tells you whether it also subscribes to `synchronize`.

```js
import { buildTestCatalog } from '@tanaab/actions/test-discovery';

const catalog = await buildTestCatalog();
console.log(catalog.labels); // e.g. ['ci:api', 'ci:ui']
```

The [reviewer example](examples/review-labels.mjs) also accepts relevant test paths. Copy it to `examples/` in your checkout and run `node examples/review-labels.mjs test/api/login.spec.js` to print the labels covering that file. It warns about workflow coverage gaps and inputs that need runtime context. Check `catalog.complete` before treating an empty label list as proof there are no tests to select. Applying a label selects the whole group in every matching workflow.

### Preview the files for chosen labels

When you already know a suite’s globs, pass them and the reviewer’s labels to the same function the action uses:

```js
import { discoverTests } from '@tanaab/actions/test-discovery';

const { files } = await discoverTests({
  root: process.cwd(),
  patterns: 'test/**/*.spec.js',
  labels: ['ci:api'],
});
```

Copy the [Mocha selection example](examples/select-specs.mjs) alongside the reviewer example and run `node examples/select-specs.mjs ci:api` to print the selected paths. For workflow settings alone, use `listTestWorkflows()`. See the [JavaScript API reference](API.md) for all three exports.

## Notes

- To try discovery before its first catalog release, replace `@v1` on the discovery step with the commit SHA you’re testing.
- Labels match case-insensitively. With no matching labels, the inventory is still available and both selection counts are zero.
- Give matching directories distinct basenames. Root-level files use `root`. The group name `discovery-done` is reserved.
- Use forward slashes in patterns. Discovery skips symbolic links and Git metadata.
- The action uses Bash on both supported runners.
