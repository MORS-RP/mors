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
- Converter: logit bias, reasoning levels and delivery hints cross between SillyTavern and MORS. A preset that carries
  its bias lists gets `sampling.bias` (token-number entries stay in `native`); all reasoning levels except
  SillyTavern's default `auto` map to `reasoning_effort`; "squash system messages" becomes
  `delivery.merge_system_messages` and names in the completion object `delivery.names_field`. On export the bias list
  is restored under its name, and the notes say to add it in SillyTavern's Logit Bias panel.
- Converter: in a SillyTavern lorebook group with "prioritize inclusion" entries, every member now picks by order
  (a MORS group has one rule); the original flags come back on export.
- Checker, for the 2026-12-23 revisions: nested braced counts multiply to at most 1,000 and no count is above 1,000
  in lorebook regex triggers and literal `matches()` patterns; comment tags count as nothing in the portable checks;
  a tag inside any braces or a group opener, and a run of three `{`, are `logic.parse`; `==` between a multi-select
  option and one value is a `logic.type` warning; `override` on the history block is `block.override_ignored`; broken
  lorebook parents are `lore.lint` warnings and the entry still works; one finding per entry for duplicate ids,
  parent cycles and zero weights, which are checked only in books without a namespace and groups that pick by
  weight; members of a group that pick differently get `group_select`; a repeated regex flag is reported.
- `tools/validate.py` also validates the lore fixture books and checks every case's book paths.
- All schemas accept `$schema` (the URL of the schema, for editors; engines ignore it). The Preset schema no longer
  accepts unknown top-level members: an app's data goes in `native` or `extensions`, which is now declared, so a
  misspelt member is a schema violation (as in Lore). Every example, fixture and converted public preset still passes.
- Checker, lorebook edge cases (Lore §3.1, §3.2): a reserved name is reported once per entry and once for the rest of
  the book; a book that fails the schema outside `entries` is not checked entry by entry; entries the schema refuses
  never give a group its `select`; findings on an entry without a usable id carry its `index`.
- Checker: the `empty_match` lint for a lorebook regex trigger that matches the empty string; Lore schema findings
  are `lore.invalid` with `check` `schema`, and an entry's finding carries its `index`.
- `mors-check --format github|sarif|json`: workflow annotations on the lines of the files, SARIF 2.1.0 (checked against
  the OASIS schema), or the report as JSON. A GitHub Action, `actions/check`, runs it on a repository's files.
- Checker, for the round-2 revisions: the multi-select lint points at the operator; profiles come only from parsed
  MORS Logic and the members Preset §13 names (descriptions no longer count); a passing transform marked `native` gets
  the info note; `lore.unbound_anchor` at `/blocks`; a history block that repeats an id counts as absent, and an
  invalid placement switch counts only by its `default`; `group_select` once per differing member.
- Checker: expressions are parsed, so a syntax error is `logic.parse` at the position Preset §14 gives (one error
  per expression, the earliest); a history block with a load error counts as absent for `block.depth_without_history`,
  which now names `/blocks/<i>/placement`; lorebooks get one `regex_pattern` per entry, and a group's `select` comes
  from its first valid member. Checked against all 646 Logic rows and the revision 4 cases.
- npm: the checker and converters become the package `@mors-rp/tools` (was the private `@mors-rp/check`); it carries
  its own copy of the schemas and has no install scripts. `@mors-rp/schemas` is ready too. GitHub Actions stages both
  with provenance when an `npm-v<version>` tag is pushed; an editor approves them with 2FA before they go public.
- Converter: a MORS lorebook becomes a Character Card V3 lorebook (`spec: lorebook_v3`; `mors-convert --to card-book`,
  "Put it in a character card" on the check page), and such files are read back. Card lorebooks keep `character_filter`.
- Checker: `[[…]]` slots that an app extension fills in are named: a warning on SillyTavern presets, a "doesn't carry
  over" note when converting, and a note on MORS blocks that still contain them (other apps send them as written).
- Trace 0.2: the informative mapping from one implementation's internal types (old §7) is removed; Open questions is
  now §7. Docs name implementations neutrally.

