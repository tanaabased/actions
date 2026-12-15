import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import { resolveRuntime } from '../resolve-runtime.mjs';

const publishedName = '@tanaab/openclaw-agent-system';
export const packageNames = [publishedName, '@tanaab/agent-system'];

export const exactVersion =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export function selectAgentSystem(
  selector,
  directory = process.env.GITHUB_WORKSPACE || process.cwd(),
) {
  if (!selector) return { mode: 'none' };
  if (/[\r\n\0]/.test(selector)) throw new Error('agent-system must be a single-line selector');
  if (exactVersion.test(selector))
    return {
      mode: 'published',
      version: selector,
      name: publishedName,
      source: `npm:${publishedName}@${selector}`,
    };
  const repository = /^github:([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)#([^\s~^:?*[\\]+)$/.exec(selector);
  if (repository) {
    if (repository[2].startsWith('-') || repository[2].includes('..'))
      throw new Error('invalid Agent System repository ref');
    return { mode: 'repository', repository: repository[1], ref: repository[2] };
  }
  if (!/^(?:file:|\/|\.\.?\/)/.test(selector) && selector !== '.') {
    throw new Error(
      'agent-system must be an exact version, explicit local path, or github:owner/repo#ref',
    );
  }
  const suppliedPath = selector.replace(/^file:/, '');
  if (!suppliedPath || !existsSync(resolve(directory, suppliedPath)))
    throw new Error('Agent System local path does not exist');
  const path = realpathSync(resolve(directory, suppliedPath));
  if (/[\r\n\0]/.test(path))
    throw new Error('resolved Agent System path must be a single-line value');
  if (statSync(path).isDirectory()) {
    const manifest = JSON.parse(readFileSync(resolve(path, 'package.json'), 'utf8'));
    if (!packageNames.includes(manifest.name))
      throw new Error(`source package must be ${packageNames.join(' or ')}`);
    if (typeof manifest.scripts?.build !== 'string' || !manifest.scripts.build.trim())
      throw new Error('source requires scripts.build');
    return {
      mode: 'source',
      path,
      source: path,
      name: manifest.name,
      version: manifest.version,
      bunVersion: resolveRuntime('bun', 'auto', path).version,
    };
  }
  if (!statSync(path).isFile() || !path.endsWith('.tgz'))
    throw new Error('local Agent System file must be an npm .tgz tarball');
  return { mode: 'tarball', path, source: path };
}
