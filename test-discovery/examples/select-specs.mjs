// from the checkout root, preview the Mocha spec paths for the supplied labels:
// node examples/select-specs.mjs ci:api
import { discoverTests } from '@tanaab/actions/test-discovery';

const { files } = await discoverTests({
  root: process.cwd(),
  patterns: 'test/**/*.spec.js',
  labels: process.argv.slice(2),
});

process.stdout.write(JSON.stringify(files, null, 2) + '\n');
