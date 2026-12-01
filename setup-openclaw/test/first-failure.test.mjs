import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const helper = fileURLToPath(new URL('../scripts/openclaw-diagnostics', import.meta.url));
const timestamp = '2026-12-01T04:42:22.435+00:00';

function fixture(t, { context = true } = {}) {
  const state = realpathSync(mkdtempSync(join(tmpdir(), 'openclaw-diagnostics-')));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  mkdirSync(join(state, 'gateway'));
  if (context) {
    writeFileSync(
      join(state, 'context'),
      'profile=fixture\nworkspace=' + join(state, 'removed') + '\n',
    );
  }
  writeFileSync(
    join(state, 'setup-progress.json'),
    JSON.stringify({ completed: 'onboard', current: 'plugin-install' }),
  );
  return {
    run(log, ...options) {
      writeFileSync(join(state, 'gateway', 'gateway.log'), log + '\n');
      const result = spawnSync(
        'bash',
        [helper, '--state-dir', state, '--exit-code', '23', ...options],
        {
          encoding: 'utf8',
          env: {
            PATH: join(process.execPath, '..') + ':/usr/bin:/bin',
            GITHUB_ACTIONS: 'true',
            TEST_API_KEY: 'fixture-secret',
          },
        },
      );
      assert.ifError(result.error);
      assert.equal(result.status, 23, result.stderr);
      return result.stderr;
    },
  };
}

test('prefers first terminal failure from requested run and retains cleanup tail', (t) => {
  const { run } = fixture(t);
  const output = run(
    [
      timestamp + ' [provider-error] Model request failed runId="other" status=502',
      timestamp + ' [agent] turn done runId="wanted" status=ok',
      timestamp + ' [provider-error] Model request failed runId="wanted" status=429 willRetry=true',
      timestamp +
        ' [provider-error] Model request failed runId="wanted" status=503 code=fixture-secret prompt="private-prose"',
      timestamp + ' [agent] turn failed runId="wanted" status=500',
      ...Array(41).fill(timestamp + ' [cleanup] warn later cleanup failure'),
      timestamp + ' [cleanup] warn env={"OTHER":"private-environment"}',
      timestamp + ' [debug] prompt="opening',
      'warn private-multiline-prompt"',
      timestamp + ' [cleanup] warn token=fixture-secret',
    ].join('\n'),
    '--run-id',
    'wanted',
  );

  assert.match(
    output,
    /first terminal Gateway failure for run: timestamp=2026-12-01T04:42:22.435\+00:00 subsystem=provider-error status=503\n/,
  );
  assert.match(output, /recent gateway warnings and errors:[\s\S]*later cleanup failure/);
  assert.doesNotMatch(
    output,
    /fixture-secret|private-prose|private-environment|private-multiline-prompt|status=50[02]/,
  );
  assert.match(output, /saved context: available[\s\S]*workspace: unavailable/);
});

test('reports surviving progress and structured Gateway evidence without saved context', (t) => {
  const { run } = fixture(t, { context: false });
  const log = JSON.stringify({
    0: JSON.stringify({ subsystem: 'plugins' }),
    1: {
      runId: 'wanted',
      event: 'tool_call_failed',
      action: 'git.worktree.remove',
      code: 'execution_failed',
    },
    time: timestamp,
    _meta: { logLevelName: 'ERROR' },
  });
  const output = run(log, '--run-id', 'missing');
  assert.match(output, /saved context: unavailable[\s\S]*workspace: unavailable/);
  assert.match(output, /config file: unavailable[\s\S]*gateway log: available/);
  assert.match(output, /last completed stage: onboard\ncurrent stage: plugin-install/);
  assert.match(
    output,
    /first observed Gateway error: .*subsystem=plugins operation=git\.worktree\.remove code=execution_failed/,
  );
  assert.doesNotMatch(output, /first terminal Gateway failure|root cause/);
});
