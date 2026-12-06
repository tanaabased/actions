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

function isDiscoveryStep(step) {
  return /^(?:tanaabased\/actions\/test-discovery@.+|\.\/test-discovery)$/i.test(step?.uses);
}

function readWorkflowData() {
  const reads = new Map();
  return (path) => {
    if (!reads.has(path)) {
      // action inputs are strings, including unquoted numeric label colors
      reads.set(
        path,
        import('yaml').then(async ({ parse }) =>
          parse(await readFile(path, 'utf8'), { schema: 'failsafe' }),
        ),
      );
    }
    return reads.get(path);
  };
}

function inspectReusableWorkflows(root, read) {
  const inspected = new Map();

  async function mayHideDiscovery(uses, ancestors = new Set()) {
    // Only same-revision workflow files are available without fetching another ref.
    if (typeof uses !== 'string' || !/^\.\/\.github\/workflows\/[^/\\@]+\.ya?ml$/.test(uses)) {
      return true;
    }
    if (ancestors.has(uses)) return true;
    if (inspected.has(uses)) return inspected.get(uses);

    const result = await inspect(uses, new Set([...ancestors, uses]));
    inspected.set(uses, result);
    return result;
  }

  async function inspect(uses, ancestors) {
    const path = resolve(root, uses);
    let data;
    try {
      if ((await realpath(path)) !== path || !(await stat(path)).isFile()) return true;
      data = await read(path);
    } catch {
      return true;
    }

    const events = workflowEvents(data?.on);
    const jobs = data?.jobs;
    if (
      !events.includes('workflow_call') ||
      !jobs ||
      typeof jobs !== 'object' ||
      Array.isArray(jobs)
    ) {
      return true;
    }
    for (const definition of Object.values(jobs)) {
      if (definition?.uses !== undefined) {
        if (await mayHideDiscovery(definition.uses, ancestors)) return true;
      } else if (!Array.isArray(definition?.steps) || definition.steps.some(isDiscoveryStep)) {
        return true;
      }
    }
    return false;
  }

  return mayHideDiscovery;
}

function workflowEvents(on) {
  return typeof on === 'string' ? [on] : Array.isArray(on) ? on : Object.keys(on ?? {});
}

async function readWorkflow(root, path, { event, labeledPR, read, diagnostics, mayHideDiscovery }) {
  const workflow = relative(root, path).split(sep).join('/');
  try {
    const data = await read(path);
    const on = data?.on;
    const events = workflowEvents(on);
    if (event && !events.includes(event)) return;
    const types = [on?.pull_request?.types].flat();
    if (labeledPR && !types.includes('labeled')) return;
    const steps = [];
    for (const [job, definition] of Object.entries(data?.jobs ?? {})) {
      const uses = definition?.uses;
      if (labeledPR && uses !== undefined && (await mayHideDiscovery(uses))) {
        diagnostics.push({
          workflow,
          job,
          reason: 'reusable-workflow',
          ...(typeof uses === 'string' && { uses }),
        });
      }

      const jobSteps = definition?.steps ?? [];
      if (
        labeledPR &&
        definition?.strategy?.matrix !== undefined &&
        jobSteps.some(isDiscoveryStep)
      ) {
        diagnostics.push({ workflow, job, reason: 'matrix' });
      }
      for (const [index, step] of jobSteps.entries()) {
        if (!isDiscoveryStep(step)) continue;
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
  const diagnostics = [];
  const read = readWorkflowData();
  const scanOptions = {
    ...filter,
    read,
    diagnostics,
    mayHideDiscovery: inspectReusableWorkflows(root, read),
  };
  for (const path of paths) {
    const workflow = await readWorkflow(root, path, scanOptions);
    if (workflow) workflows.push(workflow);
  }
  return { root, workflows, diagnostics };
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
 * @typedef {object} WorkflowCoverageDiagnostic
 * @property {string} workflow Checkout-relative path of the workflow containing the job.
 * @property {string} job Workflow job ID.
 * @property {('matrix'|'reusable-workflow')} reason A direct discovery step runs under a matrix, or a reusable workflow contains or might contain discovery.
 * @property {string} [uses] Reusable workflow reference, when present.
 */

/**
 * @typedef {object} WorkflowTestReport
 * @property {DiscoveryWorkflow[]} workflows Matching workflows and their per-step label inventories. A dynamic color is omitted from group metadata.
 * @property {string[]} files Sorted unique paths matched by all literal patterns, including steps with a dynamic prefix.
 * @property {string[]} labels Distinct known label names across workflows, matched case-insensitively.
 * @property {WorkflowCoverageDiagnostic[]} diagnostics Jobs whose discovery coverage could not be established. Empty when no workflow coverage gaps were found.
 * @property {boolean} complete True when no coverage gaps or unresolved discovery inputs were found.
 */

/**
 * Collect candidate tests and labels at the local checkout revision from workflows
 * that explicitly subscribe to `pull_request.labeled`. Each direct discovery step
 * retains its inventory and any unresolved inputs. Branch and path filters and job
 * conditions are not evaluated.
 *
 * Check `complete` before treating an empty catalog as proof that no tests matched.
 * An incomplete catalog still includes known files and labels: see `diagnostics`
 * for workflow coverage gaps and each step's `unresolved` list for dynamic inputs.
 * The catalog does not expand matrices or inventory reusable workflows. It inspects
 * same-revision local reusable calls, including nested calls, to skip those with no
 * supported discovery steps. Other references are not fetched; uninspectable calls
 * are reported as coverage gaps.
 *
 * @param {object} [options]
 * @param {string} [options.path] One workflow file or directory. Defaults to the checkout's `.github/workflows`.
 * @param {string} [options.root] Checkout root. Auto-detected from an absolute path or the current directory.
 * @returns {Promise<WorkflowTestReport>} Candidate files, workflow inventories and completeness.
 * @example <caption>Find the label choices for a pull request</caption>
 * import { buildTestCatalog } from '@tanaab/actions/test-discovery';
 *
 * const { workflows, diagnostics, complete } = await buildTestCatalog();
 * if (!complete) console.warn('Test catalog is incomplete', diagnostics);
 * for (const { workflow, steps } of workflows) {
 *   for (const { inventory, unresolved } of steps) {
 *     console.log(workflow, inventory, unresolved);
 *   }
 * }
 */
export async function buildTestCatalog(options = {}) {
  const { root, workflows, diagnostics } = await scan(options, { labeledPR: true });
  const files = new Set();
  const labels = new Map();
  let complete = diagnostics.length === 0;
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
  return {
    workflows,
    files: [...files].sort(),
    labels: [...labels.values()].sort(),
    diagnostics,
    complete,
  };
}
