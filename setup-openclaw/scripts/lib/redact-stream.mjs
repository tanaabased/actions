import { redactedLines } from './redact.mjs';

const omitPayloads = process.argv.includes('--omit-payloads');
for await (const line of redactedLines(process.stdin, process.env, { omitPayloads })) {
  await new Promise((resolve) => process.stdout.write(`${line}\n`, () => resolve()));
}
