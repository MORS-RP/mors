---
title: A migration path for Memory expressions
description: Compare Logic and ME on the same inputs, then plan a safe upgrade for IDs, patches, text and saved memory.
---

**Draft migration plan.** [Decision 0013](../../decisions/0013-memory-expression-values.md)
adopts the direction of sharing selected value rules with Logic. The
target syntax and rewrites below remain proposals for a future format.
Every file with `"version":"0.2"` keeps the
[existing ME rules](../../spec/agents/0.2/spec.md#19-mors-memory-expressions-mors-me), including
after a new format ships.

## Start with the record ID

Ada already has promise `P7`. The owner edits its deadline. The Promises
editor must update `P7`. On a new promise with no ID, it must allocate a
fresh one. All four original example agents use `or` for this selection.

```json
["or", "$ctx.id", ["@next", "$ctx.ids"]]
```

| Input | Current ME | Logic-style `or` | Required editor result |
| --- | --- | --- | --- |
| Missing ID, no previous records | `"P1"` | `true` | `"P1"` |
| Existing ID `"P7"` | `"P7"` | `true` | `"P7"` |
| Valid opaque ID `"0"` | `"0"` | `true` | `"0"` |

For this **specific** field, the proposed target spelling is
`["default","$ctx.id",["@next","$ctx.ids"]]`. Logic's lazy `default`
chooses the fallback for null or the empty string. ME would also take
that branch for absence. Thus `"0"` survives and the allocator runs only
for a new ID. This rewrite requires the editor's string-ID check.
A Boolean guard needs Boolean `or`. A choice between two values based
on a predicate needs `if`. A fallback that preserves the empty string
can use ME's `coalesce` for absent or null inputs. Never evaluate an
expensive or rejecting operand twice.

## Check the boundary on current engines

The [25 paired probes](../../tests/agents/0.2/expressions.json) deliberately
exercise differences as well as common behavior. Sixteen pairs produce
different results. These edge cases illustrate the rules. Their frequency
in a story is unknown. Each row uses the same input on both sides.

| Value of `ctx.x` | Logic expression | Logic result | ME body | ME result |
| --- | --- | --- | --- | --- |
| `"false"` | `has(ctx.x)` | `false` | `["bool","$ctx.x"]` | `true` |
| `"01"` | `ctx.x == 1` | `true` | `["=","$ctx.x",1]` | `false` |
| `[1]` | `ctx.x == [1]` | `true` | `["=","$ctx.x",["list",1]]` | `false` |
| `{}` | `ctx.x.flag` | `null` | `"$ctx.x.flag"` | absent |
| `{"flag":false}` | `'flag' in ctx.x` | `true` | `["has","$ctx.x","flag"]` | `true` |
| `"🍒"` | `len(ctx.x)` | `1` | `["chars","$ctx.x"]` | `1` |

## Which rules would be shared?

Each participating Agents format would bind to one exact Logic version
and revision. The proposed first binding is [Logic 0.1 revision 2](../../spec/logic/0.1/spec.md).
An engine upgrade cannot change the binding. The file's format selects
it. No extra version field is needed in a 0.2 file.

Only the following rules would be shared. They describe successful
operations on JSON values. ME retains its own syntax, absence, evaluation
limits and [failure handling](#protect-the-whole-patch).

| Source | Proposed shared behavior |
| --- | --- |
| Logic section 5 | Truth, numeric strings, Boolean `and`, `or` and `not`, `==`, `!=`, numeric ordering, `in`, binary `-` and `*`, and each addition in ME's variadic `+`. Preserve short-circuit evaluation. |
| Logic section 6 | Only `has`, `default`, `len`, `keys`, `text`, `lower`, `upper`, `trim`, `contains`, `split` and `join`, with the specified argument types and arities. Only `default` evaluates its fallback lazily. |
| Logic section 8 | Output conversion for `text` and the elements of `join`. No change to patch encoding or transport limits. |

No random draws (`random`, `weighted`, `randint`, `roll`), `pick`, regex
`matches`, host extensions or later additions enter ME through this list.
An unsupported call fails validation even in an unused branch. ME keeps
its own helpers, traversal, `get`, construction and control forms. Its
`present` checks evidence only on the authorized path. A shared operation
does not run a template or give a function access to new inputs.

The target spellings below are illustrative. They cannot be used to
extend the 0.2 grammar.

| Question | ME in Agents 0.2 | Proposed target and migration |
| --- | --- | --- |
| Is the value true? | `"0"`, `"false"`, `[]` and `{}` are truthy. | Logic treats all four as false, including ASCII case variants of `"false"`. Test for presence, type or explicit length when that is the intent. |
| Are the values equal? | Strict equality. Separately constructed lists and maps compare unequal. | Logic compares numeric strings numerically and containers recursively. Use exact string-key lookup for opaque identifiers. Propose `same_text` for validated string comparisons where lookup is impractical. Flag every identity-dependent comparison for review. |
| What does `and` or `or` return? | The selected operand. | Short-circuit and return a Boolean. Review expression results used as IDs, text, lists, maps or numbers. |
| Is a key present? | `has(map,key)` tests an own key. Ordinary missing reads yield absence. | `has(x)` tests truth. Use `in(key,map)` for exact string keys. A missing read still yields absence, including when a helper returns it. |
| Does a list contain an item? | `contains(list,item)` uses strict membership. | Reserve `contains` for text and use `in(item,list)` with Logic comparison for lists. Check identifier lists separately. |
| What does length measure? | `size` counts list items or UTF-16 string units and otherwise returns zero. `chars` counts string code points. | `len` counts list items, map keys or string code points. Missing and null inputs give zero. Keep UTF-16 accounting for wire limits. |
| How are values rendered? | Scalar concatenation renders containers as empty text. `json` gives compact JSON. | Apply Logic `text` at text boundaries, including list joining and canonical map output. Keep structured results and JSON transport separate from display formatting. Check budgets again. |
| What order do map keys follow? | `keys` uses ECMAScript property order. | Use Logic's UTF-16 key ordering for `keys`. Keep a separate array for narrative order. Do not select the newest item from the last map key. |
| What about numbers and order? | Scalar conversion and ordering follow the 0.2 operators. Object operands and non-finite arithmetic can abort evaluation. | Use Logic numeric strings and numeric ordering. An invalid operand or non-finite result fails evaluation. Review lexicographic comparisons and implicit conversions. |

## Convert list membership

The [Promises helper `active`](../../spec/agents/0.2/spec.md#192-reading-a-function)
uses `["contains",["list","open","overdue"],"$r.status"]` in 0.2. The
proposed `contains` takes two strings. Passing the list would fail the
whole evaluation. For a known string status the equivalent expression is
`["in","$r.status",["list","open","overdue"]]`. The item comes first.

For a record that may lack a status, preserve the old false result with
a short-circuit guard. The proposed replacement for the helper body is

```json
["and", ["string", "$r.status"], ["in", "$r.status", ["list", "open", "overdue"]]]
```

The ME predicate `string` returns false on absence. The second operand
then stays unevaluated. Keep substring tests such as the one in
`Promises.quote` as `contains` when both inputs are strings. For computed
arguments, bind the collection first and then the item with `let`. This
preserves the original evaluation order and runs each calculation once.

Only convert list membership directly when Logic equality preserves the
intended result. For ID lists such as `$ctx.audit.ids` in `Promises.apply`,
use exact string membership after checking the ID type. For example,
`["some","$ctx.audit.ids","id",["same_text","$id","$c.id"]]` assumes
validated string IDs. Flag mixed or unknown types, numeric-looking strings
and object identity tests for review. In `Behind the Scenes.packAll`,
structural equality could exclude a distinct row with identical content.

## Measure optional fields

ME resolves `len(absent)` to `0` before calling any shared operation.
Thus `["len","$r.tags"]` produces zero for a missing field, null or an
empty list. This does not create a `tags` member. An explicit Boolean
or number fails the proposed type check, even when it is false or zero.

Convert `size` directly to `len` for optional lists. For other inputs,
check the type and the unit first. A one-key map has `size` zero in 0.2
and `len` one in the proposal. The string `"🍒"` has two UTF-16 units and
one code point. Keep the original unit for every budget. Review uncertain
types and optional `chars` inputs too. Neither count measures graphemes.

## Sum more than two terms

Keep ME's `+` with zero to 128 operands. Start with binary64 zero and add
each operand in source order using Logic's binary addition rules. Accept
finite numbers and Logic numeric strings. Fail the whole evaluation on
any other operand or a non-finite intermediate sum. Do not regroup terms.
For example, `["+"]` gives `0` and `["+",1,"02",3]` gives `6`. The old
`["+",1,true,3]` gives `5` in 0.2 and fails under the proposal. Flag
implicit conversions during migration.

## Compare opaque IDs exactly

Logic considers `"01" == "1"` true. The same strings address two records
in `{"01":"old","1":"new"}`. Looking up the original string key retrieves
the intended record. For a list of rows, the proposed ME-only
`["same_text","$r.id","$ctx.id"]` compares two validated strings exactly,
without numeric conversion, case folding or normalization. A non-string
argument fails the check with a type error. Handle creation without an
ID before calling it.

The proposed validator warns on `==` or `!=` if either operand is known to
be a record ID, patch key or editor target. Apply the same warning to
equality-based membership in an ID list. Follow known bindings through
local aliases. Report the function and JSON Pointer to the expression,
never record values. For example, `["==","$r.id","$ctx.id"]` in a row
lookup warrants a warning. A numeric step comparison, exact key lookup,
`in` on a map and `same_text` do not. Mark unresolved identity comparisons
for converter review. This is an authoring warning. The host always uses
exact IDs for access, replay, publications and writes, even if static
analysis cannot determine a value's origin.

## Preserve the distinction between omission and deletion

Path reads such as `"$r.x"` and dynamic `get` follow ME's own-field rules.
They are outside the shared Logic operations. With `r` bound to `"tea"`,
`"$r.x"` yields **absence**. The analogous Logic expression `r.x` returns
null with `logic.type`. Applying Logic's diagnostic here would reject a
valid ME lookup. A missing field or a further read through a scalar, null
or absence stays absent. Bindings and helper returns preserve this result.

Object construction omits an absent member. A `pair` with a valid key
and absent value contributes no member to a patch. An absent value never
overwrites an earlier member of a `merge`. Authors can test key presence
with `in` when needed.

For example, this expression keeps the same meaning after migration.

```json
{"P1":"$r.P1"}
```

| Input `r` | Required patch | Effect under [default projection](../../spec/agents/0.2/spec.md#183-projection) |
| --- | --- | --- |
| `{}` | `{}` | Keep the previous P1. |
| `{"P1":null}` | `{"P1":null}` | Remove P1 on this path. |
| `{"P1":{"due":null}}` | The same object | Replace P1 with a record containing a null field. |
| `{"P1":false}`, `{"P1":0}` or `{"P1":""}` | The same object | Preserve the supplied value. |

Only a null **at a record key** is a tombstone in this projection. An
absent or null result for the whole patch fails validation. A record
value replaces the previous record in full. To keep an omitted field
inside a record, merge the changes with the previous record first.

The proposed ME rules handle absence before applying any shared operation.

- Absence is false in a condition, including `has`. It compares equal to
  another absent result and unequal to null, false, zero or empty text.
- `coalesce` returns the first present, non-null operand or the last
  operand if none qualifies. `default` takes its fallback for absence,
  null or empty text. `len` returns zero for absence. Other shared
  operations requiring a JSON value reject unresolved absence.
- Only a host explicitly passing an authorized missing value into Logic
  maps it to null. This grants no access and never reparses input as a
  template. Never pass a patch through Logic to serialize it.
- The 0.2 JSON encoder writes absent list slots as null. Flag such slots
  for review. In the proposed format, reject unresolved slots at the
  encoding boundary. An author can choose a replacement explicitly.

## Protect the whole patch

Suppose P1 and P2 are both open. Evaluate this candidate with
`{"amount":"bad"}` bound to `r`.

```json
{
  "P2": {"status":"kept"},
  "P1": ["try", ["*", "$r.amount", 2], null]
}
```

Logic returns null and reports `logic.type` for `r.amount * 2`. Writing
that null would remove P1. ME 0.2 already aborts this multiplication.
**Both promises stay open.** No fallback runs and no partial P2 update
survives.

In the proposed format, every shared operation that would report
`logic.type` aborts the entire evaluation. This includes `r.amount < 2`,
where Logic returns false with a warning. A shared primitive must surface
its failure before its result can be consumed. A host cannot recover by
dropping the offending member.

- `try` recovers only an explicit `require` rejection. For example,
  `["try",["require",false,"missing"],{}]` yields an empty patch. An
  uncaught rejection produces no patch.
- A type fault, interpreter failure or exhausted limit aborts the entry
  even inside `try`. An unselected lazy branch is never evaluated.
  Validate the entire result, destination and permissions before an
  atomic write. Keep diagnostics free of rejected values.
- Some operations deliberately return null without a diagnostic. In 0.2,
  `parse` does so for malformed JSON. Validate decoded data before using
  it as a record. A converter must flag nullable results flowing to a
  record key for review unless deletion is intentional.

### Reproduce the baseline

Use a fresh in-memory copy of [Promises](../../examples/agents/0.2/Promises.mors.agent.json)
with its optional `project` removed to exercise the default projection.
Start each case with `{"P1":{"status":"open"},"P2":{"status":"open"}}`
on the first turn and two empty swipes on the second. Test the single-key
patch and the failing two-key patch separately. For each, use its object
as the body of a temporary helper `probe(r)`. Set `reduce(ctx)` to
`["@probe","$ctx.request"]`, validate the copy and supply the example
input as `request`. Apply a returned patch only to the selected swipe.
Reopen both paths and check the table above. A failure must return no
patch. The sibling always retains both original records.

For the Logic comparison, use the same object as read-only root `r`.
Check both result and diagnostic. The [converter checks](#acceptance-checks-for-a-converter)
target a future format. Keep them separate from the
[current 0.2 fixtures](../../tests/agents/0.2/README.md#memory-expressions).

## Audit the four examples

This audit covers the original four model-assisted programs. The local tracker was added later.

| Agent | Inspect first | Replay assertion |
| --- | --- | --- |
| Promises | `active` list membership, `quote` substring checks | Open and overdue rows are active. A kept row or a row without a status is inactive. A quote still matches a substring. |
| Promises | `saveform` ID selection, `apply` key checks, overdue detection | Changing the deadline keeps P7. Missing the deadline moves only that promise to Overdue. A kept swipe and its open sibling stay separate. |
| Behind the Scenes | `saveform` ID, outcome fallback and step evidence | The same clues advance the same step. A missing outcome shows the default label. Later steps stay hidden. |
| Story Director | Seed IDs, origin fallback, ranking and selection | Editing a seed keeps its ID and origin. A delivered direction and a withheld one keep different receipts. |
| Meanwhile | NPC IDs and scene fallbacks for place, clock and elapsed time | The scene retains its text and numeric values. Explicit zero elapsed minutes must be tested separately from a missing clock. |

Across the [four examples](../../examples/agents/0.2/), 126 functions contain
35 `contains` calls, 81 `size` calls and 86 `or` expressions. Five of the
54 sums take more than two operands, including the six terms in the
Behind the Scenes ranking score. A converter must distinguish two uses
even inside Promises' `saveform`. The guard asking whether an existing
record or free capacity permits a save needs a Boolean. The assignment
choosing the record ID needs a string. Only the second is an ID fallback.

Run the audit on expression positions only. Ignore operator-like arrays in
`memory.data`, stored rows, quotes, model answers and prompt text. A tool can
classify a use as unchanged, a known rewrite with checked input types, or
requiring review. It should report a function name and JSON path for every
unresolved case. Never perform a global search and replace.

## Keep text analysis reproducible

The 0.2 `terms` algorithm includes English and Russian stop words and Russian
suffix rules. Keep it reproducible for old agents. For the next format,
propose a language-neutral tokenizer and separately identified, versioned
analysis rules. A migrated file using the old behavior must name the frozen
0.2 rules explicitly. An implementation without those rules should report
the missing capability before activation. A device locale or a host's
private stop-word list cannot silently change retrieval or seed ranking.
The identifier syntax and Unicode baseline still need review.

## Roll out without losing a story

1. **Keep the old reader.** Select the interpreter from the declared file
   format. Retain the exact old file, policy, control selections and path.
2. **Convert a separate candidate.** Report all rewrites and unresolved
   cases. Validate the candidate under the target grammar. Stop on unknown
   operations. A version bump alone cannot convert a file.
3. **Compare on synthetic paths first.** Run the [paired cases](../../tests/agents/0.2/expressions.json)
   and replay the four examples with fixed model answers. Compare typed
   values, omissions, rejected writes, patch keys, panel rows, evidence,
   visibility, disclosure and narrator text. No live model call is needed.
4. **Review and authorize.** A change of evaluator changes the program
   identity even if the function text is identical. Include the semantics
   version in the storage boundary. The 0.2 [update checks](../../spec/agents/0.2/spec.md#22-updating-an-installed-agent)
   alone cannot certify cross-language equivalence. Until a version-aware
   compatibility check exists, start separately and retain the old history.
   Never run a candidate on private rows during preview.
5. **Copy only after a supported check and explicit consent.** Never combine
   histories, overwrite a destination, transfer queued runs or copy delivery
   receipts. Keep each patch on its original swipe. Reopen an existing
   destination unchanged. Failure or cancellation leaves the old file and
   history usable. Restoring it selects its original interpreter and records.

## Acceptance checks for a converter

Run the following on an isolated candidate with fixed inputs. These are
migration goals for a future implementation.

| Source intent | Inputs | Required result |
| --- | --- | --- |
| Reuse an ID before allocating | missing, null, `""`, `"0"`, `"P7"` | With an allocator returning `"P1"`, expect `"P1"` three times, then `"0"` and `"P7"`. The allocator runs only in the first three cases. |
| Convert `Promises.active` | `"open"`, `"overdue"`, `"kept"`, null, missing | Expect true, true, false, false, false. An evaluated list passed to target `contains` must fail. Text `contains("overdue","due")` remains true. |
| Check ID membership | `"01"` in the ID list `["1"]` | Exact membership is false. Flag an unguarded rewrite to coercive `in`. |
| Measure `$r.tags` | missing, null, `[]`, `["a","b"]`, false | Target `len` returns 0, 0, 0, 2, then fails. A missing member stays absent after measuring it. |
| Read `"$r.x"` | `r` is `"tea"`, `{}`, `{"x":null}`, `{"x":0}` | ME yields absence, absence, null, zero. No type fault. Repeat through `get` and a helper. |
| Evaluate `+` | no operands, `"02"` alone, `1,"02",3`, `1,true,3`, `1e308,1e308,-1e308` | Expect 0, 2, 6, type failure and overflow failure. A failure leaves every record untouched. |
| Preserve addition order and bounds | `1e16,-1e16,1`, then 128 ones, then 129 ones | Expect 1, then 128. Reject the last expression before evaluation. |
| Check an exact ID | `{"01":"old","1":"new"}` | Lookup of `"01"` returns `"old"`. No comparison merges the two keys. |
| Apply a partial patch | missing P1, null P1, valued P1 | Preserve, delete and replace respectively. Test the alternate swipe after each operation. |
| Reject a faulty patch | P2 update plus an invalid multiplication inside `try` | Leave both P1 and P2 untouched. Repeat with an invalid comparison and an exhausted budget. |
| Distinguish rejection from failure | `require` inside `try`, then the same uncaught rejection | Only the caught case evaluates the fallback. Neither writes a partial patch. |
| Check ID warnings | Two known IDs compared with `==` or `!=`, then `same_text` and map lookup | Warn only for the first two. No diagnostic contains a record value. |
| Check the binding | New Logic revision installed, old Agents file unchanged | Run with its original rules or decline activation. |
| Validate unreachable code | `random`, `pick` or `matches` in an unused branch | Reject the program at load time. |
| Read elapsed minutes | zero supplied, fallback 8 | Preserve zero if it is an explicit reading. A missing reading uses 8. Flag a legacy rule that treats both as missing instead of changing it silently. |
| Check a length limit | `"🍒"` | One code point for an author limit and two UTF-16 units for a wire limit. |
| Read a model answer | `["@next","P2"]` or `"{{ char }}"` as data | Return the value unchanged. No second evaluation or template pass. |

[Decision 0013 sets the release requirements](../../decisions/0013-memory-expression-values.md#before-the-next-agents-format-is-released).
Before release, at least two independent implementations must replay the
same histories and match the expected target results. The current comparison
corpus measures the two existing languages only.
