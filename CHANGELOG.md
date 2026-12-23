# Changelog

Each module is versioned separately. Drafts change without notice until published.

## Unreleased
- Lore 0.1: section 7.1 maps Marinara Engine and Lumiverse.
- All modules: versions are named by module and number ("Lore 0.1"), no more "v0"; schema descriptions point at the spec paths in this repository.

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
