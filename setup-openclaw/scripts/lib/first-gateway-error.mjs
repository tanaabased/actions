import { redactedLines } from './redact.mjs';

const timestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;
const fieldPattern = /^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,63}$/;
const errorLevel = /^(?:error|fatal)$/i;
const failedEvent =
  /^(?:model request failed|tool_call_failed|tool call failed|(?:native |embedded )?(?:turn|run) failed)\b/i;
const completedEvent = /^(?:native |embedded )?(?:turn|run) (?:done|ended)\b/i;
const failedStatus = /^(?:error|failed|failure|fatal|timeout|timed-out|[45]\d\d)$/i;

function structuredRecord(line) {
  try {
    const row = JSON.parse(line);
    const head = row['0'];
    const metadata = typeof head === 'string' && head.startsWith('{') ? JSON.parse(head) : {};
    const detail = row['1'] && typeof row['1'] === 'object' ? row['1'] : row;
    const message = row.message ?? (typeof row['2'] === 'string' ? row['2'] : head);
    return {
      timestamp: row.time ?? row.timestamp ?? row._meta?.date,
      level: row.level ?? row._meta?.logLevelName,
      subsystem: detail.subsystem ?? metadata.subsystem ?? row.subsystem,
      event: detail.event ?? row.event ?? message,
      runId: detail.runId ?? row.runId,
      operation: detail.operation ?? detail.action,
      retrying: detail.retrying ?? detail.willRetry,
      status: detail.nativeError?.status ?? detail.status ?? detail.outcome,
      code: detail.nativeError?.code ?? detail.code,
    };
  } catch {
    return undefined;
  }
}

function textRecord(line) {
  const prefix = /^(?:(\S+) )?\[([a-zA-Z0-9_.:/-]+)\] (.*)$/.exec(line);
  if (!prefix) {
    const level = /^(error|fatal)\b/i.exec(line)?.[1];
    return level ? { level } : undefined;
  }
  const [, timestamp, subsystem, message] = prefix;
  // Match whole logfmt fields, never key-like text inside quoted payloads.
  const fields = new Map();
  const pairs = /(?:^|\s)([a-zA-Z]\w*)=(?:"((?:\\.|[^"\\])*)"|'([^']*)'|([^\s"']+))/g;
  const firstField = message.search(/(?:^|\s)[a-zA-Z]\w*=/);
  const event = (firstField < 0 ? message : message.slice(0, firstField)).trim();
  for (const [, key, double, single, bare] of message.matchAll(pairs)) {
    if (!fields.has(key)) fields.set(key, double ?? single ?? bare);
  }
  return {
    timestamp,
    subsystem,
    event,
    level: fields.get('level') ?? /^(error|fatal)\b/i.exec(event)?.[1],
    runId: fields.get('runId'),
    operation: fields.get('operation') ?? fields.get('action'),
    retrying: fields.get('retrying') ?? fields.get('willRetry'),
    status: fields.get('status') ?? fields.get('outcome'),
    code: fields.get('code'),
  };
}

function isTerminal({ event = '', subsystem = '', status = '', level = '', retrying }) {
  if (typeof event !== 'string' || retrying === true || retrying === 'true') return false;
  if (failedEvent.test(event)) return true;
  const failed = failedStatus.test(status) || errorLevel.test(level);
  return failed && (completedEvent.test(event) || subsystem === 'provider-error');
}

function describe(record) {
  const fields = [
    ['timestamp', record.timestamp, timestampPattern],
    ['subsystem', record.subsystem, fieldPattern],
    ['operation', record.operation, fieldPattern],
    ['status', record.status, fieldPattern],
    ['code', record.code, fieldPattern],
  ];
  const safe = fields
    .filter(
      ([, value, pattern]) => ['string', 'number'].includes(typeof value) && pattern.test(value),
    )
    .map(([key, value]) => key + '=' + value)
    .join(' ');
  return safe || 'no structured details available';
}

const runId = process.argv[2];
let firstError;
for await (const line of redactedLines(process.stdin)) {
  const record = line.startsWith('{') ? structuredRecord(line) : textRecord(line);
  if (!record) continue;
  const terminal = isTerminal(record);
  if (runId && record.runId === runId && terminal) {
    process.stdout.write('first terminal Gateway failure for run: ' + describe(record) + '\n');
    firstError = undefined;
    break;
  }
  if (!firstError && (terminal || errorLevel.test(record.level))) firstError = record;
  if (firstError && !runId) break;
}
if (firstError)
  process.stdout.write('first observed Gateway error: ' + describe(firstError) + '\n');
