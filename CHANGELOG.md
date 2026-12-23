# Changelog

Each module is versioned separately. Drafts change without notice until published.

## Unreleased
- Lore 0.1: section 7.1 maps Marinara Engine and Lumiverse.
- All modules: versions are named by module and number ("Lore 0.1"), no more "v0"; schema descriptions point at the spec paths in this repository.
- Converter, SillyTavern ↔ MORS (issue #5), checked on SillyTavern 1.20.1's own macro engine with eight public presets:
  - SillyTavern -> MORS follows the default engine more closely: comments may contain macros; an unclosed `{{` is
    text; arguments are trimmed; a macro that has all its arguments opens no scope; `{{setvar::x}}` without a value
    stays text; shorthand operators (`{{.x == v}}`, `+=`, `-=`, `++`, `--`, `??`, `||`, `??=`, `||=`) and variable names
    built from other macros are translated; `{{#setvar}}` keeps its spaces; a variable set before anything reads it
    is a turn value even if added to later; the continue nudge is kept while continue prefill is on.
  - MORS -> SillyTavern keeps chat state in SillyTavern chat variables (state level S1) instead of starting values,
    with `{{#if}}` for conditions on it; turn values that hold macros keep them; regex replacements and `{{trim}}` come
    back as written; regex script ids and variable names are restored from `native`.
  - Check page: "pick up to N" is enforced before download; the switched-on count reads the 100001 prompt list.
- Converter: captures cross to SillyTavern and back. A capture that sets a value becomes a regex script on the
  model's replies that fills a chat variable and removes the tag; a SillyTavern tracker script of that shape becomes
  a MORS capture. Captures that add, append or change lists stay out (SillyTavern reruns reply scripts while
  streaming) and are listed.
- Tests: the native lore snapshots are named for the build they were taken from, `native:sillybunny@3021edcae`
  (`tests/lore/native/sillybunny/`); snapshots of SillyTavern itself will get `native:sillytavern@<version>`.
  Trace 0.2's policy example now reads `native:sillytavern@1.20.1`.
- Checker: MORS presets export to SillyTavern chat completion presets with the reader's answers built in
  (`mors-convert --questions`, `--select`; "Use it in SillyTavern" on the check page). The export runs at state level
  S0 and names what it can't carry.

## Preset 0.1 (draft) — revision 3, 2026-12-23
- Answers the 71 points rp-core found in revision 2 (its `feedback/preset-0.1-rev2-notes.md`). Most adopt the
  reading the regenerated fixtures already use, so no fixture changes:
  - one trace reason per block, in a fixed order; a `keep_empty` wrapper over an empty source emits an empty message
    without evaluating its content; the history block is exempt from `source_empty` and can be `trimmed`;
  - an invalid history block counts as absent; depth insertions without a history run deepest first;
  - whitespace is what `String.prototype.trim` removes; template keys are 1–64 characters;
  - `\u{…}` takes 1–6 hex digits in the grammar too; postfix examples; no unary `+`;
  - load errors point at the first character of the offending token;
  - indexing `null` is silent; `.x` on a boolean warns; without a clock every `time` member is `null`;
  - a numeric string that is not a finite double is not numeric; membership against maps and strings;
  - `min(list)`, and `min()` is a load error; `get` on a non-map; `number()` is silent;
  - a disallowed literal `matches()` pattern is `logic.parse`; dice notation as a regex, with `dS`;
  - limits named for `data.limit`, any built value measured, the work bound's units; a `when` or transform tag that
    hits a limit;
  - `gen.type` keeps the requested type; a continue's partial text counts toward the budget;
  - stopped replies and stopped continues; `merge` needs maps on both sides; a failed `as` fails the operation;
    list operations on `null` store a list; `patch` on `null`; stored text without the prefill;
  - `capture.error` data (0-based `match` and `op`, a reason list); picks a continue stages itself; carried template
    ops that no longer apply; `state.replay` ids; S0 reports per capture; manual commits on any message;
  - a transform whose `when` is false evaluates nothing further; a `find` that is empty after interpolation does
    nothing;
  - the portable profile checks after replacing tags, refuses `\p`/`\u{}` without `u`, counts `(.)*` as broad, and
    has a fixed rule 2 parenthesis;
  - `transform.not_portable` levels; `reserved_name`; normative `data` members in §14; one condition at load and at
    run; Annex B describes the common splitter.
- Decided differently from rp-core's current behaviour, so rp-core and some fixtures follow later:
  - an option `when` may use `opt` only as `opt.<id>`;
  - a continue's snapshot includes the target's manual commits;
  - profiles are cumulative (State brings Logic), with a `preset.profiles` warning;
  - tags in `find` may stand only where an atom may;
  - capture timeouts are `capture.error` only, with one budget per capture;
  - `as` is not allowed on `append` (schema change);
  - only valid transforms count for `requires.transforms: "portable"`;
  - capture `as: "bool"` accepts `true/false/yes/no/on/off/1/0` and fails on anything else (was truthiness);
  - `matches()` patterns have no braced number above 1,000 (transforms keep 1,000,000);
  - reserved connection names are not checked where the creator chooses the names: placement-switch `cases` keys
    and inside a variable's `default`.
- `tests/FORMAT.md` describes what the Logic table uses (annotations, inputs, expanders, `check` contexts), stopped
  replies, `commit: null`, partial state and history commits.

## Lore 0.1 (draft) — revision of 2026-12-23
- Applies the findings both reviews agreed on and the editors' decisions: execution policy section (portable vs
  native annexes); regex triggers limited to the linear-time subset of Preset `matches()`; retrieval as evidence
  instead of a `semantic` trigger; slots aligned with MORS Preset (Author's Note, prompt top/bottom, before chat,
  personality/scenario append); `delay` replaced by `window.min_messages`; timers derived from the path's activation
  history; name substitution only (Preset §6.4); static checks; unsupported conditions suppress an entry instead of
  being ignored; three conformance claims; `mors.lore.case` format.
