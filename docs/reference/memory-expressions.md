---
title: Embedding MORS Memory Expressions
description: Separate expression evaluation from storage, model calls and UI. Replay two Promises paths with the JavaScript library.
---

This is an implementation guide for the [Agents 0.2 draft](../../spec/agents/0.2/spec.md).
The [ME chapter](../../spec/agents/0.2/spec.md#19-mors-memory-expressions-mors-me) defines observable
behavior. An implementation can use any language. The JavaScript example
below uses the existing Agents library.

## What the host supplies

| Stage | Host | Expressions |
| --- | --- | --- |
| Load | Validate the file, required profiles, authorizations and resource limits. | Check every function body and the call graph, including unreachable branches. |
| Select | Resolve owner, program, story, branch and selected swipes. Group that path's patches by record ID. | Optional `project` selects the current rows. |
| Local run | Bind only declared inputs and approved context. | A `memory` step calls a unary ME function. The last step returns one atomic patch. |
| Optional review | Send only the prepared question. | `gate` may skip a run. Pipeline `prepare` can skip an individual question. A standalone ask uses `reduce`. |
| Commit | Check shape, limits and ownership. Commit atomically on the correct path. | Optional `settle` accounts for whether a direction reached the prompt. |
| Read | Choose a view, a channel budget or a recipient with permission. | A view source returns fields, `render` returns narrator text, and `publish` produces a limited projection. |

Keep model dispatch, authorization and storage outside the evaluator. A
pure expression runner needs constants, ordered JSON arguments, a validated
function table, error messages and a way to answer `present(ref)`. The
host owns that check. Reject a reference to a hidden source, a different
swipe or a quote absent from the selected source. Expose only its Boolean
result. An implementation must preserve the difference between an absent
result, a JSON null, a rejected rule and a resource failure.

## Run Promises without a model

This example uses the **preview** package `@mors-rp/agents`
`0.2.0-preview.5` in a workspace that already has it installed. It does
not require a standalone ME package. Save the snippet as `read-promises.mjs`
in that workspace. Pass the path to the
[Promises file](../../examples/agents/0.2/Promises.mors.agent.json) as the
first argument to Node. The example uses synthetic accepted patches so it
can test projection and navigation without provider credentials.

```js
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { validateAgent } from '@mors-rp/agents'
import { memoryRule, memorySession } from '@mors-rp/agents/memory'

const file = JSON.parse(await readFile(process.argv[2], 'utf8'))
const agent = await validateAgent(file)
const task = { who: 'Ada', to: 'Lea', task: 'Bring back the brass key',
  due: 'at dawn', pin: false }
const row = status => ({ ...task, status })
const first = { id: 'm1', pick: 0, patch: { P1: row('open') } }
const kept = { id: 'm2', pick: 0, patch: { P1: row('kept') } }
const late = { id: 'm2', pick: 1, patch: { P1: row('overdue') } }

assert.equal(memoryRule(agent, 'active', row('overdue')), true)
assert.equal(memoryRule(agent, 'active', row('kept')), false)

function counts(path) {
  const view = memorySession(agent, path).panels('index')
  return view.panels.map(panel => panel.widgets[0].value.length)
}
assert.deepEqual(counts([first]), [1, 0, 0])
assert.deepEqual(counts([first, kept]), [0, 0, 1])
assert.deepEqual(counts([first, late]), [0, 1, 0])
assert.deepEqual(counts([first, kept]), [0, 0, 1])
```

The two alternatives share a message ID. Each call receives only one
alternative. The assertion about `widgets[0]` is specific to the three
Promises tables. A general renderer follows each declared widget type.

Use `memoryRule` on validated files to test a known helper with explicit
arguments. It has no selected evidence path. Use `memorySession` for
path-dependent behavior, including `present`, views, editor validation
and rendering. Keep access to raw rows on the trusted side. Send the UI
only its authorized widget values and actions. A reveal requires a separate
user action. Never expose an arbitrary helper-call endpoint to the client.

## Check another implementation

- Run the [paired expressions](../../tests/agents/0.2/expressions.json)
  against the [case protocol](../../tests/agents/0.2/README.md#memory-expressions).
  Keep missing results distinct from JSON null even in the test adapter.
- Use the [recorded scene](../../tests/agents/0.2/Promises.story.json)
  to test preparation, answer validation and replay. Substitute the fixture
  for the provider. Reading a panel or replaying a patch must make zero calls.
- Exercise [Privacy](../../spec/agents/0.2/spec.md#21-privacy) and
  [updates](../../spec/agents/0.2/spec.md#22-updating-an-installed-agent) separately. A passing expression
  test grants no access to a previous installation's rows.
- When planning a new interpreter, use the [draft migration plan](memory-migration.md)
  to distinguish current results from proposed targets.
