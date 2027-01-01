# Memory

This chapter extends [Agents 0.2](spec.md). The [MORS Memory Expressions (MORS ME)](expressions.md)
chapter defines the functions. The [Privacy baseline](privacy.md) always applies.

## Shape and static checks

A Memory agent MUST have a `before`, `after` or `manual` trigger, a single
`ask` with `answer: "text"`, no ordinary `state` and no `native:` input.
Output zero MUST be a live channel with literal template `{{ "" }}` and no
`wrap`. It reserves a channel name and budget. Only `render` supplies live
text. Remaining outputs MUST be [bound panels](panels.md). No ordinary step
result, templated output or public State slot carries the answer or records.

`memory.data` is an object of immutable JSON constants. `memory.functions`
maps names to `{params, body}`. Three unary functions are mandatory —
`prepare`, `reduce` and `render`. The optional entry points below also take
one argument. Extra helpers have fixed arity. Reject missing functions,
cycles, unknown operators, unsupported phases, malformed references, duplicate
names and invalid settings before running. The host MUST NOT evaluate code
from the document, model answer or stored rows.

- `controls` contains at most twelve selections. Each has a distinct `key`,
  a nonblank `label`, a string `default` and an `options` map of 1–100 keys
  to literal labels. Keys use lower-case letters, digits and underscores,
  starting with a letter, or 1–6 digits for an option. Labels are at most
  120 characters. Reject values outside the map, unknown keys and invalid
  defaults. Resolve omitted selections to defaults and store selections
  separately from the recipe.
- `scene` lists at most 24 requested scene keys. `reasons` lists the
  permitted gate reason codes. `errors` maps static rejection keys to
  literal messages up to 300 characters.

## Projection

Memory is scoped to the authorized owner, agent program, story and chosen
path. An ordered path runs oldest to newest. A message supplies an opaque
`id`, selected zero-based `pick` (default zero), visible `text`, `hidden`
and the agent's optional `patch`. A patch is an object keyed by ASCII
`[A-Za-z0-9_-]{1,128}` record IDs. Never accept prototype keys. Each value
replaces that record. A missing key leaves it alone. Null is a tombstone
in the default projection. A patch is limited to 524288 UTF-16 code units
of compact JSON. Check shape and size before committing atomically.

Traverse selected patches newest first, in reverse entry order within a
patch, grouping values by first observed ID. Give optional `project` the
array of `{id, values}` with newest first for each ID. Its result supplies
`rows`. The default takes the newest value from each group as `{id,value}`,
omitting tombstones without falling back to older values. Record order
that affects behavior SHOULD be explicitly encoded by the author. Changing
swipes changes the path. Deleting a turn removes its effect. A fork inherits
only the selected prefix and then evolves independently. A continued turn
can supply its prior patch. An edit must target the owner's current path.
An [authorized copy](updates.md#5-commit-replay-and-rollback) preserves
the individual patches and their path positions, including tombstones.

## Calling convention

Optional `settings` receives other document extensions and supplies defaults.
Other than `settings` and `project`, each lifecycle function receives a
context object containing those defaults, the call-specific fields below,
`rows` and `host`. Call-specific fields supersede defaults. `host` contains
only authorized information. Standard keys are `options`, `scene` (declared
keys only), `shared` (approved publications only), `turn` (earlier reply
count), `player` and `character` (names), `manual` (explicit run), `fresh`
(pending before-reply result) and `passage` (visible reply that received
the last delivered direction). Omit unavailable optional context. Never
expose an unrestricted object, a callback or provider credentials to rules.

| Function | Additional fields | Result |
| --- | --- | --- |
| `gate` (optional) | `recent` | Empty object to continue, or `{reason, patch?}` to skip and optionally save a checkpoint. Unknown reason fails. |
| `prepare` | `input`, `recent`, `scale`, `request` | `{prompt, audit?}`. Append the prompt to the evaluated ask prompt. |
| `reduce` | `answer`, `limited`, `audit`, `recent`, `request`, `ids`, `prior` | Validated patch. Empty object means no change. |
| `render` | `recent` as text-only rows, `cap` context capacity, `budget` channel allocation | `{text}` and optional local measurements. Only the text enters the channel. |
| `settle` (optional) | `patch`, `delivered` | Final patch. Default is the supplied patch. |
| `publish` (optional) | None | A permitted [publication](privacy.md). |
| `editable` (optional) | `id` | Only literal true permits editing an existing record. |

Use the first declared history input as `recent` in gate, prepare and reduce,
in chronological order, or an empty array. Include only `role`, `name` and
`text`. `request` is optional manual input. `scale` starts at 1. A host may
re-run preparation with a smaller scale during fitting and MUST keep only
the final audit. Neither preparation nor fitting calls the model. `answer`
is the model's text, `limited` reports truncation, `ids` reserves used IDs
and `prior` is the selected turn's prior patch when supplied. If the
program returns an audit, attach host-verified references as `audit.refs`
aligned with the reviewed history suffix (`audit.exchange` length when
nonempty). Message identifiers are host data, never model assertions.
`prepare.prompt` and `render.text` are strings up to 524288 UTF-16 units.
Honor the real model and channel budgets even for valid strings.

A before-reply update remains tentative until the host knows whether its
direction was delivered. Set `delivered` only for an included direction.
After-reply changes belong to that reply. A skip without a patch, cancellation,
stale destination, invalid result, failed ask or exhausted interpreter MUST
leave prior accepted data intact. Diagnostics may report a static reason,
call count and changed record count without logging the rejected values.
