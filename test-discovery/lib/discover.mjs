import { readdir } from 'node:fs/promises';
import { join, posix } from 'node:path';

export const doneGroupId = 'discovery-done';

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
export async function findFiles(root, patterns) {
  const { include, exclude } = parsePatterns(patterns);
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

/**
 * @typedef {object} DiscoveryGroup
 * @property {string} id Basename of the immediate parent directory, or `root` for root-level files.
 * @property {string} label Prefix followed by the group ID.
 * @property {string} directory Path relative to the checkout, or `.` for its root.
 * @property {string[]} files Sorted checkout-relative paths using forward slashes.
 * @property {string} [color] Label color when supplied by the caller.
 */

/**
 * @typedef {object} DiscoveryResult
 * @property {DiscoveryGroup[]} inventory All matching groups, sorted by case-insensitive label.
 * @property {DiscoveryGroup[]} groups Inventory entries selected by the supplied labels.
 * @property {string[]} files Sorted paths across the selected groups.
 * @property {{include: DiscoveryGroup[]}} matrix GitHub Actions matrix. Its `include` array contains the selected groups.
 * @property {number} fileCount Number of selected files.
 * @property {number} groupCount Number of selected groups.
 */

/**
 * Discover test groups in a local checkout. Omit labels to list the available groups.
 * Supply a label snapshot to select files. No GitHub credentials are required.
 * Directories with matching files must have distinct group labels, including when
 * compared case-insensitively. The group ID `discovery-done` is reserved for every prefix.
 * Direct API calls resolve the supplied labels immediately, including before a reviewer finalizes a PR selection.
 *
 * @param {object} options
 * @param {string} options.root Checkout directory to scan.
 * @param {string} options.patterns One checkout-relative glob per line. Prefix exclusions with `!`.
 * @param {string[]} [options.labels=[]] Label names to select, matched case-insensitively.
 * @param {string} [options.prefix=ci:] Prefix for group labels.
 * @param {string} [options.color] Six hexadecimal digits without a leading `#`.
 * @returns {Promise<DiscoveryResult>} Inventory and selection from the same checkout.
 * @example <caption>List the labels a reviewer can choose</caption>
 * import { discoverTests } from '@tanaab/actions/test-discovery';
 *
 * const { inventory } = await discoverTests({
 *   root: process.cwd(),
 *   patterns: 'test/{api,ui}/*.spec.js',
 * });
 * const labels = inventory.map(group => group.label);
 * // with specs in test/api and test/ui, labels is ['ci:api', 'ci:ui']
 *
 * @example <caption>Get the files selected for a pull request</caption>
 * import { discoverTests } from '@tanaab/actions/test-discovery';
 *
 * const { files } = await discoverTests({
 *   root: process.cwd(),
 *   patterns: 'test/{api,ui}/*.spec.js',
 *   labels: ['ci:api'],
 * });
 * // with one API spec, files is ['test/api/login.spec.js']
 */
export async function discoverTests({ root, patterns, labels = [], prefix = 'ci:', color }) {
  if (!prefix.trim() || /[\r\n]/u.test(prefix))
    throw new Error('prefix must be a nonempty single-line string');
  if (color && !/^[a-f\d]{6}$/iu.test(color))
    throw new Error('color must be six hexadecimal digits');
  const selectedLabels = new Set(labels.map((label) => label.toLowerCase()));
  const byLabel = new Map();
  for (const file of await findFiles(root, patterns)) {
    const directory = posix.dirname(file);
    const id = directory === '.' ? 'root' : posix.basename(directory);
    const label = prefix + id;
    const key = label.toLowerCase();
    if (id.toLowerCase() === doneGroupId)
      throw new Error(`a discovered group uses the reserved ${label} label`);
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
