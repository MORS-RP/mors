---
title: A promise in MORS Memory Expressions
description: See how one memory record becomes a row in Open, Overdue or Resolved and why changing a swipe changes the result.
---

Ada promises Lea the brass key at dawn. In one reply Ada hands it over.
On another swipe she arrives empty-handed after sunrise. Can the two
versions of the story keep different answers?

[Promises](../../examples/agents/0.2/Promises.mors.agent.json) is a working
example in the [MORS Agents 0.2 draft](../../spec/agents/0.2/spec.md).
The file contains the rules. Your app keeps each story's records.

## Follow one promise

Assume the agent has accepted the following changes. Each row describes
the patch for one message on the selected path. In this example the
agent replaces the whole record when it changes.

| Selected path | Latest status for P1 | Open | Overdue | Resolved |
| --- | --- | --- | --- | --- |
| Ada promises the key | `open` | 1 | 0 | 0 |
| First swipe, Ada hands it over | `kept` | 0 | 0 | 1 |
| Alternate swipe, dawn passes without the key | `overdue` | 0 | 1 | 0 |
| Return to the first swipe | `kept` | 0 | 0 | 1 |

The model can propose a change. The agent's `reduce` function checks the
proposal and produces a patch. When you select a swipe, the app supplies
the accepted patches on that path. The agent's `project` function turns
them into the current rows. Opening the list does not ask a model to
decide again.

## Read one expression

Look under `memory.functions` in the file. The helper named `active`
answers a small question. Does this promise still need attention?

```json
{
  "active": {
    "params": ["r"],
    "body": ["contains", ["list", "open", "overdue"], "$r.status"]
  }
}
```

Read an array starting with its first word. That word names the operation.
Work from the inside out for this example.

1. `r` is the name the function gives to one record.
2. `["list","open","overdue"]` makes a list of the two active statuses.
3. `"$r.status"` looks up the record's status. For the late swipe it is `"overdue"`.
4. `contains` finds it in the list and returns `true`. For `"kept"` it returns `false`.

That is a **MORS Memory Expression**, or **MORS ME**. The app supplies
the input, evaluates a fixed set of operations and uses the returned
value. A helper called `active` has no built-in meaning. The author chose
the name and defined its behavior.

## Build the three tabs

For the late swipe, imagine `$ctx.rows` contains this one row, with
unrelated fields left out.

```json
[{"id":"P1","who":"Ada","to":"Lea","task":"Bring back the brass key","status":"overdue"}]
```

Here is the actual `overview` function from Promises.

```json
{
  "overview": {
    "params": ["ctx"],
    "body": [
      "let", "rows", ["map", "$ctx.rows", "r", ["@label", "$r"]],
      {
        "open": ["filter", "$rows", "r", ["=", "$r.status", "open"]],
        "overdue": ["filter", "$rows", "r", ["=", "$r.status", "overdue"]],
        "closed": ["filter", "$rows", "r", ["not", ["@active", "$r"]]]
      }
    ]
  }
}
```

- `map` visits each current row. `@label` calls another function in this file.
  It adds the display text `state` from `$data.statuses`. The stored
  `status` stays `"overdue"`.
- `let` names the resulting list `rows` for the rest of the expression.
- Each `filter` keeps the rows that pass its test. The last one calls
  `@active` and reverses the result, grouping kept, broken and released
  promises together.

The file connects the result to the screen through `panels.index`.

```json
{"source":"overview","ids":["open","overdue","closed"]}
```

`source` chooses the function. `ids` sets the order of the panel outputs.
The output with ID `closed` has the title **Resolved** and its table reads
`memory.closed`. To rename that tab, edit the output's `title`. To
change which rows appear, edit the function. Renaming a title has no
effect on how a deadline is detected.

## Why did a promise stay Open?

1. Inspect the selected path. If its latest accepted record still has
   `status: "open"`, check the review input, the proposed change and the
   agent's deadline and evidence rules. Changing the overview cannot make
   a promise overdue. The phone's clock does not advance the story.
2. If the row already has `status: "overdue"`, inspect the `overdue` result
   of `overview` and the widget bound to `memory.overdue`.
3. If the list is right but the narrator forgets the promise, check
   `render`, the selected recall setting and the channel budget. That is
   a separate decision from displaying a row.

## Which language goes where?

Use [MORS Logic](logic.md) for a template such as `{{ char }}` inside
an agent's prompt. Use ME for function bodies under `memory.functions`.
A record containing the text `{{ char }}` keeps that exact text. Reading
it never starts a second template pass.

The examples here use Agents 0.2. The [language reference](../../spec/agents/0.2/spec.md#19-mors-memory-expressions-mors-me)
lists the operations. App developers can [replay the example locally](../reference/memory-expressions.md).
The [draft migration plan](../reference/memory-migration.md) shows how a
future version could preserve record IDs under shared comparison rules.
