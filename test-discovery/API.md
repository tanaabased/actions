# Test discovery API

Use `@tanaab/actions/test-discovery` with Node.js 24.8 or later. For the workflow action, see the [usage example](README.md#usage).

## `listTestWorkflows(options)`

Read discovery settings without scanning for tests. With no arguments, search
the current checkout's `.github/workflows` directory. Recognizes direct calls
to `tanaabased/actions/test-discovery@ref` and the local `./test-discovery` step.
Event filtering matches declared trigger names. Branch filters, job conditions,
matrix expansion and indirect calls through reusable workflows are outside this lookup.

### Find workflows that declare discovery on pushes

```js
import { listTestWorkflows } from '@tanaab/actions/test-discovery';

const workflows = await listTestWorkflows({ event: 'push' });
```

### Options

| Param           | Type                | Description                                                                                                                                    |
| --------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| [options]       | <code>object</code> |                                                                                                                                                |
| [options.path]  | <code>string</code> | One workflow file or a directory of workflow YAML files. Relative paths start at the checkout root. An absolute path selects its own checkout. |
| [options.root]  | <code>string</code> | Explicit checkout root, including a directory without Git metadata.                                                                            |
| [options.event] | <code>string</code> | Declared event name, such as `pull_request`, `push`, or `workflow_dispatch`.                                                                   |

**Returns**: <code>Promise.&lt;Array.&lt;DiscoveryWorkflow&gt;&gt;</code> - Matching workflows in path order, with discovery steps in declaration order.

## `buildTestCatalog(options)`

Collect candidate tests and labels at the local checkout revision from workflows
that explicitly subscribe to `pull_request.labeled`. Each direct discovery step
retains its inventory and any unresolved inputs. Branch and path filters and job
conditions are not evaluated.

Check `complete` before treating an empty catalog as proof that no tests matched.
An incomplete catalog still includes known files and labels: see `diagnostics`
for workflow coverage gaps and each step's `unresolved` list for dynamic inputs.
The catalog does not expand matrices or inventory reusable workflows. It inspects
same-revision local reusable calls, including nested calls, to skip those with no
supported discovery steps. Other references are not fetched; uninspectable calls
are reported as coverage gaps.

### Find the label choices for a pull request

```js
import { buildTestCatalog } from '@tanaab/actions/test-discovery';

const { workflows, diagnostics, complete } = await buildTestCatalog();
if (!complete) console.warn('Test catalog is incomplete', diagnostics);
for (const { workflow, steps } of workflows) {
  for (const { inventory, unresolved } of steps) {
    console.log(workflow, inventory, unresolved);
  }
}
```

### Options

| Param          | Type                | Description                                                                     |
| -------------- | ------------------- | ------------------------------------------------------------------------------- |
| [options]      | <code>object</code> |                                                                                 |
| [options.path] | <code>string</code> | One workflow file or directory. Defaults to the checkout's `.github/workflows`. |
| [options.root] | <code>string</code> | Checkout root. Auto-detected from an absolute path or the current directory.    |

**Returns**: [<code>Promise.&lt;WorkflowTestReport&gt;</code>](#WorkflowTestReport) - Candidate files, workflow inventories and completeness.

## `discoverTests(options)`

Discover test groups in a local checkout. Omit labels to list the available groups.
Supply a label snapshot to select files. No GitHub credentials are required.
Directories with matching files must have distinct group labels, including when
compared case-insensitively. The group ID `discovery-done` is reserved for every prefix.
Direct API calls resolve the supplied labels immediately, including before a reviewer finalizes a PR selection.

### List the labels a reviewer can choose

```js
import { discoverTests } from '@tanaab/actions/test-discovery';

const { inventory } = await discoverTests({
  root: process.cwd(),
  patterns: 'test/{api,ui}/*.spec.js',
});
const labels = inventory.map((group) => group.label);
// with specs in test/api and test/ui, labels is ['ci:api', 'ci:ui']
```

### Get the files selected for a pull request

```js
import { discoverTests } from '@tanaab/actions/test-discovery';

const { files } = await discoverTests({
  root: process.cwd(),
  patterns: 'test/{api,ui}/*.spec.js',
  labels: ['ci:api'],
});
// with one API spec, files is ['test/api/login.spec.js']
```

### Options

| Param            | Type                              | Default                      | Description                                                      |
| ---------------- | --------------------------------- | ---------------------------- | ---------------------------------------------------------------- |
| options          | <code>object</code>               |                              |                                                                  |
| options.root     | <code>string</code>               |                              | Checkout directory to scan.                                      |
| options.patterns | <code>string</code>               |                              | One checkout-relative glob per line. Prefix exclusions with `!`. |
| [options.labels] | <code>Array.&lt;string&gt;</code> | <code>[]</code>              | Label names to select, matched case-insensitively.               |
| [options.prefix] | <code>string</code>               | <code>&quot;ci:&quot;</code> | Prefix for group labels.                                         |
| [options.color]  | <code>string</code>               |                              | Six hexadecimal digits without a leading `#`.                    |

**Returns**: [<code>Promise.&lt;DiscoveryResult&gt;</code>](#DiscoveryResult) - Inventory and selection from the same checkout.

## Result types

<a name="WorkflowDiscoveryStep"></a>

### WorkflowDiscoveryStep

**Properties**

| Name        | Type                                                                              | Description                                                                                              |
| ----------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| job         | <code>string</code>                                                               | Workflow job ID.                                                                                         |
| index       | <code>number</code>                                                               | Zero-based position in the job's steps.                                                                  |
| [id]        | <code>string</code>                                                               | Caller-assigned step ID.                                                                                 |
| patterns    | <code>string</code>                                                               | Configured test globs or an Actions expression.                                                          |
| prefix      | <code>string</code>                                                               | Effective label prefix or an Actions expression.                                                         |
| [color]     | <code>string</code>                                                               | Configured label color or an Actions expression.                                                         |
| unresolved  | <code>Array.&lt;string&gt;</code>                                                 | Input names that require runtime context.                                                                |
| [inventory] | [<code>Array.&lt;DiscoveryGroup&gt;</code>](#DiscoveryGroup) \| <code>null</code> | Added by `buildTestCatalog()`. Null when a dynamic pattern or prefix prevents assigning files to labels. |

<a name="DiscoveryWorkflow"></a>

### DiscoveryWorkflow

**Properties**

| Name           | Type                                                                       | Description                                                                                             |
| -------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| workflow       | <code>string</code>                                                        | Checkout-relative workflow path.                                                                        |
| events         | <code>Array.&lt;string&gt;</code>                                          | Declared event names.                                                                                   |
| [rerunsOnPush] | <code>boolean</code>                                                       | Included by `buildTestCatalog()`. True when the workflow also subscribes to `pull_request.synchronize`. |
| steps          | [<code>Array.&lt;WorkflowDiscoveryStep&gt;</code>](#WorkflowDiscoveryStep) | Direct invocations of the discovery action.                                                             |

<a name="WorkflowCoverageDiagnostic"></a>

### WorkflowCoverageDiagnostic

**Properties**

| Name     | Type                                                                          | Description                                                                                              |
| -------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| workflow | <code>string</code>                                                           | Checkout-relative path of the workflow containing the job.                                               |
| job      | <code>string</code>                                                           | Workflow job ID.                                                                                         |
| reason   | <code>&#x27;matrix&#x27;</code> \| <code>&#x27;reusable-workflow&#x27;</code> | A direct discovery step runs under a matrix, or a reusable workflow contains or might contain discovery. |
| [uses]   | <code>string</code>                                                           | Reusable workflow reference, when present.                                                               |

<a name="WorkflowTestReport"></a>

### WorkflowTestReport

**Properties**

| Name        | Type                                                                                 | Description                                                                                              |
| ----------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| workflows   | [<code>Array.&lt;DiscoveryWorkflow&gt;</code>](#DiscoveryWorkflow)                   | Matching workflows and their per-step label inventories. A dynamic color is omitted from group metadata. |
| files       | <code>Array.&lt;string&gt;</code>                                                    | Sorted unique paths matched by all literal patterns, including steps with a dynamic prefix.              |
| labels      | <code>Array.&lt;string&gt;</code>                                                    | Distinct known label names across workflows, matched case-insensitively.                                 |
| diagnostics | [<code>Array.&lt;WorkflowCoverageDiagnostic&gt;</code>](#WorkflowCoverageDiagnostic) | Jobs whose discovery coverage could not be established. Empty when no workflow coverage gaps were found. |
| complete    | <code>boolean</code>                                                                 | True when no coverage gaps or unresolved discovery inputs were found.                                    |

<a name="DiscoveryGroup"></a>

### DiscoveryGroup

**Properties**

| Name      | Type                              | Description                                                                 |
| --------- | --------------------------------- | --------------------------------------------------------------------------- |
| id        | <code>string</code>               | Basename of the immediate parent directory, or `root` for root-level files. |
| label     | <code>string</code>               | Prefix followed by the group ID.                                            |
| directory | <code>string</code>               | Path relative to the checkout, or `.` for its root.                         |
| files     | <code>Array.&lt;string&gt;</code> | Sorted checkout-relative paths using forward slashes.                       |
| [color]   | <code>string</code>               | Label color when supplied by the caller.                                    |

<a name="DiscoveryResult"></a>

### DiscoveryResult

**Properties**

| Name       | Type                                                         | Description                                                              |
| ---------- | ------------------------------------------------------------ | ------------------------------------------------------------------------ |
| inventory  | [<code>Array.&lt;DiscoveryGroup&gt;</code>](#DiscoveryGroup) | All matching groups, sorted by case-insensitive label.                   |
| groups     | [<code>Array.&lt;DiscoveryGroup&gt;</code>](#DiscoveryGroup) | Inventory entries selected by the supplied labels.                       |
| files      | <code>Array.&lt;string&gt;</code>                            | Sorted paths across the selected groups.                                 |
| matrix     | <code>Object</code>                                          | GitHub Actions matrix. Its `include` array contains the selected groups. |
| fileCount  | <code>number</code>                                          | Number of selected files.                                                |
| groupCount | <code>number</code>                                          | Number of selected groups.                                               |
