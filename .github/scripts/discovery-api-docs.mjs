import { readFile, writeFile } from 'node:fs/promises';
import jsdoc2md from 'jsdoc-to-markdown';
import { format, resolveConfig } from 'prettier';

const output = 'test-discovery/API.md';
const reference = await jsdoc2md.render({
  source: await readFile('test-discovery/scripts/discover.mjs', 'utf8'),
  template: await readFile('.github/scripts/discovery-api-docs.hbs', 'utf8'),
  'example-lang': 'js',
  'no-cache': true,
});
const markdown = await format(reference, {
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
