# @mors-rp/schemas

JSON Schemas (draft 2020-12) of [MORS](https://mors-rp.org): Lore, Preset and Trace. CC0 1.0.

```js
import preset from "@mors-rp/schemas/preset/0.1" with { type: "json" };
```

The schemas use JSON Schema 2020-12 conditionals that ajv's strict mode rejects as written; compile them with
`strictRequired: false` (verdicts don't change).

The modules are drafts: a new package version follows each revision, and a module's schema stops changing once that
module is released. To check and convert files, see [`@mors-rp/tools`](https://www.npmjs.com/package/@mors-rp/tools).
