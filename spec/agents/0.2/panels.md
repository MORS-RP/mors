# Panels

The optional `panels` member of [Agents 0.2](spec.md) binds Memory views
to ordinary panel descriptors in `outputs`. Core-only panel outputs retain
their 0.1 behavior. All strings here are literal content. Render them as
text, with no executable markup, URLs, template expansion or dynamic code.

## Views

A document MUST include `index`. It MAY include `detail` and, if detail
exists, `reveal` and/or `editor`. Each view is `{source, ids}`. Source names
a unary [MORS ME function](expressions.md). The nonempty ordered `ids` array selects panel
outputs. Bind every output after the live channel exactly once, across all
views. Reject duplicate or unknown IDs, narrator-only visibility, conditional
panels, blank titles, empty widgets or a table without columns.

An owner first requests the index without an ID. A table row opens detail
by its opaque `id`. Explicitly opening reveal uses the same ID. Run only the
requested source with the [Memory context](memory.md) and selected `id`.
It returns an object. Read only the own field named by each widget's
`memory.field` binding. Do not resolve arbitrary paths. Never ship all fields
and hide extra ones with CSS. Return only declared titles, widget metadata,
projected values, navigation keys and permitted actions. Limit a projected
view to 1048576 UTF-16 units of compact JSON.

- `text`, `badge`, `number` and `meter` read a scalar. Missing or null
  scalars display as empty. Preserve numeric bounds when specified.
- `list` reads an array of scalars. `table` reads an array of objects,
  selecting cells in declared column order by key. An index with detail
  requires a valid record ID on each navigable table row.
- The next stage uses the first bound panel's title as its action label.
  A projection may suppress that action with `canReveal: false`. Check
  authorization again on every read. A hidden button is never a permission.
  Show [spoiler notices](privacy.md) before sensitive actions.

## Editor

`panels.editor` declares literal `create`, `edit` and `save` labels, one
unary `source`, one unary `submit` and 1–24 ordered `fields`. An editor
requires detail. Field keys are distinct. Labels and optional help are
nonblank and at most 300 characters. Invoke source with `id` for an edit,
or with no ID for creation. Select only declared fields from its object.
Check `editable` when present for edits, including on submission.

| Type | Value and constraints |
| --- | --- |
| `text` | String with `max` of 1–65536. A required submitted string must have nonblank content. |
| `list` | 1 through `count` strings. Each must be nonblank on submit and respect `max`. Count is at most 64. Use `item` and `add` for labels. |
| `position` | One-based integer within the current length of the list named by `list`. |
| `toggle` | Boolean. |
| `select` | String key in the declared map of 1–64 options. |

Measure text after trimming, by Unicode code points. A string `max` refers
to `memory.data.limits`, string `count` and `options` refer to `memory.data`.
Resolve and validate all references at installation. Initial fields may be
blank. Submission MUST contain exactly the declared keys with correct types.
Validate again at the trusted storage boundary. Pass `id`, checked `draft`,
used `ids` and prior value `prior` (null when absent) to submit. Require
`{id,value}` with a record ID and object value. An edit preserves its ID.
Creation cannot reuse a reserved ID. Merge only that record into the checked
patch after verifying ownership, selected swipe and freshness. A rejection
or cancellation writes nothing. Editing never runs the model.
