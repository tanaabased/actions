import { readdir } from 'node:fs/promises';
import { join, posix } from 'node:path';

function parsePatterns(patterns) {
  const include = [];
  const exclude = [];
  for (const line of patterns
    .split(/\r?\n/)
    .map((value) => value.trim())
    .filter(Boolean)) {
    const negative = line.startsWith('!');
    const pattern = (negative ? line.slice(1) : line).replace(/^\.\//, '');
    if (
      !pattern ||
      /^(\/|[a-z]:)/i.test(pattern) ||
      pattern.includes('\\') ||
      pattern.split('/').includes('..')
    ) {
      throw new Error('patterns must be repository-relative globs using forward slashes');
    }
    (negative ? exclude : include).push(pattern);
  }
  if (!include.length) throw new Error('patterns must contain an include glob');
  return { include, exclude };
}

// Walk real directories only. Literal directory prefixes avoid scanning unrelated projects.
async function findFiles(root, include, exclude) {
  const files = [];
  const prefixes = include.map((pattern) => {
    const parts = pattern.split('/').slice(0, -1);
    const magic = parts.findIndex((part) => /[^\w. -]/u.test(part));
    return (magic < 0 ? parts : parts.slice(0, magic)).join('/');
  });
  async function visit(directory) {
    for (const entry of await readdir(join(root, directory), { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const path = posix.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (
          prefixes.some(
            (prefix) =>
              !prefix ||
              prefix === path ||
              prefix.startsWith(path + '/') ||
              path.startsWith(prefix + '/'),
          )
        ) {
          await visit(path);
        }
      } else if (
        entry.isFile() &&
        include.some((glob) => posix.matchesGlob(path, glob)) &&
        !exclude.some((glob) => posix.matchesGlob(path, glob))
      ) {
        files.push(path);
      }
    }
  }
  await visit('');
  return files.sort();
}

export async function discoverTests({ root, patterns, labels = [], prefix = 'ci:', color }) {
  const { include, exclude } = parsePatterns(patterns);
  if (!prefix.trim() || /[\r\n]/u.test(prefix))
    throw new Error('prefix must be a nonempty single-line string');
  if (color && !/^[a-f\d]{6}$/iu.test(color))
    throw new Error('color must be six hexadecimal digits');
  const selectedLabels = new Set(labels.map((label) => label.toLowerCase()));
  const byLabel = new Map();
  for (const file of await findFiles(root, include, exclude)) {
    const directory = posix.dirname(file);
    const id = directory === '.' ? 'root' : posix.basename(directory);
    const label = prefix + id;
    const key = label.toLowerCase();
    if (key === 'ci:discovery-done')
      throw new Error('a discovered group uses the reserved ci:discovery-done label');
    const group = byLabel.get(key);
    if (group && group.directory !== directory) {
      throw new Error(
        `ambiguous group label ${JSON.stringify(label)} for ${JSON.stringify(group.directory)} and ${JSON.stringify(directory)}`,
      );
    }
    if (group) group.files.push(file);
    else byLabel.set(key, { id, label, directory, ...(color ? { color } : {}), files: [file] });
  }
  const inventory = [...byLabel.keys()].sort().map((key) => byLabel.get(key));
  const groups = inventory.filter(({ label }) => selectedLabels.has(label.toLowerCase()));
  const files = groups.flatMap((group) => group.files).sort();
  return {
    inventory,
    groups,
    files,
    matrix: { include: groups },
    fileCount: files.length,
    groupCount: groups.length,
  };
}
