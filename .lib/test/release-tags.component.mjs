import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';

const root = new URL('../../', import.meta.url);
const workflow = parse(readFileSync(new URL('.github/workflows/release.yml', root), 'utf8'));
const steps = workflow.jobs['publish-repo'].steps;
const publish = steps.find((step) => step.uses === './publish-repo');

function resolveTags(t, tag, status) {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const output = join(dir, 'output');
  writeFileSync(join(dir, 'gh'), '#!/bin/sh\nprintf "%s" "$RESPONSE"\n', { mode: 0o755 });
  const step = steps.find((step) => step.id === 'rolling');
  const result = spawnSync('bash', ['-eo', 'pipefail', '-c', step.run], {
    cwd: root,
    encoding: 'utf8',
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      GITHUB_OUTPUT: output,
      GITHUB_SERVER_URL: 'https://github.com',
      RELEASE_NODE_ID: 'fixture',
      RELEASE_TAG: tag,
      RESPONSE: JSON.stringify({ data: { node: { __typename: 'Release', ...status } } }),
    },
  });
  return { ...result, output: readFileSync(output, 'utf8') };
}

test('catalog passes only eligible rolling tags to publish-repo', (t) => {
  assert.equal(publish.with['sync-tags'], '${{ steps.rolling.outputs.tags }}');
  for (const [tag, isLatest, isPrerelease, expected] of [
    ['v1.2.3-beta.1', true, false, ['v1', 'v1-edge']],
    ['v2.3.4', false, true, ['v2-edge']],
    ['v1.2.4', false, false, []],
  ]) {
    const result = resolveTags(t, tag, { isLatest, isPrerelease });
    assert.equal(result.status, 0, result.stderr);
    const tags = /^tags<<(.+)\n([\s\S]*)\n\1\n$/.exec(result.output);
    assert.ok(tags, result.output);
    assert.deepEqual(tags[2].split('\n').filter(Boolean), expected);
  }
});

test('incomplete GitHub status stops catalog publication before any tag output', (t) => {
  const result = resolveTags(t, 'v1.2.3', { isPrerelease: false });
  assert.notEqual(result.status, 0);
  assert.equal(result.output, '');
});
