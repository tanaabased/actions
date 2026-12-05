import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { discoverTests } from '@tanaab/actions/test-discovery';

const fixture = fileURLToPath(new URL('./fixture/', import.meta.url));
const adapter = fileURLToPath(new URL('../scripts/action.mjs', import.meta.url));
const patterns = '**/*\napi/*\n!**/ignored.txt';
async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), 'test-discovery-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('the event snapshot selects exact files and matrix groups, including an empty selection', async (t) => {
  const temp = await temporary(t);
  for (const selected of [true, false]) {
    const labels = ['ci:discovery-done', 'unrelated'];
    if (selected) labels.push('CI:API');
    const event = join(temp, 'event.json');
    const output = join(temp, String(selected));
    await writeFile(
      event,
      JSON.stringify({ pull_request: { labels: labels.map((name) => ({ name })) } }),
    );
    const run = spawnSync(process.execPath, [adapter], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATTERNS: patterns,
        PREFIX: 'ci:',
        COLOR: 'eeecfa',
        GITHUB_WORKSPACE: fixture,
        GITHUB_EVENT_PATH: event,
        GITHUB_OUTPUT: output,
      },
    });
    assert.equal(run.status, 0, run.stderr);
    const outputs = Object.fromEntries(
      (await readFile(output, 'utf8'))
        .trimEnd()
        .split('\n')
        .map((line) => {
          const i = line.indexOf('=');
          return [line.slice(0, i), JSON.parse(line.slice(i + 1))];
        }),
    );
    const api = {
      id: 'api',
      label: 'ci:api',
      directory: 'api',
      color: 'eeecfa',
      files: ['api/first.txt', 'api/second.md'],
    };
    const ui = {
      id: 'ui',
      label: 'ci:ui',
      directory: 'ui',
      color: 'eeecfa',
      files: ['ui/screen.txt'],
    };
    const groups = selected ? [api] : [];
    assert.deepEqual(outputs, {
      inventory: [api, ui],
      groups,
      files: selected ? api.files : [],
      matrix: { include: groups },
      'file-count': selected ? 2 : 0,
      'group-count': groups.length,
    });
  }
});

test('the public import supports a custom prefix and skips links outside the checkout', async (t) => {
  const root = await temporary(t);
  await writeFile(join(root, 'suite.md'), '');
  await symlink(fixture, join(root, 'linked'), 'dir');
  const result = await discoverTests({
    root,
    patterns: '**/*',
    labels: ['test:root'],
    prefix: 'test:',
  });
  assert.deepEqual(result.files, ['suite.md']);
  assert.equal(result.groups[0].label, 'test:root');
  await assert.rejects(discoverTests({ root, patterns: '../*' }), /repository-relative/);
});

test('ambiguous and reserved group labels fail discovery even before selection', async (t) => {
  const root = await temporary(t);
  for (const dir of ['one/api', 'two/API', 'discovery-done']) {
    await mkdir(join(root, dir), { recursive: true });
    await writeFile(join(root, dir, 'suite.txt'), '');
  }
  await assert.rejects(discoverTests({ root, patterns: '*/*/*.txt' }), /ambiguous group label/i);
  await assert.rejects(discoverTests({ root, patterns: 'discovery-done/*' }), /reserved/);
});
