import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveExports, selectExports } from '../lib/export-env.mjs';

test('export-env accepts only supported names and leaves false disabled', () => {
  assert.deepEqual(selectExports('false'), []);
  assert.throws(() => selectExports('OPENCLAW_STATE_DIR\nUNKNOWN'), /export-env.*UNKNOWN/);
  assert.deepEqual(selectExports('OPENCLAW_CONFIG_PATH\r\n OPENCLAW_OAUTH_DIR\n'), [
    'OPENCLAW_CONFIG_PATH',
    'OPENCLAW_OAUTH_DIR',
  ]);
});

test('only missing requested paths require a resolver', () => {
  const env = { OPENCLAW_STATE_DIR: '/custom', OPENCLAW_OAUTH_DIR: '' };
  const sdk = () => ({ resolveOAuthDir: (env) => env.OPENCLAW_STATE_DIR + '/oauth' });
  assert.deepEqual(resolveExports(['OPENCLAW_STATE_DIR', 'OPENCLAW_OAUTH_DIR'], env, sdk), {
    OPENCLAW_STATE_DIR: '/custom',
    OPENCLAW_OAUTH_DIR: '/custom/oauth',
  });
  assert.throws(
    () => resolveExports(selectExports('true'), env, sdk),
    /resolveConfigPath.*OPENCLAW_CONFIG_PATH/,
  );
  assert.throws(
    () => resolveExports(['OPENCLAW_STATE_DIR'], { OPENCLAW_STATE_DIR: '/x\nINJECT=1' }, sdk),
    /invalid path/,
  );
});
