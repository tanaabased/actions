import { appendFile, readFile } from 'node:fs/promises';
import { discoverTests, doneGroupId } from '../lib/discover.mjs';

try {
  const {
    GITHUB_WORKSPACE: root,
    GITHUB_OUTPUT: output,
    GITHUB_EVENT_PATH: eventPath,
    PATTERNS: patterns,
    PREFIX: prefix = 'ci:',
    COLOR: color,
  } = process.env;
  const event = JSON.parse(await readFile(eventPath, 'utf8'));
  const labels = (event.pull_request?.labels ?? []).map(({ name }) => name.toLowerCase());
  const doneLabel = prefix.toLowerCase() + doneGroupId;
  const ready =
    labels.includes(doneLabel) &&
    (event.action === 'synchronize' ||
      (event.action === 'labeled' && event.label?.name?.toLowerCase() === doneLabel));
  const { inventory, groups, files, matrix, fileCount, groupCount } = await discoverTests({
    root,
    patterns,
    prefix,
    color,
    labels: ready ? labels : [],
  });
  const outputs = {
    inventory,
    groups,
    files,
    matrix,
    'file-count': fileCount,
    'group-count': groupCount,
  };
  await appendFile(
    output,
    Object.entries(outputs)
      .map(([key, value]) => key + '=' + JSON.stringify(value) + '\n')
      .join(''),
  );
  if (process.env.ACTION_DEBUG === 'true')
    process.stdout.write(
      `Selected ${groupCount} of ${inventory.length} groups (${fileCount} files).\n`,
    );
} catch (error) {
  process.stderr.write(`Test discovery failed: ${error.message}\n`);
  process.exitCode = 1;
}
