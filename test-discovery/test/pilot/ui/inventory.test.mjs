import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discoverTests } from '@tanaab/actions/test-discovery';

test('the UI fixture is independently selectable', async () => {
  const result = await discoverTests({
    root: process.cwd(),
    patterns: 'test-discovery/test/fixture/ui/*',
    labels: ['ci:ui'],
  });
  assert.deepEqual(result.files, ['test-discovery/test/fixture/ui/screen.txt']);
});