- Decisions: probability before groups; skip-and-continue budget; per-book budgets and `max_entries`; `always`
  entries stay evictable (`budget_exempt` is explicit); `max_recursion: "unlimited"`; Lumiverse OR secondary maps to
  a second trigger; `prefix` keys; book `joiner`; word boundaries next to scripts without spaces; default scan depth
  2; one pool with binding ranks and (binding, id) identity; tags and groups local unless a shared `namespace`;
  unplaced named outlets are dropped; addressed randomness; `greetings` condition; Keyword + diagnostics is the first
  stable target; one language per entry; filters and counters wait for the state module; Annex A
  `native:sillytavern` notes.
- Preset 0.1 §6.3 follows: unplaced named outlets are dropped; personality/scenario append; Author's Note slots.

## Preset 0.1 (draft) — revision of 2026-12-23
- About 150 clarifications from the first independent implementation: static checks and their codes, option
  resolution and invalid selections, card overrides, depth ordering, lore anchor fallback, name substitution scope,
  tag syntax and whitespace, numeric strings, equality and membership, function edge cases, degenerate random calls,
  which roots each expression may read, what an engine skips, limits and a work bound, generation targets,
  budget trimming, capture operations and failures, the commit's form, replay, reprocess and manual commits,
  transform evaluation, escaping in `find`, `$` tokens, the portable profile's rules and the time budget, the trace
  content for 0.3, Annex B (splitting examples).
- Decisions: block `#set` / `/set` lines are standalone; whitespace-only sources are empty; any source block with
  empty text reports `source_empty`; numeric strings may carry a sign; `null` counts as 0 / `{}` / `[]` / `""` in
  capture operations; a failed capture set strips nothing; `continue` keeps the template part and picks; example
  dialogues are given pre-split; postfix on number literals is a parse error; `keys()` and map output both use
  UTF-16 order.
- Schema: flag patterns without backreferences (repeats are a text rule); capture `pattern` length left to the text
  (UTF-16 units).

## Preset 0.1 (draft) — 2026-12-22
- First draft: options with cardinality, blocks, sources and wrappers, MORS Logic, assembly algorithm, chat state with
  captures and per-reply commits (S0/S1/S2), edits and reprocessing, regex transforms with a portable profile,
  security rules, conformance profiles, diagnostics, mapping annex.

## Trace 0.2 (draft) — 2026-12-22
- Stage model, accounting, diagnostics, run source and filter, `woken_by`, routed/dropped reasons, RFC 8785
  canonical form, human rendering guidance.

## Lore 0.1 (draft) — 2026-12-22
- First draft with errata from two reviews.
