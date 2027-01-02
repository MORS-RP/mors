# 0013. Share value rules between Logic and Memory Expressions

Status: Accepted (direction), 2027-01-01.

A future Agents format will share selected value rules with a pinned
revision of Logic. The target grammar, operator spellings and conversion
rules remain under review. This decision releases no format and authorizes
no migration of saved Memory. Every 0.2 file keeps the
[Agents 0.2 rules](../spec/agents/0.2/spec.md#19-mors-memory-expressions-mors-me).

## Problem

Authors who write both prompts and Memory functions have to predict two
answers to the same question. For example, the string `"false"` is false
in a Logic condition and true in an Agents 0.2 Memory condition. Hosts
implement two sets of rules for truth, comparison and text output. An
agent can therefore show a different state from the one its prompt uses.

Changing those rules in place also has a cost. The four example agents
all choose an existing or fresh ID with `or`.
In Promises, `["or","$ctx.id",["@next","$ctx.ids"]]` can produce `"P1"`.
[Logic section 5](../spec/logic/0.1/spec.md#5-values-truthiness-and-comparison)
would give `true` for the analogous disjunction. An interpreter that
silently adopted the Logic rule could break the editor even if the
document, model output and history stayed identical.

This also affects data. Two records with string keys `"01"` and `"1"`
must remain distinct even though Logic compares those strings numerically.
In a [Memory patch](../spec/agents/0.2/spec.md#183-projection), omitting an
ID preserves its previous record. A null value at that ID removes it from
the default projection. Translating a missing read or a failed calculation
to null could turn a harmless edit into a deletion.

## Decision

1. Keep one template language under [0002](0002-no-executable-code.md)
   and [0008](0008-logic-module.md). Use Logic for declared templates and
   conditions, including agent prompts. ME is a bounded JSON expression
   language confined to declared Memory function bodies. It cannot grant
   access, execute input text or add a new template dialect. Preserve the
   separate [Scripted proposal](0011-code-in-agents.md).
2. Every Agents format that shares Logic rules must name the exact Logic
   version and revision it uses. The proposed first baseline is **Logic
   0.1 revision 2**. A later Logic revision or library upgrade never
   changes that selection. Share truth, comparison and successful results
   only for the [listed operations](../docs/reference/memory-migration.md#which-rules-would-be-shared).
   Adding a Logic function does not make it available in ME.
3. Preserve absence through ME path reads, helpers and patch construction.
   A field read on a scalar yields absence. ME handles `len(absent)` as
   zero. Only when passing an authorized missing value into Logic does
   absence become null. Keep exact string identity for record IDs, edit
   targets and patch keys. Warn authors about coercive ID comparisons.
4. Keep ME failure handling. When a **shared operation** on JSON values
   would report `logic.type`, fail the entire ME evaluation. Its diagnostic
   result, whether null or false, cannot become data. This rule does not
   import Logic's path access semantics. Only an explicit `require` rejection
   can select a `try` fallback. No failed evaluation can commit even part
   of a patch.
5. Select semantics by the declared agent format before parsing bodies.
   Never infer a version from a function name, an installed library version
   or `agent_version`. Keep a 0.2 reader while files and histories need it.
   An unsupported document stays inactive. An engine cannot retry it under
   another grammar.
6. Retain the ME JSON syntax, functions, bindings, collection operations,
   limits and host entry points. Logic conformance alone requires no ME
   implementation. For example, ME can retain its variadic `+` while
   applying Logic's numeric checks at each addition. Hosts may share
   evaluator primitives or implement the two languages independently.
   No common implementation language, bytecode, runtime package or
   additional model call is required.

The [draft migration plan](../docs/reference/memory-migration.md) illustrates
specific rewrites, text analysis and checks for existing Memory. Its
examples describe the proposed target syntax.

## Alternatives considered

- Treating ME as a JSON spelling of current Logic would change results and
  leave no representation for user-defined helpers, object construction,
  higher-order collection operations or recoverable rejection.
- Keeping the two value models indefinitely preserves old documents but
  makes every author and implementation learn two kinds of truth, equality
  and length. Versioned migration lets them choose when to change.
- Changing Logic to match ME would break condition behavior in existing
  templates, including textual state values such as `"false"`.

## Before the next Agents format is released

The [paired cases](../tests/agents/0.2/expressions.json) describe today's
engines. Release of the next format requires all of the following.

1. Specify the target grammar, pinned Logic revision, failure behavior and
   diagnostics. Supply migration fixtures with expected results, including
   the [patch and failure cases](../docs/reference/memory-migration.md#protect-the-whole-patch).
2. Review the [four converted examples](../docs/reference/memory-migration.md#audit-the-four-examples)
   and run the [converter checks](../docs/reference/memory-migration.md#acceptance-checks-for-a-converter).
3. Replay the same synthetic histories and selected swipes with fixed model
   answers on at least two independent implementations. Both must match
   the expected records, rejected writes, panel results and disclosures.
   Two apps using the same interpreter count as one implementation.
