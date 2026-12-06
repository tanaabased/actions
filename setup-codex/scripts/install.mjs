import { appendFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { command, report } from '../../.lib/agent-system/command.mjs';
import { resolvePackageSpec } from '../../.lib/resolve-package.mjs';

const env = process.env;
try {
  if (!['true', 'false'].includes(env.NEEDS_SECRET_SERVICE))
    throw new Error('needs-secret-service must be true or false');
  if (
    env.STATE_DIR &&
    (!isAbsolute(env.STATE_DIR) || resolve(env.STATE_DIR) === '/' || /[\r\n]/.test(env.STATE_DIR))
  )
    throw new Error('state-dir must be an absolute non-root single-line path');
  const spec = resolvePackageSpec(
    '@openai/codex',
    env.VERSION_SPEC,
    env.PACKAGE_JSON && resolve(env.GITHUB_WORKSPACE, env.PACKAGE_JSON),
    env.PACKAGE_FIELD,
  );
  const state = env.STATE_DIR
    ? resolve(env.STATE_DIR)
    : mkdtempSync(join(env.RUNNER_TEMP, 'setup-codex-'));
  const home = join(state, 'codex');
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const prefix = join(state, 'tools');
  const packages = ['@openai/codex@' + spec];
  if (env.AGENT_SYSTEM) packages.push('@tanaab/codex-tools@1.1.0');
  const verbose = env.ACTION_DEBUG === 'true';
  await command(
    'npm',
    [
      'install',
      '--prefix',
      prefix,
      '--no-save',
      '--no-package-lock',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--loglevel',
      verbose ? 'verbose' : 'error',
      ...packages,
    ],
    { verbose },
  );
  const modules = join(prefix, 'node_modules');
  const version = JSON.parse(
    readFileSync(join(modules, '@openai/codex/package.json'), 'utf8'),
  ).version;
  const bin = join(modules, '.bin');
  appendFileSync(env.GITHUB_PATH, bin + '\n');
  appendFileSync(
    env.GITHUB_ENV,
    `CODEX_HOME=${home}\nCODEX_TOOLS_CODEX_HOME=${home}\nSETUP_CODEX_STATE_DIR=${state}\n`,
  );
  appendFileSync(
    env.GITHUB_OUTPUT,
    `version=${version}\nexecutable-path=${bin}/codex\nstate-dir=${state}\ncodex-home=${home}\n`,
  );
} catch (error) {
  report(error.message);
  process.exitCode = error.exitCode || 1;
}
