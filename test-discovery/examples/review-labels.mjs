// pass test paths relative to the checkout root, or omit them to list all labels
// node examples/review-labels.mjs test/api/login.spec.js
import { buildTestCatalog } from '@tanaab/actions/test-discovery';

const paths = new Set(process.argv.slice(2));
const catalog = await buildTestCatalog();
const matches = new Set();

for (const { workflow, job, reason, uses } of catalog.diagnostics) {
  const detail =
    reason === 'matrix'
      ? 'discovery matrix not expanded'
      : `reusable workflow may hide discovery${uses ? `: ${uses}` : ''}`;
  process.stderr.write(`${workflow} (${job}): ${detail}\n`);
}

for (const { workflow, steps } of catalog.workflows) {
  for (const { job, inventory, unresolved } of steps) {
    if (unresolved.length) {
      process.stderr.write(
        `${workflow} (${job}): runtime context needed for ${unresolved.join(', ')}\n`,
      );
    }
    for (const group of inventory ?? []) {
      if (group.files.some((file) => paths.has(file))) matches.add(group.label.toLowerCase());
    }
  }
}

const labels = paths.size
  ? catalog.labels.filter((label) => matches.has(label.toLowerCase()))
  : catalog.labels;
process.stdout.write(JSON.stringify(labels, null, 2) + '\n');
