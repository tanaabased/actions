import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { listTestWorkflows, buildTestCatalog } from '@tanaab/actions/test-discovery';

async function checkout(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'workflow-discovery-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, '.git'), 'gitdir: /worktree');
  await mkdir(join(root, '.github/workflows'), { recursive: true });
  return root;
}

test('a reviewer sees the groups and files from both documented PR workflows', async (t) => {
  const root = await checkout(t);
  const directory = join(root, '.github/workflows');
  for (const suite of ['leia', 'mocha']) {
    await copyFile(
      new URL(`../examples/${suite}.yml`, import.meta.url),
      join(directory, suite + '.yml'),
    );
  }
  for (const [dir, file] of [
    ['examples/api', 'setup.md'],
    ['test/api', 'login.spec.js'],
  ]) {
    await mkdir(join(root, dir), { recursive: true });
    await writeFile(join(root, dir, file), '');
  }
  await writeFile(join(directory, 'other.yaml'), 'on: pull_request\njobs: {}\n');
  const report = await buildTestCatalog({ path: directory });
  assert.deepEqual(report.files, ['examples/api/setup.md', 'test/api/login.spec.js']);
  assert.deepEqual(
    report.workflows.map((w) => w.rerunsOnPush),
    [true, true],
  );
  assert.deepEqual(report.labels, ['ci:api']);
  assert.equal(report.complete, true);
  assert.deepEqual(
    report.workflows.map(({ workflow, steps }) => [workflow, steps[0].inventory[0].files]),
    [
      ['.github/workflows/leia.yml', ['examples/api/setup.md']],
      ['.github/workflows/mocha.yml', ['test/api/login.spec.js']],
    ],
  );
  assert.deepEqual(await listTestWorkflows({ root, event: 'push' }), []);
  const path = '.github/workflows/../workflows/mocha.yml';
  const [mocha] = await listTestWorkflows({ root, path });
  assert.equal(mocha.steps[0].id, 'tests');
  assert.deepEqual(await listTestWorkflows({ path: join(root, path) }), [mocha]);

  // run the published examples as scripts against the caller's checkout
  const review = fileURLToPath(new URL('../examples/review-labels.mjs', import.meta.url));
  const select = fileURLToPath(new URL('../examples/select-specs.mjs', import.meta.url));
  const reviewPaths = { cwd: join(root, 'test/api'), encoding: 'utf8' };
  await mkdir(join(root, 'test/ui'));
  await writeFile(join(root, 'test/ui/cart.spec.js'), '');
  assert.deepEqual(JSON.parse(execFileSync(process.execPath, [review], reviewPaths)), [
    'ci:api',
    'ci:ui',
  ]);
  const labels = JSON.parse(
    execFileSync(process.execPath, [review, 'examples/api/setup.md'], reviewPaths),
  );
  assert.deepEqual(labels, ['ci:api']);
  const selected = execFileSync(process.execPath, [select, ...labels], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.deepEqual(JSON.parse(selected), ['test/api/login.spec.js']);
});

test('only explicitly label-triggered PR workflows contribute to the catalog', async (t) => {
  const root = await checkout(t);
  const directory = join(root, '.github/workflows');
  for (const [name, trigger] of Object.entries({
    default: 'pull_request',
    push: '[push, workflow_dispatch]',
    repair: '{pull_request: {types: [synchronize]}}',
    issue: '{issues: {types: [labeled]}}',
    target: '{pull_request_target: {types: [labeled]}}',
  })) {
    await writeFile(
      join(directory, name + '.yml'),
      `on: ${trigger}
jobs:
  tests:
    steps:
      - uses: ./test-discovery
        with:
          patterns: tests/api/*
`,
    );
  }
  await mkdir(join(root, 'tests/api'), { recursive: true });
  await writeFile(join(root, 'tests/api/login.js'), '');
  assert.deepEqual(await buildTestCatalog({ root }), {
    workflows: [],
    files: [],
    labels: [],
    complete: true,
  });
  const listed = await listTestWorkflows({ root, event: 'pull_request' });
  assert.deepEqual(
    listed.map((w) => w.workflow),
    ['.github/workflows/default.yml', '.github/workflows/repair.yml'],
  );
});

test('keeps runtime expressions visible beside known labels and literal files', async (t) => {
  const root = await checkout(t);
  const path = join(root, '.github/workflows/dynamic.yaml');
  await writeFile(join(root, 'api.txt'), '');
  await writeFile(
    path,
    `on:
  pull_request:
    types: [labeled]
  workflow_dispatch:
jobs:
  tests:
    steps:
      - uses: tanaabased/actions/test-discovery@v1
        with:
          patterns: \${{ matrix.patterns }}
      - uses: ./test-discovery
        with:
          patterns: api.txt
          prefix: \${{ inputs.prefix }}
      - uses: ./test-discovery
        with:
          patterns: api.txt
          prefix: 'suite:'
          color: 001234
      - uses: ./test-discovery
        with:
          patterns: api.txt
          color: \${{ vars.color }}
`,
  );
  const {
    workflows: [{ steps, events, rerunsOnPush }],
    files,
    labels,
    complete,
  } = await buildTestCatalog({ path });
  assert.deepEqual(events, ['pull_request', 'workflow_dispatch']);
  assert.equal(rerunsOnPush, false);
  assert.deepEqual(
    steps.map((s) => s.unresolved),
    [['patterns'], ['prefix'], [], ['color']],
  );
  assert.equal(steps[0].inventory, null);
  assert.equal(steps[1].inventory, null);
  assert.equal(steps[2].inventory[0].color, '001234');
  assert.equal(steps[3].inventory[0].color, undefined);
  assert.deepEqual(files, ['api.txt']);
  assert.deepEqual(labels, ['ci:root', 'suite:root']);
  assert.equal(complete, false);
});
