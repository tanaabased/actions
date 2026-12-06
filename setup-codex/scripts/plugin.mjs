import { appendFileSync, mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runArtifactTask } from '../../.lib/agent-system/artifact.mjs';

await runArtifactTask({
  verbose: process.env.ACTION_DEBUG === 'true',
  async installPlugin({ artifact, command }) {
    const state = process.env.SETUP_CODEX_STATE_DIR;
    const extracted = mkdtempSync(join(state, 'source-'));
    await command('tar', ['-xzf', artifact, '-C', extracted]);
    const source = join(extracted, 'package');
    const catalog = join(state, 'marketplace', '.agents/plugins/marketplace.json');
    mkdirSync(join(state, 'marketplace'), { recursive: true, mode: 0o700 });
    await command(
      'codex-tools',
      ['install', source, '--marketplace', 'setup-codex', '--marketplace-path', catalog, '--json'],
      { capture: true },
    );
    // The installer can succeed without including a cache path in its receipt.
    const { cachePath } = JSON.parse(
      await command(
        'codex-tools',
        ['cache', 'check', '--repo-root', source, '--marketplace', 'setup-codex', '--json'],
        { capture: true },
      ),
    );
    if (!cachePath)
      throw new Error('Codex plugin installation did not return an installed cache path');
    if (process.env.AGENT_WORKSPACE) {
      const workspace = realpathSync(
        resolve(process.env.GITHUB_WORKSPACE, process.env.AGENT_WORKSPACE),
      );
      if (/[\r\n]/.test(workspace)) throw new Error('workspace must be a single-line path');
      const bin = join(state, 'bin');
      mkdirSync(bin, { recursive: true, mode: 0o700 });
      const bound = JSON.parse(
        await command(
          process.execPath,
          [
            join(cachePath, 'dist/codex/agent-system.cjs'),
            'binding',
            'bind',
            '--workspace',
            workspace,
            '--confirm',
            '--destination',
            bin,
            '--json',
          ],
          { capture: true },
        ),
      );
      if (bound.status !== 'bound' || bound.launcher?.code !== 'launcher-ready')
        throw new Error(
          'Agent System could not bind the workspace and install its launcher. Check its agent.yaml and launcher support.',
        );
      appendFileSync(process.env.GITHUB_PATH, bin + '\n');
      appendFileSync(process.env.GITHUB_OUTPUT, `workspace=${workspace}\n`);
    }
    return cachePath;
  },
});
