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

Add these steps to a pull request job. The action reads labels from the event and groups matching files by their immediate parent directory. For example, `ci:api` selects `test/api/login.spec.js`.

```yaml
- uses: actions/checkout@v7
- id: tests
  uses: tanaabased/actions/test-discovery@v1
  with:
    patterns: |
      test/**/*.spec.js
      !test/fixtures/**
```

A later step can read `steps.tests.outputs.files` directly. To use the files in a second job, publish the step output under the first job’s `outputs` and add `needs: discover` to the second job.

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

- [Run selected Mocha specs in one job](examples/mocha.yml). Read the step output directly and run the selected specs together.
- [Run selected Leia scenarios in separate jobs](examples/leia.yml). Pass the file list to a matrix so each scenario gets its own runner.
- [Discover available labels or resolve a selection in JavaScript](API.md). Use `discoverTests()` on a local checkout with Node.js 24.8 or later.

Both workflows wait for `ci:discovery-done` before running the selected tests. Apply the group labels first, then the final label. A new commit reruns the selection while the final label is present. To revise the selection, remove the final label, change the group labels, and reapply it.

## Notes

- To try discovery before its first catalog release, replace `@v1` on the discovery step with the commit SHA you’re testing.
- Labels match case-insensitively. With no matching labels, the inventory is still available and both selection counts are zero.
- Give matching directories distinct basenames. Root-level files use `root`. The label `ci:discovery-done` is reserved.
- Use forward slashes in patterns. Discovery skips symbolic links and Git metadata.
- The action uses Bash on both supported runners.
