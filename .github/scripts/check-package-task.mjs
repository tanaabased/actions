import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const tarball = process.argv[2];
assert(
  tarball && process.argv.length === 3,
  'Usage: node .github/scripts/check-package-task.mjs <tarball>',
);
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const actions = readdirSync(root)
  .filter((name) => existsSync(join(root, name, 'action.yml')))
  .sort();
assert(actions.length > 0, 'The catalog must contain actions');

function files(directory, prefix = '') {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    return entry.isDirectory() ? files(join(directory, entry.name), name) : [name];
  });
}

// Derive the contract from public action scopes, independently of package.json#files.
const expected = [
  'package.json',
  'README.md',
  'CHANGELOG.md',
  'LICENSE',
  'test-discovery/API.md',
  '.lib/agent-system/artifact.mjs',
  '.lib/agent-system/command.mjs',
  '.lib/agent-system/redact.mjs',
  '.lib/agent-system/selector.mjs',
  '.lib/agent-system/source-version.mjs',
  '.lib/secret-service.sh',
  '.lib/pack-result.cjs',
  '.lib/release-tags.cjs',
  '.lib/resolve-debug.sh',
  '.lib/resolve-runtime.mjs',
  '.lib/resolve-package.mjs',
];
for (const action of actions) {
  expected.push(`${action}/action.yml`, `${action}/README.md`, `${action}/icon.svg`);
  for (const directory of ['scripts', 'lib', 'examples']) {
    const path = join(root, action, directory);
    if (existsSync(path)) {
      const publicFiles = files(path, `${action}/${directory}`).filter(
        (name) => !name.includes('/__pycache__/') && !/\.py[co]$/.test(name),
      );
      expected.push(...publicFiles);
    }
  }
  expected.push(
    ...readdirSync(join(root, action))
      .filter((name) => /^(LICENSE|NOTICE)/.test(name))
      .map((name) => `${action}/${name}`),
  );
}

const consumer = mkdtempSync(join(tmpdir(), 'actions-package-'));
try {
  execFileSync(
    'npm',
    [
      'install',
      '--prefix',
      consumer,
      '--cache',
      join(consumer, '.cache'),
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--package-lock=false',
      resolve(tarball),
    ],
    { stdio: 'inherit' },
  );
  const installed = join(consumer, 'node_modules', '@tanaab', 'actions');
  assert.deepEqual(
    files(installed).sort(),
    expected.sort(),
    'Packed catalog has missing or unexpected files',
  );
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import assert from 'node:assert/strict';
       import { buildTestCatalog, discoverTests, listTestWorkflows } from '@tanaab/actions/test-discovery';
       const file = 'node_modules/@tanaab/actions/test-discovery/action.yml';
       const result = await discoverTests({ root: '.', patterns: file, labels: ['ci:test-discovery'] });
       assert.deepEqual(result.files, [file]);
       const options = {root: '.', path: 'node_modules/@tanaab/actions/test-discovery/examples'};
       const workflows = await listTestWorkflows(options);
       assert.equal(workflows.length, 2);
       const report = await buildTestCatalog(options);
       assert.deepEqual(report.workflows.map(w => w.workflow), workflows.map(w => w.workflow));
       assert.equal(report.complete, true);`,
    ],
    { cwd: consumer },
  );
  const packedManifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));
  assert.equal(packedManifest.name, '@tanaab/actions');
  assert.equal(packedManifest.version, manifest.version);
  assert.equal(packedManifest.license, 'MIT');
  for (const name of expected) {
    assert.deepEqual(
      readFileSync(join(installed, name)),
      readFileSync(join(root, name)),
      `Installed content differs: ${name}`,
    );
    if (statSync(join(root, name)).mode & 0o111) {
      assert(statSync(join(installed, name)).mode & 0o111, `Executable permission lost: ${name}`);
    }
  }
  console.log(
    `Verified @tanaab/actions@${manifest.version}: ${actions.length} actions, ${expected.length} files`,
  );
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
