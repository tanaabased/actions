import { statSync } from 'node:fs';
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { discoverTests, findFiles } from './discover.mjs';

async function checkoutRoot(start) {
  let directory = (await stat(start)).isDirectory() ? start : dirname(start);
  while (true) {
    // linked worktrees have a .git file instead of a directory
    if (statSync(join(directory, '.git'), { throwIfNoEntry: false })) return directory;
    const parent = dirname(directory);
    if (parent === directory) throw new Error('No Git checkout found. Supply root explicitly.');
    directory = parent;
  }
}

async function workflowPaths({ root, path }) {
  const absolute = path && isAbsolute(path) ? await realpath(path) : undefined;
  root = root
    ? await realpath(root)
    : await checkoutRoot(absolute ?? (await realpath(process.cwd())));
  const target = absolute ?? resolve(root, path ?? '.github/workflows');
  const defaultDirectory = !path || target === root;
  const location = defaultDirectory ? join(root, '.github', 'workflows') : target;
  const info = statSync(location, { throwIfNoEntry: !defaultDirectory });
  if (!info) return { root, paths: [] };
  if (info.isFile()) return { root, paths: [location] };
  const entries = await readdir(location, { withFileTypes: true });
  return {
    root,
    paths: entries
      .filter((entry) => entry.isFile() && /\.ya?ml$/i.test(entry.name))
      .map((entry) => join(location, entry.name))
      .sort(),
  };
}

async function readWorkflow(root, path, { event, labeledPR }) {
  // the filesystem discovery API and the composite action do not need a YAML parser
  const { parse } = await import('yaml');
  const workflow = relative(root, path).split(sep).join('/');
  try {
    // action inputs are strings, including unquoted numeric label colors
    const data = parse(await readFile(path, 'utf8'), { schema: 'failsafe' });
    const on = data?.on;
    const events = typeof on === 'string' ? [on] : Array.isArray(on) ? on : Object.keys(on ?? {});
    if (event && !events.includes(event)) return;
    const types = [on?.pull_request?.types].flat();
    if (labeledPR && !types.includes('labeled')) return;
    const steps = [];
    for (const [job, definition] of Object.entries(data?.jobs ?? {})) {
      for (const [index, step] of (definition?.steps ?? []).entries()) {
        if (!/^(?:tanaabased\/actions\/test-discovery@.+|\.\/test-discovery)$/i.test(step?.uses))
          continue;
        const { patterns, prefix = 'ci:', color } = step.with ?? {};
        const inputs = { patterns, prefix, ...(color ? { color } : {}) };
        if (typeof patterns !== 'string' || !patterns.trim()) {
          throw new Error(`job ${job}, step ${index + 1}: missing patterns`);
        }
        const unresolved = Object.keys(inputs).filter((key) => inputs[key].includes('${{'));
        steps.push({ job, index, ...(step.id ? { id: step.id } : {}), ...inputs, unresolved });
      }
    }
    if (steps.length) {
      return {
        workflow,
        events,
        steps,
        ...(labeledPR && { rerunsOnPush: types.includes('synchronize') }),
      };
    }
  } catch (error) {
    throw new Error(`${workflow}: ${error.message}`, { cause: error });
  }
}

async function scan(options, filter) {
  const { root, paths } = await workflowPaths(options);
  const workflows = [];
  for (const path of paths) {
    const workflow = await readWorkflow(root, path, filter);
    if (workflow) workflows.push(workflow);
  }
  return { root, workflows };
}

/**
 * @typedef {object} WorkflowDiscoveryStep
 * @property {string} job Workflow job ID.
 * @property {number} index Zero-based position in the job's steps.
 * @property {string} [id] Caller-assigned step ID.
 * @property {string} patterns Configured test globs or an Actions expression.
 * @property {string} prefix Effective label prefix or an Actions expression.
 * @property {string} [color] Configured label color or an Actions expression.
 * @property {string[]} unresolved Input names that require runtime context.
 * @property {(DiscoveryGroup[]|null)} [inventory] Added by `buildTestCatalog()`. Null when a dynamic pattern or prefix prevents assigning files to labels.
 */

