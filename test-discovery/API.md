# Test discovery API

Use `@tanaab/actions/test-discovery` with Node.js 24.8 or later. For the workflow action, see the [usage example](README.md#usage).

## `discoverTests(options)`

Discover test groups in a local checkout. Omit labels to list the available groups.
Supply a label snapshot to select files. No GitHub credentials are required.
Directories with matching files must have distinct group labels, including when
compared case-insensitively. The label `ci:discovery-done` is reserved.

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

## Return value

Await the call to get a [DiscoveryResult](#discoveryresult). File paths are relative to the checkout.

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
