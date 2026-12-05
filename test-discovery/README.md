<h1 align="center">test-discovery</h1>

<p align="center">
  <img src="icon.svg" alt="Magnifying glass around a check mark" width="180" />
</p>

<p align="center">Select groups of test files from pull request labels.</p>

<p align="center">
  <a href="https://github.com/tanaabased/actions/actions/workflows/pr-test-discovery.yml"><img src="https://img.shields.io/github/actions/workflow/status/tanaabased/actions/pr-test-discovery.yml?event=pull_request&amp;label=PR%20tests" alt="PR tests" /></a>
</p>

Supported runners: Linux (`ubuntu-24.04`) and macOS (`macos-26`) with Bash.

## Usage

Group files by their immediate parent directory. For example, `test/api/login.test.mjs` and `test/api/session.test.mjs` both use `ci:api`. Apply the group labels first, then `ci:discovery-done`. The workflow below also reruns the selection after a push while that label is present.

```yaml
on:
  pull_request:
    types: [labeled, synchronize]

permissions:
  contents: read

jobs:
  discover:
    if: >-
      (github.event.action == 'labeled' && github.event.label.name == 'ci:discovery-done') ||
      (github.event.action == 'synchronize' && contains(github.event.pull_request.labels.*.name, 'ci:discovery-done'))
    runs-on: ubuntu-24.04
    outputs:
      files: ${{ steps.tests.outputs.files }}
      count: ${{ steps.tests.outputs.file-count }}
    steps:
      - uses: actions/checkout@v7
      - uses: tanaabased/actions/test-discovery@v1
        id: tests
        with:
          patterns: |
            test/**/*.test.mjs
            !test/fixtures/**

  test:
    needs: discover
    if: needs.discover.outputs.count != '0'
    runs-on: ubuntu-24.04
    strategy:
      matrix:
        file: ${{ fromJSON(needs.discover.outputs.files) }}
    steps:
      - uses: actions/checkout@v7
      - env:
          TEST_FILE: ${{ matrix.file }}
        run: node --test -- "$TEST_FILE"
```

Both jobs use the event's checkout revision. To revise a selection, remove `ci:discovery-done`, edit the group labels, then reapply it.

## Inputs

| Input      | Required | Default | Description                                                                                            |
| ---------- | -------- | ------- | ------------------------------------------------------------------------------------------------------ |
| `patterns` | Yes      | —       | One repository-relative glob per line. Prefix an exclusion with `!`; exclusions apply to all includes. |
| `prefix`   | No       | `ci:`   | Prefix for group labels. The workflow controls its final trigger label.                                |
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

Use the same inventory from Node.js 24.8 or later with the `@tanaab/actions` package:

```js
import { discoverTests } from '@tanaab/actions/test-discovery';

const { inventory, files } = await discoverTests({
  root: process.cwd(),
  patterns: 'test/**/*.test.mjs',
  labels: ['ci:api'],
});
```

See the [JavaScript API reference](API.md) for the options and return types.

## Notes

- Labels match case-insensitively. With no matching labels, the inventory is still available and both selection counts are zero.
- Give matching directories distinct basenames. Root-level files use `root`. The label `ci:discovery-done` is reserved.
- Use forward slashes in patterns. Discovery skips symbolic links and Git metadata.
