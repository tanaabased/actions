import { resolve } from 'node:path';
import { selectAgentSystem } from '../../../.lib/agent-system/selector.mjs';

export const setupInputs = [
  'profile',
  'workspace',
  'state-dir',
  'model',
  'agent-system',
  'needs-secret-service',
  'needs-ssh-key',
  'op-cache',
  'yolo',
];
export function validateSetup(values) {
  if (/[\r\n\0]/.test(process.env.DBUS_SESSION_BUS_ADDRESS || ''))
    throw new Error('D-Bus address must be a single-line value');
  for (const name of setupInputs) {
    if (/[\r\n\0]/.test(values[name] || '')) throw new Error(`${name} must be a single-line value`);
  }
  for (const name of ['needs-secret-service', 'needs-ssh-key', 'yolo']) {
    if (values[name] && !['true', 'false'].includes(values[name]))
      throw new Error(`${name} must be true or false`);
  }
  if (
    values.profile &&
    (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(values.profile) || values.profile === 'default')
  ) {
    throw new Error('profile must name an isolated non-default profile');
  }
  for (const name of ['workspace', 'state-dir']) {
    if (values[name] && (!values[name].startsWith('/') || resolve(values[name]) === '/'))
      throw new Error(`${name} must be an absolute non-root path`);
  }
  if (values.model && (!/^openai\/[^\s]+$/.test(values.model) || !process.env.OPENAI_API_KEY)) {
    throw new Error('model requires an openai/model reference and OPENAI_API_KEY');
  }
  if (values['op-cache']) {
    if (!values['agent-system']) throw new Error('op-cache requires agent-system');
    const cache = JSON.parse(values['op-cache']);
    if (!cache || Array.isArray(cache) || typeof cache !== 'object')
      throw new Error('op-cache must be a JSON object');
  }
  return selectAgentSystem(values['agent-system']);
}
