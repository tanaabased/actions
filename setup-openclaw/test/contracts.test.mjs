import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
  statSync,
  realpathSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { selectAgentSystem } from '../../.lib/agent-system/selector.mjs';
import { setupInputs } from '../lib/setup-inputs.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const action = readFileSync(join(root, 'action.yml'), 'utf8');
function shellBlock(id) {
  const step = action.split(/^ {4}- /m).find((block) => block.startsWith(`id: ${id}\n`));
  return step
    .split('      run: |\n')[1]
    .split('\n')
    .map((line) => line.slice(8))
    .join('\n');
}
function fixture(run) {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), 'openclaw-contract-')));
  try {
    writeFileSync(join(directory, 'package.json'), '{"type":"commonjs"}');
    return run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
function environment(directory) {
  mkdirSync(join(directory, 'home'));
  return {
    ...process.env,
    ...Object.fromEntries(
      setupInputs.map((name) => [`SETUP_${name.replaceAll('-', '_').toUpperCase()}`, '']),
    ),
    HOME: join(directory, 'home'),
    GITHUB_ACTIONS: 'true',
    GITHUB_WORKSPACE: directory,
    RUNNER_TEMP: directory,
    GITHUB_OUTPUT: join(directory, 'outputs'),
    GITHUB_ENV: join(directory, 'environment'),
    OPENCLAW_HOME: '',
    OPENCLAW_STATE_DIR: '',
    OPENCLAW_CONFIG_PATH: '',
    OPENCLAW_PROFILE: 'contract',
    OPENCLAW_WORKSPACE: join(directory, 'workspace'),
    SETUP_OPENCLAW_STATE_DIR: join(directory, 'state'),
    SETUP_OPENCLAW_DEBUG: 'false',
    SETUP_OPENCLAW_SELECTION: '',
    SETUP_RUN: '',
    DBUS_SESSION_BUS_ADDRESS: '',
  };
}
function inputs(env) {
  return spawnSync(process.execPath, [join(root, 'scripts/action-inputs.mjs')], {
    env,
    encoding: 'utf8',
  });
}
function mockOpenclaw(directory, env) {
  mkdirSync(join(directory, 'bin'));
  writeFileSync(
    join(directory, 'bin/openclaw'),
    `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.CALLS, JSON.stringify(args)+'\\n');
const path = require('node:path');
if (process.env.EXPECT_DEFAULT) {
  if (args.includes('--profile') || ['OPENCLAW_PROFILE', 'OPENCLAW_STATE_DIR', 'OPENCLAW_CONFIG_PATH'].some(key => key in process.env)) process.exit(92);
} else if (args[0] !== '--profile' || args[1] !== 'contract') process.exit(91);
if (args.includes('onboard')) {
  const state = process.env.OPENCLAW_STATE_DIR || path.join(process.env.HOME, '.openclaw');
  fs.mkdirSync(state, {recursive:true});
  fs.writeFileSync(process.env.OPENCLAW_CONFIG_PATH || path.join(state, 'openclaw.json'), '{}');
}
if (args.includes('validate')) {
  if (process.env.FAIL_VALIDATE) { console.error(process.env.OPENAI_API_KEY); process.exit(17); }
  console.log('configuration accepted');
}
if (args.includes('inspect')) {
 const artifact = process.env.TEST_ARTIFACT;
 console.log(JSON.stringify({plugin:{id:'agent-system',enabled:true,status:'loaded',source:'/plugin/dist/index.js',version:'0.6.0'},
 install:{source:'npm',artifactKind:'npm-pack',artifactFormat:'tgz',sourcePath:artifact,installPath:'/plugin',version:'0.6.0'},
 policy:{allowConversationAccess:true},typedHooks:[{name:'before_prompt_build'}],diagnostics:[]}));
}
`,
    { mode: 0o755 },
  );
  env.PATH = `${join(directory, 'bin')}:${process.env.PATH}`;
  env.CALLS = join(directory, 'calls');
}

test('mode inference leaves common inputs in install mode and rejects conflicts before side effects', () =>
  fixture((directory) => {
    const env = environment(directory);
    assert.equal(inputs(env).status, 0);
    assert.equal(readFileSync(env.GITHUB_OUTPUT, 'utf8'), 'mode=install\n');
    for (const name of setupInputs) {
      const key = `SETUP_${name.replaceAll('-', '_').toUpperCase()}`;
      const value = {
        profile: 'ci',
        workspace: '/tmp/ci',
        'state-dir': '/tmp/ci',
        model: 'openai/gpt-5.4',
        'agent-system': '0.6.0',
        'op-cache': '{}',
        'needs-secret-service': 'false',
        'needs-ssh-key': 'false',
        yolo: 'false',
      }[name];
      writeFileSync(env.GITHUB_OUTPUT, '');
      const configured = {
        ...env,
        [key]: value,
        OPENAI_API_KEY: 'fake-test-key',
        ...(name === 'op-cache' ? { SETUP_AGENT_SYSTEM: '0.6.0' } : {}),
      };
      assert.equal(inputs(configured).status, 0, name);
      assert.equal(readFileSync(env.GITHUB_OUTPUT, 'utf8'), 'mode=setup\n');
      writeFileSync(env.GITHUB_OUTPUT, '');
      const conflict = inputs({ ...configured, SETUP_RUN: 'echo never' });
      assert.equal(conflict.status, 2);
      assert.match(conflict.stderr, /mutually exclusive/);
      assert.equal(readFileSync(env.GITHUB_OUTPUT, 'utf8'), '');
      assert.equal(existsSync(join(directory, 'state')), false);
    }
    writeFileSync(env.GITHUB_OUTPUT, '');
    assert.equal(inputs({ ...env, SETUP_RUN: 'echo first\necho second' }).status, 0);
    assert.equal(readFileSync(env.GITHUB_OUTPUT, 'utf8'), 'mode=run\n');
  }));

test('selectors distinguish exact versions, explicit paths and repository refs without guessing', () =>
  fixture((directory) => {
    assert.equal(selectAgentSystem('0.6.0-beta.1').mode, 'published');
    assert.equal(
      selectAgentSystem('github:tanaabased/openclaw-agent-system#main').mode,
      'repository',
    );
    for (const selector of [
      'latest',
      '^0.6.0',
      '0.6.0-01',
      'owner/repo',
      'github:owner/repo',
      'github:owner/repo#--upload-pack=bad',
      './missing.tgz',
    ]) {
      assert.throws(() => selectAgentSystem(selector, directory), undefined, selector);
    }
    writeFileSync(join(directory, 'plugin.tgz'), 'fixture');
    assert.equal(selectAgentSystem('./plugin.tgz', directory).mode, 'tarball');
    writeFileSync(
      join(directory, 'package.json'),
      JSON.stringify({
        name: '@tanaab/openclaw-agent-system',
        version: '0.6.0',
        packageManager: 'bun@1.4.2+sha512.example',
        scripts: { build: 'build' },
      }),
    );
    assert.equal(selectAgentSystem('.', directory).bunVersion, '1.4.2');
    writeFileSync(join(directory, '.bun-version'), '1.4.x');
    assert.equal(selectAgentSystem('.', directory).bunVersion, '1.4.x');
  }));

test('run mode provides helpers, executes multiline commands, preserves failure, and removes its script', () =>
  fixture((directory) => {
    const env = environment(directory);
    env.HARNESS_MODE = 'run';
    env.PATH = `${join(root, 'scripts')}:${process.env.PATH}`;
    env.SETUP_RUN = 'command -v openclaw-setup\nprintf "%s\\n" "$OPENCLAW_PROFILE"\nexit 23';
    const result = spawnSync('bash', ['-eo', 'pipefail', '-c', shellBlock('orchestrate')], {
      env,
      encoding: 'utf8',
    });
    assert.equal(result.status, 23, result.stderr);
    assert.match(result.stdout, /openclaw-setup\ncontract/);
    assert.equal(
      execFileSync('find', [directory, '-name', 'openclaw-run.*'], { encoding: 'utf8' }),
      '',
    );
  }));

test('profile setup onboards and exports the caller paths when exports are enabled', () =>
  fixture((directory) => {
    const env = environment(directory);
    mockOpenclaw(directory, env);
    env.SETUP_OPENCLAW_EXPORT_ENV = 'true';
    env.OPENCLAW_STATE_DIR = join(directory, 'custom');
    env.OPENCLAW_CONFIG_PATH = join(directory, 'custom.json');
    const result = spawnSync('bash', [join(root, 'scripts/openclaw-setup')], {
      env,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(existsSync(env.OPENCLAW_CONFIG_PATH));
    const lines = readFileSync(env.GITHUB_ENV, 'utf8').split('\n');
    for (const name of ['OPENCLAW_STATE_DIR', 'OPENCLAW_CONFIG_PATH']) {
      assert.ok(lines.includes(`${name}=${env[name]}`));
    }
  }));

test('workspace-only setup on the system Bash onboards the selected workspace', () =>
  fixture((directory) => {
    const env = environment(directory);
    delete env.OPENCLAW_PROFILE;
    env.EXPECT_DEFAULT = '1';
    mockOpenclaw(directory, env);
    env.SETUP_WORKSPACE = env.OPENCLAW_WORKSPACE;
    env.HARNESS_MODE = 'setup';
    env.PATH = `${join(root, 'scripts')}:${env.PATH}`;
    const result = spawnSync('/bin/bash', ['-c', shellBlock('orchestrate')], {
      env,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const calls = readFileSync(env.CALLS, 'utf8').trim().split('\n').map(JSON.parse);
    const onboard = calls.find((args) => args.includes('onboard'));
    assert.ok(onboard.includes('--workspace'));
    assert.equal(onboard[onboard.indexOf('--workspace') + 1], env.SETUP_WORKSPACE);
    assert.ok(existsSync(join(env.HOME, '.openclaw/openclaw.json')));
    assert.equal(existsSync(join(env.SETUP_OPENCLAW_STATE_DIR, 'openclaw')), false);
    assert.doesNotMatch(
      readFileSync(env.GITHUB_ENV, 'utf8'),
      /^OPENCLAW_(PROFILE|STATE_DIR|CONFIG_PATH)=/m,
    );
    const diagnostic = spawnSync('/bin/bash', [join(root, 'scripts/openclaw-diagnostics')], {
      env: { ...env, OPENCLAW_PROFILE: 'stale', OPENCLAW_STATE_DIR: '/stale' },
      encoding: 'utf8',
    });
    assert.equal(diagnostic.status, 0, diagnostic.stderr);
    assert.match(diagnostic.stderr, /configuration: valid/);
  }));

test('action setup emits boolean inputs as bare helper switches', () =>
  fixture((directory) => {
    const env = environment(directory);
    const bin = join(directory, 'bin');
    mkdirSync(bin);
    writeFileSync(
      join(bin, 'openclaw-setup'),
      '#!/usr/bin/env bash\nprintf \'%s\\n\' "$@" > "$CALLS"\n',
      { mode: 0o755 },
    );
    Object.assign(env, {
      CALLS: join(directory, 'calls'),
      HARNESS_MODE: 'setup',
      SETUP_NEEDS_SECRET_SERVICE: 'true',
      SETUP_NEEDS_SSH_KEY: 'true',
      SETUP_YOLO: 'true',
      PATH: `${bin}:${process.env.PATH}`,
    });
    const result = spawnSync('bash', ['-eo', 'pipefail', '-c', shellBlock('orchestrate')], {
      env,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readFileSync(env.CALLS, 'utf8').trim().split('\n'), [
      '--needs-secret-service',
      '--needs-ssh-key',
      '--yolo',
    ]);
  }));

test('action setup and direct helper use the same model, plugin, cache, SSH and policy contract', () =>
  fixture((directory) => {
    const env = environment(directory);
    mockOpenclaw(directory, env);
    writeFileSync(
      join(directory, 'bin/npm'),
      '#!/usr/bin/env node\nconsole.error("token=npm-probe-sentinel");process.exit(41);\n',
      { mode: 0o755 },
    );
    mkdirSync(join(directory, 'package'));
    writeFileSync(
      join(directory, 'package/package.json'),
      JSON.stringify({ name: '@tanaab/openclaw-agent-system', version: '0.6.0' }),
    );
    const artifact = join(directory, 'plugin.tgz');
    execFileSync('tar', ['-czf', artifact, '-C', directory, 'package']);
    Object.assign(env, {
      TEST_ARTIFACT: artifact,
      OPENAI_API_KEY: 'sentinel-credential-never-print',
      SETUP_MODEL: 'openai/gpt-5.4-nano',
      SETUP_AGENT_SYSTEM: artifact,
      SETUP_NEEDS_SSH_KEY: 'true',
      SETUP_YOLO: 'true',
      HARNESS_MODE: 'setup',
    });
    env.PATH = `${join(root, 'scripts')}:${env.PATH}`;
    const result = spawnSync('bash', ['-eo', 'pipefail', '-c', shellBlock('orchestrate')], {
      env,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const calls = readFileSync(env.CALLS, 'utf8');
    assert.match(result.stderr, /npm unavailable/);
    assert.ok(!result.stderr.includes('npm-probe-sentinel'));
    assert.equal(calls.split('\n').filter((line) => line.includes('"validate"')).length, 1);
    for (const expected of [
      'openai-api-key',
      'openai/gpt-5.4-nano',
      'codexDynamicToolsLoading',
      'npm-pack:',
      '--accept-capabilities',
      'allowConversationAccess',
      'opCache',
      'process-lifetime',
      'exec-policy',
      'yolo',
    ])
      assert.ok(calls.includes(expected), expected);
    assert.ok(
      !result.stdout.includes(env.OPENAI_API_KEY) && !result.stderr.includes(env.OPENAI_API_KEY),
    );
    const key = join(env.HOME, '.ssh/big-test-bucket-ssh');
    assert.equal(statSync(key).mode & 0o777, 0o600);
    assert.equal(statSync(`${key}.pub`).mode & 0o777, 0o644);
    const exported = readFileSync(env.GITHUB_ENV, 'utf8');
    assert.match(exported, /AGENT_SYSTEM_VERSION=0.6.0/);
    assert.match(exported, /OPENCLAW_PROFILE=contract/);
    assert.ok(!exported.includes('BEGIN OPENSSH') && !exported.includes(env.OPENAI_API_KEY));
    const again = spawnSync('bash', [join(root, 'scripts/openclaw-setup'), '--needs-ssh-key'], {
      env,
      encoding: 'utf8',
    });
    assert.notEqual(again.status, 0);
    assert.match(again.stderr, /already exists/);
    assert.ok(existsSync(key));
    const moved = spawnSync(
      'bash',
      [join(root, 'scripts/openclaw-setup'), '--workspace', join(directory, 'scenario-workspace')],
      { env, encoding: 'utf8' },
    );
    assert.equal(moved.status, 0, moved.stderr);
    const diagnostics = spawnSync('bash', [join(root, 'scripts/openclaw-diagnostics')], {
      env,
      encoding: 'utf8',
    });
    assert.equal(diagnostics.status, 0, diagnostics.stderr);
    assert.match(diagnostics.stderr, /configuration: valid/);
  }));

test('invalid helper flags fail before onboarding; failure diagnostics redact raw credentials', () =>
  fixture((directory) => {
    const env = environment(directory);
    mockOpenclaw(directory, env);
    for (const args of [
      ['--yolo', 'yes'],
      ['--agent-system', 'latest'],
      ['--op-cache', '{}'],
    ]) {
      const result = spawnSync('bash', [join(root, 'scripts/openclaw-setup'), ...args], {
        env,
        encoding: 'utf8',
      });
      assert.notEqual(result.status, 0);
      assert.equal(existsSync(env.CALLS), false);
      assert.equal(existsSync(join(directory, 'state')), false);
    }
    env.OPENAI_API_KEY = 'raw-credential-sentinel';
    env.FAIL_VALIDATE = 'true';
    const result = spawnSync('bash', [join(root, 'scripts/openclaw-setup'), '--debug'], {
      env,
      encoding: 'utf8',
    });
    assert.equal(result.status, 17);
    assert.match(result.stderr, /REDACTED/);
    assert.ok(!result.stderr.includes(env.OPENAI_API_KEY));
    const diagnostics = spawnSync(
      'bash',
      [join(root, 'scripts/openclaw-diagnostics'), '--exit-code', '23'],
      { env, encoding: 'utf8' },
    );
    assert.equal(diagnostics.status, 23, diagnostics.stderr);
    assert.match(diagnostics.stderr, /setup context: incomplete/);
    assert.match(diagnostics.stderr, /last completed stage: onboarding/);
    assert.match(diagnostics.stderr, /current stage: configuration-validation/);
    assert.ok(!diagnostics.stderr.includes(env.OPENAI_API_KEY));
  }));

test('diagnostics read missing setup without creating directories and preserve failure on context mismatch', () =>
  fixture((directory) => {
    const env = environment(directory);
    mockOpenclaw(directory, env);
    const run = () =>
      spawnSync(
        'bash',
        [join(root, 'scripts/openclaw-diagnostics'), '--profile', 'contract', '--exit-code', '23'],
        { env, encoding: 'utf8' },
      );
    const missing = run();
    assert.equal(missing.status, 23, missing.stderr);
    assert.match(missing.stderr, /configuration: unavailable/);
    assert.equal(existsSync(env.OPENCLAW_WORKSPACE), false);
    assert.equal(existsSync(env.SETUP_OPENCLAW_STATE_DIR), false);
    mkdirSync(env.OPENCLAW_WORKSPACE);
    mkdirSync(env.SETUP_OPENCLAW_STATE_DIR);
    writeFileSync(
      join(env.SETUP_OPENCLAW_STATE_DIR, 'context'),
      `profile=another\nworkspace=${env.OPENCLAW_WORKSPACE}\n`,
    );
    rmSync(env.CALLS);
    const mismatch = run();
    assert.equal(mismatch.status, 23, mismatch.stderr);
    assert.match(mismatch.stderr, /profile does not match/);
    assert.equal(existsSync(env.CALLS), false);
  }));

test('repository Bun selection preserves source failures and cleanup', () =>
  fixture((directory) => {
    const env = environment(directory);
    mkdirSync(join(directory, 'bin'));
    writeFileSync(join(directory, '.bun-version'), '1.3.14');
    const sourceManifest = {
      name: '@tanaab/openclaw-agent-system',
      version: '9.8.7',
      scripts: { build: 'build' },
    };
    writeFileSync(
      join(directory, 'bin/git'),
      `#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path'),args=process.argv.slice(2);
if (args.includes('checkout')) {
  fs.mkdirSync(path.join(args[1], '.git'));
  fs.writeFileSync(path.join(args[1], 'package.json'), ${JSON.stringify(JSON.stringify(sourceManifest))});
  fs.writeFileSync(path.join(args[1], 'bun.lock'), '');
  fs.writeFileSync(path.join(args[1], '.bun-version'), '1.4.2');
}
if(args.includes('describe')) console.log('v9.8.7-3-gabcd');
if(args.includes('rev-parse')) console.log('abcdefabcdefabcdefabcdefabcdefabcdefabcd');
`,
      { mode: 0o755 },
    );
    writeFileSync(
      join(directory, 'bin/bun'),
      `#!/usr/bin/env node
const args = process.argv.slice(2).join(' ');
if (args === '--version') console.log('1.4.3');
else if (args === process.env.FAIL_COMMAND) {
  console.error('token=dependency-sentinel');
  process.exit(29);
}
`,
      { mode: 0o755 },
    );
    writeFileSync(join(directory, 'bin/npm'), '#!/usr/bin/env node\nprocess.exit(41);\n', {
      mode: 0o755,
    });
    env.PATH = `${join(directory, 'bin')}:${env.PATH}`;
    const selection = join(directory, 'selection');
    const selector = 'github:example/plugin#main';
    const helper = (...args) =>
      spawnSync(
        process.execPath,
        [join(root, 'scripts/agent-system.mjs'), ...args, selector, selection],
        { env, encoding: 'utf8' },
      );
    for (const [command, stage, completed] of [
      ['install --frozen-lockfile --ignore-scripts', 'dependencies', 'source-resolution'],
      ['run build', 'build', 'dependencies'],
    ]) {
      env.FAIL_COMMAND = command;
      const prepared = helper('prepare');
      assert.equal(prepared.status, 0, prepared.stderr);
      assert.match(readFileSync(env.GITHUB_OUTPUT, 'utf8'), /^bun-version=1\.4\.2$/m);
      assert.equal(JSON.parse(readFileSync(selection)).version, '9.8.7-3-gabcd');
      const failed = helper('install');
      assert.equal(failed.status, 29, failed.stderr);
      assert.match(failed.stderr, /npm unavailable/);
      assert.ok(!failed.stderr.includes('dependency-sentinel'));
      assert.equal(helper('cleanup').status, 0);
      const saved = JSON.parse(
        readFileSync(join(env.SETUP_OPENCLAW_STATE_DIR, 'setup-progress.json')),
      );
      assert.equal(saved.requested, selector);
      assert.equal(
        saved.resolved,
        'github:example/plugin#abcdefabcdefabcdefabcdefabcdefabcdefabcd',
      );
      assert.equal(saved.completed, completed);
      assert.equal(saved.current, stage);
      assert.equal(existsSync(selection), false);
    }
  }));
test('action defaults report normal paths without creating or exporting OpenClaw state', () =>
  fixture((directory) => {
    const env = environment(directory);
    delete env.OPENCLAW_PROFILE;
    const result = spawnSync('bash', ['-eo', 'pipefail', '-c', shellBlock('context')], {
      env: { ...env, PROFILE_INPUT: '' },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const outputs = Object.fromEntries(
      readFileSync(env.GITHUB_OUTPUT, 'utf8')
        .trim()
        .split('\n')
        .map((line) => line.split(/=(.*)/s).slice(0, 2)),
    );
    assert.equal(outputs.profile, '');
    assert.ok(outputs['state-dir'].startsWith(directory));
    assert.equal(outputs['config-path'], join(env.HOME, '.openclaw/openclaw.json'));
    assert.equal(existsSync(join(env.HOME, '.openclaw')), false);
    const exported = readFileSync(env.GITHUB_ENV, 'utf8');
    assert.doesNotMatch(exported, /^OPENCLAW_(PROFILE|STATE_DIR|CONFIG_PATH)=/m);
    assert.match(exported, /DBUS_SESSION_BUS_ADDRESS=unix:path=/);
  }));

// Runtime inspection supplies readiness and the plugin-path output, not a schema audit.
test('runtime inspection requires loading and output path without internal layout assumptions', () => {
  const report = {
    plugin: { id: 'agent-system', enabled: true, status: 'loaded', version: '0.6.0' },
    install: { installPath: '/plugin' },
  };
  const inspect = (value) =>
    spawnSync(process.execPath, [join(root, 'scripts/verify-runtime.mjs'), '0.6.0'], {
      input: JSON.stringify(value),
      encoding: 'utf8',
    });
  const result = inspect(report);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '/plugin\n');
  for (const change of [
    { status: 'error' },
    { enabled: false },
    { version: '0.5.0' },
    { id: 'other' },
  ]) {
    assert.notEqual(inspect({ ...report, plugin: { ...report.plugin, ...change } }).status, 0);
  }
  assert.notEqual(inspect({ ...report, install: {} }).status, 0);
});
