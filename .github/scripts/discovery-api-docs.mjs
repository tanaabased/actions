import { readFile, writeFile } from 'node:fs/promises';
import jsdoc2md from 'jsdoc-to-markdown';
import { format, resolveConfig } from 'prettier';

const output = 'test-discovery/API.md';
const data = [];
for (const module of ['workflows', 'discover']) {
  const source = await readFile(`test-discovery/scripts/${module}.mjs`, 'utf8');
  data.push(...(await jsdoc2md.getTemplateData({ source, 'no-cache': true })));
}
const reference = await jsdoc2md.render({
  data,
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