/**
 * @typedef {object} DiscoveryWorkflow
 * @property {string} workflow Checkout-relative workflow path.
 * @property {string[]} events Declared event names.
 * @property {boolean} [rerunsOnPush] Included by `buildTestCatalog()`. True when the workflow also subscribes to `pull_request.synchronize`.
 * @property {WorkflowDiscoveryStep[]} steps Direct invocations of the discovery action.
 */

/**
 * Read discovery settings without scanning for tests. With no arguments, search
 * the current checkout's `.github/workflows` directory. Recognizes direct calls
 * to `tanaabased/actions/test-discovery@ref` and the local `./test-discovery` step.
 * Event filtering matches declared trigger names. Branch filters, job conditions,
 * matrix expansion and indirect calls through reusable workflows are outside this lookup.
 *
 * @param {object} [options]
 * @param {string} [options.path] One workflow file or a directory of workflow YAML files. Relative paths start at the checkout root. An absolute path selects its own checkout.
 * @param {string} [options.root] Explicit checkout root, including a directory without Git metadata.
 * @param {string} [options.event] Declared event name, such as `pull_request`, `push`, or `workflow_dispatch`.
 * @returns {Promise<DiscoveryWorkflow[]>} Matching workflows in path order, with discovery steps in declaration order.
 * @example <caption>Find workflows that declare discovery on pushes</caption>
 * import { listTestWorkflows } from '@tanaab/actions/test-discovery';
 *
 * const workflows = await listTestWorkflows({ event: 'push' });
 */
export async function listTestWorkflows(options = {}) {
  return (await scan(options, { event: options.event })).workflows;
}

/**
 * @typedef {object} WorkflowTestReport
 * @property {DiscoveryWorkflow[]} workflows Matching workflows and their per-step label inventories. A dynamic color is omitted from group metadata.
 * @property {string[]} files Sorted unique paths matched by all literal patterns, including steps with a dynamic prefix.
 * @property {string[]} labels Distinct known label names across workflows, matched case-insensitively.
 * @property {boolean} complete True when all discovery inputs could be read literally.
 */

/**
 * Collect candidate tests and labels at the local checkout revision from workflows
 * that explicitly subscribe to `pull_request.labeled` and directly use test-discovery.
 * Branch and path filters and job conditions are not evaluated.
 * Each step retains its own inventory so callers can trace a
 * label to every workflow it affects. An empty inventory means zero matching
 * files. An unresolved step keeps its original expressions for the caller.
 *
 * @param {object} [options]
 * @param {string} [options.path] One workflow file or directory. Defaults to the checkout's `.github/workflows`.
 * @param {string} [options.root] Checkout root. Auto-detected from an absolute path or the current directory.
 * @returns {Promise<WorkflowTestReport>} Candidate files, workflow inventories and completeness.
 * @example <caption>Find the label choices for a pull request</caption>
 * import { buildTestCatalog } from '@tanaab/actions/test-discovery';
 *
 * const { workflows, files, complete } = await buildTestCatalog();
 * for (const { workflow, steps } of workflows) {
 *   for (const { inventory, unresolved } of steps) {
 *     console.log(workflow, inventory, unresolved);
 *   }
 * }
 */
export async function buildTestCatalog(options = {}) {
  const { root, workflows } = await scan(options, { labeledPR: true });
  const files = new Set();
  const labels = new Map();
  let complete = true;
  for (const { workflow, steps } of workflows) {
    for (const step of steps) {
      if (step.unresolved.length) complete = false;
      try {
        if (step.unresolved.includes('patterns') || step.unresolved.includes('prefix')) {
          step.inventory = null;
          if (!step.unresolved.includes('patterns')) {
            for (const file of await findFiles(root, step.patterns)) files.add(file);
          }
          continue;
        }
        const result = await discoverTests({
          root,
          patterns: step.patterns,
          prefix: step.prefix,
          color: step.unresolved.includes('color') ? undefined : step.color,
        });
        step.inventory = result.inventory;
        for (const group of step.inventory) {
          labels.set(group.label.toLowerCase(), group.label);
          for (const file of group.files) files.add(file);
        }
      } catch (error) {
        throw new Error(
          `${workflow}, job ${step.job}, step ${step.id ?? step.index + 1}: ${error.message}`,
          { cause: error },
        );
      }
    }
  }
  return { workflows, files: [...files].sort(), labels: [...labels.values()].sort(), complete };
}
