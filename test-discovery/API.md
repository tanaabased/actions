# Test discovery API

<a name="discoverTests"></a>

## discoverTests(options) ⇒ [<code>Promise.&lt;DiscoveryResult&gt;</code>](#DiscoveryResult)

Discover test groups in a local checkout. Omit labels to list the available groups.
Supply a label snapshot to select files. No GitHub credentials are required.
Directories with matching files must have distinct group labels, including when
compared case-insensitively. The label `ci:discovery-done` is reserved.

**Returns**: [<code>Promise.&lt;DiscoveryResult&gt;</code>](#DiscoveryResult) - Inventory and selection from the same checkout.

| Param            | Type                              | Default                      | Description                                                      |
| ---------------- | --------------------------------- | ---------------------------- | ---------------------------------------------------------------- |
| options          | <code>object</code>               |                              |                                                                  |
| options.root     | <code>string</code>               |                              | Checkout directory to scan.                                      |
| options.patterns | <code>string</code>               |                              | One checkout-relative glob per line. Prefix exclusions with `!`. |
| [options.labels] | <code>Array.&lt;string&gt;</code> | <code>[]</code>              | Label names to select, matched case-insensitively.               |
| [options.prefix] | <code>string</code>               | <code>&quot;ci:&quot;</code> | Prefix for group labels.                                         |
| [options.color]  | <code>string</code>               |                              | Six hexadecimal digits without a leading `#`.                    |

**Example**

```js
import { discoverTests } from '@tanaab/actions/test-discovery';

const { inventory, files } = await discoverTests({
  root: process.cwd(),
  patterns: 'test/{api,ui}/*.spec.js',
  labels: ['ci:api'],
});
```

<a name="DiscoveryGroup"></a>

## DiscoveryGroup : <code>object</code>

**Properties**

| Name      | Type                              | Description                                                                 |
| --------- | --------------------------------- | --------------------------------------------------------------------------- |
| id        | <code>string</code>               | Basename of the immediate parent directory, or `root` for root-level files. |
| label     | <code>string</code>               | Prefix followed by the group ID.                                            |
| directory | <code>string</code>               | Path relative to the checkout, or `.` for its root.                         |
| files     | <code>Array.&lt;string&gt;</code> | Sorted checkout-relative paths using forward slashes.                       |
| [color]   | <code>string</code>               | Label color when supplied by the caller.                                    |

<a name="DiscoveryResult"></a>

## DiscoveryResult : <code>object</code>

**Properties**

| Name       | Type                                                         | Description                                                              |
| ---------- | ------------------------------------------------------------ | ------------------------------------------------------------------------ |
| inventory  | [<code>Array.&lt;DiscoveryGroup&gt;</code>](#DiscoveryGroup) | All matching groups, sorted by case-insensitive label.                   |
| groups     | [<code>Array.&lt;DiscoveryGroup&gt;</code>](#DiscoveryGroup) | Inventory entries selected by the supplied labels.                       |
| files      | <code>Array.&lt;string&gt;</code>                            | Sorted paths across the selected groups.                                 |
| matrix     | <code>Object</code>                                          | GitHub Actions matrix. Its `include` array contains the selected groups. |
| fileCount  | <code>number</code>                                          | Number of selected files.                                                |
| groupCount | <code>number</code>                                          | Number of selected groups.                                               |
