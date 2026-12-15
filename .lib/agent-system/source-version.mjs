import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { exactVersion } from './selector.mjs';

export async function sourceVersion({ path, version }, command) {
  // Ignore caller tags surrounding unpacked sources.
  if (!existsSync(join(path, '.git'))) {
    if (typeof version === 'string' && exactVersion.test(version)) return version;
    throw new Error('source without Git metadata requires exact package.json version');
  }
  const git = (...args) => command('git', ['-C', path, ...args], { capture: true });
  const description = await git(
    'describe',
    '--tags',
    '--always',
    '--abbrev=1',
    '--match=v[0-9]*.[0-9]*.[0-9]*',
  );
  const described = description.replace(/^v/, '');
  if (exactVersion.test(described)) return described;

  const sha = await git('rev-parse', '--short', 'HEAD');
  if (!/^[0-9a-f]+$/.test(sha)) throw new Error('cannot identify Agent System source commit');
  return `0.0.0-unreleased.g${sha}`;
}

export function stampManifests(directory, version) {
  const root = realpathSync(directory);
  for (const file of ['package.json', 'openclaw.plugin.json', '.codex-plugin/plugin.json']) {
    const path = join(root, file);
    if (file !== 'package.json' && !existsSync(path)) continue;
    if (realpathSync(path) !== path) throw new Error(`cannot stamp linked manifest: ${file}`);
    const manifest = JSON.parse(readFileSync(path, 'utf8'));
    manifest.version = version;
    writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
  }
}
