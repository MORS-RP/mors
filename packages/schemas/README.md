# @mors-rp/schemas

JSON Schemas (draft 2020-12) of [MORS](https://mors-rp.org): Lore (0.1, and the 0.2 draft), Preset, State (draft),
Chat (draft), Trace and Agents (0.1 and 0.2 drafts). CC0 1.0.

```js
import agent from "@mors-rp/schemas/agents/0.2" with { type: "json" };
import preset from "@mors-rp/schemas/preset/0.1" with { type: "json" };
```

The Preset, Agents and Lore 0.2 schemas reuse the State schema's `$defs` by its `$id`: register
`@mors-rp/schemas/state/0.1` with your validator before compiling them (with ajv: `ajv.addSchema(state)`).

The schemas use JSON Schema 2020-12 conditionals that ajv's strict mode rejects as written; compile them with
`strictRequired: false` (verdicts don't change).

The modules are drafts: a new package version follows each revision, and a module's schema stops changing once that
module is released. To check and convert files, see [`@mors-rp/tools`](https://www.npmjs.com/package/@mors-rp/tools).
