import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const action = readFileSync(new URL('../action.yml', import.meta.url), 'utf8');
function shellStep(header) {
  const step = action.split(/^ {4}- /m).find((value) => value.startsWith(header + '\n'));
  assert.ok(step, header);
  return step.split('      run: |\n')[1].replace(/^ {8}/gm, '');
}

const tagScript = shellStep('id: tags');
const publishScript = shellStep('name: Publish package');

function resolve({
  event = 'push',
  nodeId = '',
  response = '',
  ghStatus = '0',
  explicit = '',
  prerelease = false,
} = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'clawhub-tags-'));
  try {
    const bin = join(directory, 'bin');
    mkdirSync(bin);
    writeFileSync(
      join(bin, 'gh'),
      `#!${process.execPath}\nprocess.stdout.write(process.env.GH_RESPONSE);process.exitCode=Number(process.env.GH_STATUS);\n`,
      { mode: 0o755 },
    );
    const result = spawnSync('bash', ['-eo', 'pipefail', '-c', tagScript], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        GITHUB_OUTPUT: join(directory, 'output'),
        GITHUB_EVENT_NAME: event,
        GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_ACTION_PATH: fileURLToPath(new URL('..', import.meta.url)),
        RELEASE_ID: '1234',
        RELEASE_NODE_ID: nodeId,
        PRERELEASE: String(prerelease),
        EXPLICIT_TAGS: explicit,
        GH_RESPONSE: response,
        GH_STATUS: ghStatus,
        ACTION_DEBUG: 'false',
      },
    });
    const output = existsSync(join(directory, 'output'))
      ? readFileSync(join(directory, 'output'), 'utf8').trim()
      : '';
    return { ...result, tags: output.startsWith('tags=') ? output.slice(5) : '' };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function release(isLatest, isPrerelease) {
  return JSON.stringify({ data: { node: { __typename: 'Release', isLatest, isPrerelease } } });
}

function checkPublication(tags, expected) {
  const published = spawnSync(
    'bash',
    ['-c', 'clawhub() { printf "%s\\n" "$@"; }\n' + publishScript],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        TARBALL_PATH: 'fixture.tgz',
        OWNER: 'fixture',
        SOURCE_REPO: 'fixture/plugin',
        SOURCE_COMMIT: 'fixture-commit',
        DRY_RUN: 'true',
        TAGS: tags,
      },
    },
  );
  assert.equal(published.status, 0, published.stderr);
  const args = published.stdout.trimEnd().split('\n');
  assert.ok(args.includes('--dry-run'));
  const tagIndex = args.indexOf('--tags');
  if (expected) {
    assert.notEqual(tagIndex, -1);
    assert.equal(args[tagIndex + 1], expected);
  } else {
    assert.equal(tagIndex, -1);
  }
}

test('GitHub release status selects ClawHub tags', () => {
  for (const [latest, prerelease, expected] of [
    [true, false, 'latest,edge'],
    [false, false, 'release-1234'],
    [false, true, 'edge'],
    [true, true, 'edge'],
  ]) {
    const result = resolve({
      event: 'release',
      nodeId: 'release-node',
      response: release(latest, prerelease),
    });
    assert.equal(result.status, 0, result.stderr);
    checkPublication(result.tags, expected);
  }
});

test('outside release events the CLI receives only explicitly supplied tags', () => {
  for (const explicit of ['', 'edge']) {
    const result = resolve({ explicit });
    assert.equal(result.status, 0, result.stderr);
    checkPublication(result.tags, explicit);
  }
});

test('explicit tags override automatic selection without querying GitHub', () => {
  const result = resolve({ event: 'release', explicit: 'preview,stable' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.tags, 'preview,stable');
});

test('GitHub prereleases preserve explicit non-stable ClawHub tags', () => {
  const explicit = 'edge,preview';
  const result = resolve({ event: 'release', prerelease: true, explicit });
  assert.equal(result.status, 0, result.stderr);
  checkPublication(result.tags, explicit);
});

test('explicit tags cannot promote latest on GitHub prereleases', () => {
  for (const explicit of ['edge, latest', 'edge,LATEST', 'preview, LaTeSt ,edge', ' , ']) {
    const result = resolve({ event: 'release', prerelease: true, explicit });
    assert.notEqual(result.status, 0, explicit);
    assert.equal(result.tags, '');
  }
});

test('missing or unresolved authoritative release status fails closed', () => {
  for (const options of [
    { event: 'release' },
    { event: 'release', nodeId: 'release-node', response: '{}' },
    { event: 'release', nodeId: 'release-node', response: release(true, false), ghStatus: '1' },
  ]) {
    const result = resolve(options);
    assert.notEqual(result.status, 0);
    assert.equal(result.tags, '');
  }
});

test('dry run keeps authentication conditional and publication in native dry-run mode', () => {
  assert.match(
    action,
    /name: Authenticate with ClawHub\n {6}if: \$\{\{ inputs\.dry-run != 'true' \}\}/,
  );
  assert.doesNotMatch(action, /clawhub package (?:tag|unpublish)\b/);
});
