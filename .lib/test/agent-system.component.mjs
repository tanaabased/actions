import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, matchesGlob } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { selectAgentSystem } from '../agent-system/selector.mjs';
import { sourceVersion, stampManifests } from '../agent-system/source-version.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'agent-source-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = join(root, 'plugin');
  mkdirSync(path);
  const env = {
    HOME: root,
    PATH: root + ':' + process.env.PATH,
    RUNNER_TEMP: root,
    GITHUB_OUTPUT: join(root, 'outputs'),
    GITHUB_ENV: join(root, 'env'),
    SETUP_CODEX_STATE_DIR: root,
    SETUP_OPENCLAW_STATE_DIR: root,
  };
  return { root, path, env };
}

test('source versions use Git descriptions or commit identity, not stale package metadata', async (t) => {
  const { path } = fixture(t);
  const source = { path, version: '1.2.3' };
  assert.equal(await sourceVersion(source), '1.2.3');
  await assert.rejects(sourceVersion({ path }), /package.json/);
  mkdirSync(join(path, '.git'));
  for (const [tag, suffix, expected] of [
    ['v2.3.4', '', '2.3.4'],
    ['v2.3.4', '-1-gabcd', '2.3.4-1-gabcd'],
    ['v10.0.0', '', '10.0.0'],
    ['v10.0.0', '-1-gabcd', '10.0.0-1-gabcd'],
    [null, '', '0.0.0-unreleased.g0123456'],
  ]) {
    const git = async (_, args) => {
      if (args.includes('rev-parse')) return '0123456';
      const pattern = args.find((arg) => arg.startsWith('--match=')).slice('--match='.length);
      return tag && matchesGlob(tag, pattern) ? tag + suffix : '0123';
    };
    assert.equal(await sourceVersion(source, git), expected);
  }
});

test('source requires known package and build, not release metadata or plugin checks', (t) => {
  const { path } = fixture(t);
  const select = (name, build) => {
    writeFileSync(join(path, 'package.json'), JSON.stringify({ name, scripts: { build } }));
    return selectAgentSystem(path);
  };
  assert.throws(() => select('@other/agent-system', 'compile'), /source package/);
  assert.throws(() => select('@tanaab/agent-system', ' '), /scripts.build/);
  assert.equal(select('@tanaab/agent-system', 'compile').mode, 'source');
});

test('manifest stamping refuses links back into original sources', (t) => {
  const { root, path } = fixture(t);
  const original = join(root, 'package.json');
  writeFileSync(original, '{}');
  symlinkSync(original, join(path, 'package.json'));
  assert.throws(() => stampManifests(path, '1.2.3'), /linked manifest/);
  assert.equal(readFileSync(original, 'utf8'), '{}');
});

for (const [host, script] of [
  ['codex', 'plugin.mjs'],
  ['openclaw', 'agent-system.mjs'],
]) {
  test(`${host} builds and packs stamped sources without lockfile or plugin check`, (t) => {
    const { root, path, env } = fixture(t);
    const files = ['package.json', 'openclaw.plugin.json', '.codex-plugin/plugin.json'];
    mkdirSync(join(path, '.codex-plugin'));
    const pkg = {
      name: '@tanaab/agent-system',
      version: '1.0.0',
      scripts: { build: 'node build.cjs' },
    };
    writeFileSync(join(path, 'package.json'), JSON.stringify(pkg));
    for (const file of files.slice(1)) writeFileSync(join(path, file), '{"version":"1.0.0"}');
    writeFileSync(
      join(path, 'build.cjs'),
      `
      for (const file of ${JSON.stringify(files)}) {
        if (require('./' + file).version !== process.env.EXPECTED) process.exit(42);
      }
      require('node:fs').writeFileSync('built.txt', process.env.EXPECTED);
    `,
    );
    mkdirSync(join(path, '.git'));
    const expected = '1.0.0-1-g1234';
    env.EXPECTED = expected;
    writeFileSync(join(root, 'git'), '#!/bin/sh\necho v1.0.0-1-g1234\n', { mode: 0o755 });
    writeFileSync(join(root, 'codex-tools'), '#!/bin/sh\necho \'{"cachePath":"/fixture"}\'\n', {
      mode: 0o755,
    });
    writeFileSync(
      join(root, 'openclaw'),
      `#!/bin/sh
echo '{"plugin":{"id":"agent-system","enabled":true,"status":"loaded","version":"${expected}"},"install":{"installPath":"/fixture"}}'
`,
      { mode: 0o755 },
    );
    const entry = fileURLToPath(new URL(`../../setup-${host}/scripts/${script}`, import.meta.url));
    for (const operation of ['prepare', 'install', 'cleanup']) {
      execFileSync(process.execPath, [entry, operation, path, join(root, 'selection')], {
        env,
        stdio: 'pipe',
      });
    }
    const outputs = Object.fromEntries(
      readFileSync(env.GITHUB_OUTPUT, 'utf8')
        .trim()
        .split('\n')
        .map((line) => line.split('=')),
    );
    assert.equal(outputs['agent-system-version'], expected);
    const packed = (file) =>
      execFileSync('tar', ['-xOf', outputs['agent-system-artifact-path'], 'package/' + file], {
        encoding: 'utf8',
      });
    assert.equal(packed('built.txt'), expected);
    for (const file of files) assert.equal(JSON.parse(packed(file)).version, expected);
    for (const file of files)
      assert.equal(JSON.parse(readFileSync(join(path, file))).version, '1.0.0');
    assert.equal(existsSync(join(path, 'bun.lock')), false);
  });
}
