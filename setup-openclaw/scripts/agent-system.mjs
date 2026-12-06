import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runArtifactTask } from '../../.lib/agent-system/artifact.mjs';
import { progress } from './lib/setup-progress.mjs';

await runArtifactTask({
  verbose: process.env.SETUP_OPENCLAW_DEBUG === 'true',
  progress,
  async installPlugin({ artifact, manifest, command, stage }) {
    const profile = process.env.OPENCLAW_PROFILE;
    const openclaw = (args, options) =>
      command('openclaw', profile ? ['--profile', profile, ...args] : args, options);
    await stage('plugin-installation', () =>
      openclaw(['plugins', 'install', `npm-pack:${artifact}`, '--force', '--accept-capabilities']),
    );
    progress('start', 'plugin-configuration');
    await openclaw(['plugins', 'enable', 'agent-system']);
    await openclaw([
      'config',
      'set',
      'plugins.entries.agent-system.hooks.allowConversationAccess',
      'true',
    ]);
    await openclaw([
      'config',
      'set',
      'plugins.entries.agent-system.config.opCache',
      process.env.SETUP_OP_CACHE || '{"mode":"process-lifetime","maxEntries":128}',
      '--strict-json',
    ]);
    progress('complete', 'plugin-configuration');
    // Installation does not establish runtime loading; inspect it and obtain the output path.
    return stage('runtime-verification', async () =>
      command(
        process.execPath,
        [join(dirname(fileURLToPath(import.meta.url)), 'verify-runtime.mjs'), manifest.version],
        {
          capture: true,
          input: await openclaw(['plugins', 'inspect', 'agent-system', '--runtime', '--json'], {
            capture: true,
          }),
        },
      ),
    );
  },
});