## Lore 0.1 (draft) — revision 3, 2026-12-23
- Answers the first independent implementation's notes on revision 2. No expectation of a merged case changes.
- Decided:
  - `group_select` is reported once for each member whose `select` differs from the group's, with its ref;
  - an entry that is both disabled and invalid is reported `invalid`;
  - another recursion pass runs only if an entry that has not been a candidate can still be woken (enabled, valid,
    not suppressed, with a route that works in a later pass, and allowed by its `max_recursion`);
  - lints apply to invalid entries too;
  - a `context_fraction` budget is the product rounded down as an IEEE-754 double.
- Clarified, as the cases already read them: `fixed` costs list every entry of every bound book; the `slot` feature
  of `lore.unsupported` names `at_depth` and `named` placements; static-check refs, reserved names, parents with
  duplicated ids, `regex_errors` for faulty flags, entries of unbound books; an empty `at_depth` entry gives no
  message; the fallback of an unplaced anchor applies only if the fallback is placed.

## Trace 0.2 (draft) — revision 3, 2026-12-23
- Required under `portable`: the reasons `invalid`, `window`, `greeting`, `manual_not_requested` and
  `unsupported_condition`; the vias `regex`, `tag`, `semantic` and `manual` stay policy-optional.
- Field rules for `pass`, `matched_keys`, `cost.left`, `budget.used` and `budget.limit`; the worked example follows them.

## Preset 0.1 (draft) — revision 5, 2026-12-23
- Answers the first independent implementation's notes on revision 4. No expectation of a merged case or Logic row
  changes.
