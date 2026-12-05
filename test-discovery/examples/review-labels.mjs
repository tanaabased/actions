// pass test paths relative to the checkout root, or omit them to list all labels
// node examples/review-labels.mjs test/api/login.spec.js
import { buildTestCatalog } from '@tanaab/actions/test-discovery';

const paths = new Set(process.argv.slice(2));
const catalog = await buildTestCatalog({ event: 'pull_request' });
const matches = new Set();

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
