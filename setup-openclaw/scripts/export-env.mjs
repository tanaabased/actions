import { appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { resolveExports } from '../lib/export-env.mjs';

try {
  const env = { ...process.env };
  const names = new Set(env.EXPORT_NAMES.split(' '));
  if (env.PROFILE_INPUT) {
    env.OPENCLAW_PROFILE = env.PROFILE_INPUT;
    env.OPENCLAW_STATE_DIR ||= process.argv[2];
    // Named profiles already expose these two selectors even for selective exports.
    names.add('OPENCLAW_STATE_DIR');
    names.add('OPENCLAW_CONFIG_PATH');
  } else {
    delete env.OPENCLAW_PROFILE;
  }
  const paths = resolveExports(names, env, () => {
    const fromInstall = createRequire(join(env.INSTALL_ROOT, 'node_modules/openclaw/package.json'));
    return fromInstall('openclaw/plugin-sdk/state-paths');
  });
  for (const [name, value] of Object.entries(paths)) {
    appendFileSync(env.GITHUB_ENV, `${name}=${value}\n`);
  }
  process.stdout.write(paths.OPENCLAW_CONFIG_PATH || process.argv[3]);
} catch (error) {
  process.stderr.write(`error: ${error.message}\n`);
  process.exitCode = 2;
}