- Decided:
  - during assembly, `block.depth_without_history` is reported only when there is no valid history block and at least
    one depth insertion (a block, the card's depth prompt or a lore `at_depth` entry) is placed;
  - a transform whose `find` does nothing because all its tags give `""` stops like a false `when`: its `replace`
    tags are not evaluated.
- `lore.unbound_anchor` has normative `data.slot` and `data.fallback` (as Lore §6.8) and the path `/blocks` in its
  load form; the info-level `transform.not_portable` points at the transform's `profile`.
- §14 lists the load diagnostics explicitly, and the two codes that also have a run form.
- Clarified: `block.override_ignored` for every history-source block; the §4.1 multi-select lint points at the
  operator; the `matches()` product rule passes through groups and through `*`, `+` and `?`, with one error per
  pattern; "does not parse" in §13 means a syntax error; a lore entry a prompt transform empties gives no message;
  `merge` with `null` on both sides; the `state.replay` path.

## Tests, 2026-12-23 (round 2)
- `tests/FORMAT.md`: the expected item shapes (`blocks`, `captures`, `draws`, `writes`, `picks`, `removed`,
  `snapshot`, `staged`, `state_after`, a continue's `commit`, `pos`); a schema violation is listed without `path` or
  `pos`; the `state.replay` path example; the Lore rules for `costs` and `passes`.

## Lore 0.1 (draft) — revision 2, 2026-12-23
- Answers the notes of the first independent implementation (96 points on the algorithm, plus Annex A and the case
  formats). Section numbers are stable; new: §3.2 Connection data, §6.8 Diagnostics, §6.9 Decisions in a trace.
- Decided:
  - text recursion doesn't depend on `scan.sources`: entries with `triggerable_by_lore` match the lore buffer from
    pass 1 on; `lore` in `sources` is accepted and has no effect in 0.1;
  - a broken `parent` (unknown id or a cycle) is a `lore.lint` warning; the entry ignores it and still works;
  - the schema is strict: unknown members are not allowed, app data goes in `extensions` (§4.3 no longer promises
    to keep unknown members);
  - `zero_weights` invalidates only in a book without a namespace, for a group that picks by weight; other zero
    totals use the run-time rule of §6.7;
  - an invalid entry is reported at eligibility with the Trace reason `invalid` (`regex_errors` lists failing
    patterns);
  - the activation history records the admitted set; "activated" (passed selection) and "admitted" (passed the
    budget) each mean one thing;
  - a weighted group of a book without a namespace rolls at `"lgroup" ␀ binding ␀ name ␀ pass`.
- Confirmed against the literal text: sticky entries keep their group; `chat` is scanned only when listed in
  `sources`; default values don't count as using a condition; a sticky entry doesn't renew itself.
- Settled, as the cases already read them: passes are numbered from 0; `max_recursion: 0` also stops tags;
  budget-exempt entries spend budget; diagnostics and their levels (§6.8); one finding per invalid entry and check;
  `budget_units` is left to the schema; a repeated regex flag fails `regex_pattern`; backtracking matchers run
  regex triggers under a time budget (`lore.regex_timeout`); connection data as in Preset §12; the roll constants are
  written out.
- Author's Note slots: a preset block that names one takes its entries while the note is in the prompt; entries
  dropped with the note are `unbound_slot` in a trace, with no diagnostic; append slots join as field, `"\n\n"`, slot
  text; dropped entries are not transformed.
- Regex triggers follow Preset 0.1 `matches()`: no braced number above 1,000, nested plain groups around a broad atom
  count as broad wildcards, and nested counted repeats multiply to at most 1,000.
- Annex A is one `native:sillytavern` annex for SillyTavern and its forks, with a column naming the snapshot or
  source reading behind each row.

## Preset 0.1 (draft) — revision 4, 2026-12-23
- Answers the first independent implementation's notes on revision 3 (51 points and 17 readings). Decided:
  - a continue keeps its snapshot rule (manual commits in, the capture part out); the text now says why;
  - every item counts for derived profiles, valid or not; text that doesn't parse adds nothing;
  - a schema-invalid preset is refused as a whole in 0.1;
  - validators MUST give three warnings that were optional: an unplaced character anchor (§6.3), `override` on the
    history block (new code `block.override_ignored`), and `==` / `!=` between a multi-select option and a string
    (`logic.type`);
  - `merge` treats `null` on either side as `{}`;
  - `matches()`: along any chain of nested braced quantifiers the counts multiply to at most 1,000; an
    automaton-based matcher runs every allowed pattern in linear time, and a backtracking one runs each call under a
    time budget.
- Clarified, as the fixtures already read them: capture failure reasons (new `not_bool`), tag positions judged by the
  `u` flag's syntax, a run of three `{` starts the tag at the first two, load-error positions, what an engine that
  still runs an invalid preset skips, limits, and the `mix64` constants in §7.7.
- §6.3 rewritten for Author's Note and append slots (see Lore revision 2).
- New fields: `sampling.bias` (logit bias as text, values from −100 to 100); `reasoning_effort` gains `auto`, `min`
  and `max`; a top-level `delivery` object with two hints for the adapter, `merge_system_messages` and
  `names_field`. None of them changes the assembled messages.
- Schema: an empty string in a transform's `trim` list is allowed (the text already ignored it).

## Trace 0.2 (draft) — revision 2, 2026-12-23
- New eligibility reason `invalid`, for entries a static check invalidated (`regex_errors` keeps the failing
  patterns).
- Timer counts follow the policy: generations under `portable` (Lore §6.4), chat messages under `native:sillytavern`.
- The portable policy's step-to-stage table lives in Lore §6.9; `unsupported_condition` is required under `portable`;
  `unbound_slot` also covers Author's Note entries dropped with the note; field rules for `pass`, `matched_keys`,
  `woken_by`, `group.name`, `cost.left`, `budget.used` and `regex_errors`.

## Tests, 2026-12-23
- `tests/FORMAT.md`: the members proposed with the Preset revision 3 fixtures are adopted, and so are the two Lore
  formats (`mors.lore.case`, `mors.lore.roll-cases`; decision 0007 amended). `author_note` is explained in both case
  formats; the Preset case documents `author_note: null` and the Author's Note and append keys of `lore.anchors`.
- The held cases `lore-recursion-0-tags-01` and `lore-budget-exempt-02` are released. Cases that the revisions change
  (the two parent cases, local group roll addresses, `reason: "invalid"`) follow when the fixtures are regenerated.

## Preset 0.1 (draft) — revision 3, 2026-12-23
- Answers the 71 points the first independent implementation found in revision 2. Most adopt the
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
- Decided differently from that implementation's current behaviour, so it and some fixtures follow later:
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
