import { redactedLines } from '../../../.lib/agent-system/redact.mjs';

for await (const line of redactedLines(process.stdin)) {
  await new Promise((resolve) => process.stdout.write(`${line}\n`, () => resolve()));
}
