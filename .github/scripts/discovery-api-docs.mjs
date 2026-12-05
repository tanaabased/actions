import { readFile, writeFile } from 'node:fs/promises';
import jsdoc2md from 'jsdoc-to-markdown';
import { format, resolveConfig } from 'prettier';

const output = 'test-discovery/API.md';
const reference = await jsdoc2md.render({
  source: await readFile('test-discovery/scripts/discover.mjs', 'utf8'),
  template: '{{#*inline "scope"}}{{/inline}}{{>main}}',
  'global-index-format': 'none',
  'example-lang': 'js',
  'no-cache': true,
});
const markdown = await format('# Test discovery API\n\n' + reference, {
  ...(await resolveConfig(output)),
  filepath: output,
});

if (process.argv.includes('--check')) {
  if (markdown !== (await readFile(output, 'utf8'))) {
    throw new Error('Run bun run docs:api to refresh test-discovery/API.md');
  }
} else {
  await writeFile(output, markdown);
}
