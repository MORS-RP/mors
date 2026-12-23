# Changelog

Each module is versioned separately. Drafts change without notice until published.

## Unreleased
- Lore 0.1: section 7.1 maps Marinara Engine and Lumiverse.
- All modules: versions are named by module and number ("Lore 0.1"), no more "v0"; schema descriptions point at the spec paths in this repository.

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
