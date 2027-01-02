# Conformance tests

Fixtures every implementation runs. Formats: [FORMAT.md](FORMAT.md). All fixtures are original material, CC0.

## Preset

- `preset/cases/*.case.json`: one hundred and thirty-five generation cases:
  - Lantern (a normal generation);
  - options (`ferry-options-01`);
  - layout (`lighthouse-layout-01`, wrappers over empty sources);
  - transforms (`signpost-transforms-01`);
  - state (`ledger-state-01`), a case `state` with history commits replayed on top (`ledger-resume-01`) and
    continue (`ledger-continue-01`);
  - Logic in assembly (`tinker-logic-01`, standalone block `{{#set}}` / `{{/set}}` lines);
  - capture operations on `null` chat variables (`kettle-null-ops-01`);
  - a capture that fails on its own, keeping its tag, beside one that applies and strips (`lock-capture-fail-01`);
  - a stopped reply the host keeps (`lock-stopped-01`);
  - whitespace-only sources and `keep_empty` (`quay-empty-sources-01`);
  - depth insertions without a history block, from the card and lore (`toll-no-history-01`) and from depth
    placements in the preset (`toll-depth-blocks-01`);
  - the §6.3 lore slots of the 01fa16b revision: append slots, Author's Note slots and a dropped named outlet
    (`wharf-lore-slots-01`), and the same with the Author's Note left out (`wharf-note-off-01`);
  - added for the spec revision 3 text (2026-12-23):
    - a continue whose target has manual commits (§8.2, §9.4 Continue, §9.6): in order, as text the captures
      don't see, without a commit of its own, one that applies only after the new commit, and one that never
      applies (`ledger-continue-manual-01` to `-05`);
    - capture conversion `as: "bool"` (§9.4): accepted words, trimming and ASCII case (`beacon-bool-01`), and
      values outside the list that fail their capture (`beacon-bool-fail-01`, `-02`);
    - the capture failure reasons `not_a_map`, `path`, `json` and `patch` (§9.4 step 3) (`pier-capture-reasons-01`
      to `-04`);
    - the portable checks of §10.4 on transforms: `\p` / `\P` / `\u{…}` without `u`, group-wrapped broad
      wildcards (`buoy-portable-01`, nested group shapes in `-02`); `requires.transforms: "portable"` counting valid
      transforms only (`buoy-requires-01`, `-02`); tags in `find` outside an atom position and malformed tags in
      `find` / `replace` (`buoy-tags-01`, `-02`);
    - non-portable captures (`quay-capture-escapes-01`);
    - reserved member names in the places §12 exempts (`gate-reserved-exempt-01`), and the `data.check` names
      of `preset.invalid` (§14) for static checks and schema failures (`gate-invalid-01` to `-03`,
      `gate-schema-01`, `-02`);
    - derived profiles and the `preset.profiles` warning (§13) (`tide-profiles-01` to `-09`);
    - a non-integer number option, reason `range` (`ferry-options-02`);
  - added for the spec revision 4 text (2026-12-23):
    - `override` on the history block, ignored with the load warning `block.override_ignored` (§5.3, §14)
      (`crane-override-01`);
    - a preset that places neither character anchor: the load warning `lore.unbound_anchor`, alone and together
      with the assembly's own report for an unplaced anchor that has entries (§6.3, §14) (`jetty-anchor-01`, `-02`);
    - the load lint on `==` / `!=` between a multi-select `opt.<id>` and a string literal (§4.1)
      (`tally-multi-01`);
    - a display transform whose `find` is made only of tags that give `""` (§10.3) (`slipway-display-01`);
    - `merge` with a `null` source (§9.4) (`skiff-merge-null-01`);
    - `block.depth_without_history` at load and per assembly when the only history block is invalid (§5.4, §14)
      (`berth-depth-01`);
    - dropped lore entries are not transformed (§6.3) (`brine-dropped-01`);
    - the hints `sampling.bias`, `reasoning_effort: "auto"` and `delivery`, and an empty string in `trim` (§10.3,
      §12) (`pennant-hints-01`), and schema failures of the new members (`gate-schema-03` to `-06`);
  - added for the spec revision 5 text (2026-12-23):
    - a valid history block that does not run and a depth block: the insertion stands where the history block
      stands, and neither form of `block.depth_without_history` is reported (§5.4, §14)
      (`pilings-history-off-01`);
    - an invalid placement switch (its `by` names a multi-select choice) with depth cases and a `sequence` default
      in a preset without a history block: the switch uses its default, and no `block.depth_without_history` at
      load or at run (§7.8, §14) (`pilings-switch-default-01`);
    - `find`s made only of tags that give `""` (a comment tag alone, an empty output tag) do not evaluate their
      `replace` tags, while a literal `find` that does not match still does (§10.2, §10.3)
      (`pilings-quiet-find-01`);
    - an `at_depth` lore entry that is empty, or that a prompt transform empties, gives no message (§6.3)
      (`pilings-empty-depth-01`);
  - added for the spec revision 6 text (2026-12-24):
    - the first cases with a preset `budget` (§8.3; the case's `budget` gives `limit_tokens` and
      `tokenizer: "codepoints/4"`): history trimmed down to `keep_min_messages`, `removed` listing
      the history removed as one range `{kind: "history", from, to, count}` (`hawser-budget-history-01`); depth insertions that survive the
      trimming and are placed against the history that is left (`hawser-budget-relayout-01`; laying the list out
      again from scratch and deleting from the first layout give the same list there); example dialogues removed whole, last first,
      `{kind: "examples", index}` (`hawser-budget-examples-01`), until the examples block loses all its messages and
      gets `trimmed` (`hawser-budget-examples-02`); a list still too long after everything allowed is removed,
      `budget.overflow` (`hawser-budget-overflow-01`); `trim_order: ["examples", "history"]`
      (`hawser-budget-order-01`); `keep_min_messages: 0` with the history block `trimmed` (`hawser-budget-keep0-01`);
      a budget that nothing needs to trim, `removed: []` (`hawser-budget-none-01`). Every message's length in code
      points is a multiple of 4; the limit of every case that trims lies strictly between two totals the removals can
      reach, the overflow limit strictly below the smallest one, and the limit of `hawser-budget-none-01` above the
      untrimmed total;
    - no valid history block, and only depth sources that give no message: lore `at_depth` entries that are empty or
      that a prompt transform empties (`hawser-depth-empty-01`), a card depth prompt `""` (`hawser-depth-empty-02`),
      depth blocks that contribute nothing (`hawser-depth-empty-03`, the load form only): no run form of
      `block.depth_without_history` (§5.4, §6.2, §6.3); a depth prompt of one space is text and gives one
      (`hawser-depth-space-01`);
    - unplaced slots and an outlet whose only entries give no text, falling back and dropped: `lore.unbound_anchor`
      with its `slot` and `fallback` (§6.3, §14) (`hawser-unbound-empty-01`); an ordinary anchor whose only entry is
      empty, with neither character anchor placed: dropped, the run form with `fallback` `null` beside the load form
      (`jetty-anchor-03`);
    - switch keys that are not values of a single-choice `by`: `placement_switch` at
      `/blocks/<i>/placement/cases/<value>` (§5.4, §14) (`hawser-switch-key-01`);
    - the strict root (§3, §7.8, §12): a misspelt top-level member (`gate-schema-07`) and an `extensions` key outside
      the `<vendor>.<name>` pattern (`gate-schema-08`) give one `preset.invalid` `schema` and nothing runs; a preset
      that carries `$schema` and a well-formed `extensions` key runs normally (`hawser-schema-01`);
    - captures that did not run, `ran: false` and `no_match: true`, beside one that ran (FORMAT `captures`, §9.4)
      (`hawser-capture-idle-01`);
    - variable defaults of the wrong type: `logic.type` warnings at `/variables/<i>/default` (§9.2, §14)
      (`hawser-default-type-01`);
    - an option and a toggled block sharing an id: `duplicate_id` on the block (§4.4, §14) (`hawser-toggle-dup-01`);
  - added for the spec revision 7 and 8 text (2026-12-24):
    - budget cases that §8.3 now decides: a list exactly at the limit fits (`hawser-budget-exact-01`);
      `trim_order: ["history"]` and `trim_order: []` (`hawser-budget-order-02`, `-03`); a greeting as the oldest
      history message, removed like any other (`hawser-budget-greeting-01`); a depth insertion standing between the
      history messages when `keep_min_messages` binds, not counted toward it (`hawser-budget-depth-min-01`), and,
      after trimming, insertions whose depth equals or exceeds the number of history messages left, at the top,
      deepest first (`hawser-budget-depth-top-01`); a wrapper over examples and an examples block that an override
      replaces, one message each and never trimmed (`hawser-budget-wrapper-01`, `hawser-budget-override-01`); a
      history message that a prompt transform empties, which stays, counts toward `keep_min_messages` and is removed
      at cost 0 (`hawser-budget-emptied-01`); texts whose code-point counts are not multiples of 4, where rounding
      per message and rounding the whole list would remove different messages (`hawser-budget-rounding-01`); a
      continue under a budget with `names: "always"`, whose partial text is rendered as the history would render it,
      costed and never removed (§8.2) (`hawser-budget-continue-01`). `hawser-budget-order-02`, `-03` and
      `hawser-budget-override-01` end with `budget.overflow` while units the budget may not remove are left (§8.3
      counts them as no unit left);
    - one block per source (§5): a later block with the same card field, the same lore anchor or the same outlet is
      `duplicate_source` and skipped, while a different outlet is another source (`gate-source-01`); a later
      duplicate that would run while the earlier does not (`gate-source-02`); a second examples block whose
      `separator` and `names` differ, under a budget that removes a dialogue of the one examples block
      (`hawser-source-01`);
    - a file the schema refuses, still checked for reserved names and nothing else: `schema` and `reserved_name`
      for a top-level `api_key`, `reserved_name` inside `extensions`, nothing for a `default` or a repeated id
      (§12) (`gate-schema-09`);
    - two declarations of one variable: the first default counts, and the later, whose default has the wrong type,
      is `duplicate_variable` with no `logic.type` (§9.2) (`hawser-variable-dup-01`).
  - added for the spec revision 9 text (2026-12-25):
    - a prefill block with `starts_reply` (§9.4 Start of the reply, FORMAT `reply`): a normal turn whose `<sea>`
      capture match begins in the prefill text and ends in `R`, so the reply text, the capture ranges and the stored
      text all start with the prefill (`prefill-start-normal-01`); the same reply given with
      `includes_prefill: true`, every expectation equal (`prefill-start-included-01`); and a continue on which the
      flag has no effect, the captures re-running over the target's raw reply followed by `R`
      (`prefill-start-continue-01`);
    - a continue whose list ends with a prefill block's message and then the partial text, without
      `includes_prefill`: `R` is the continuation alone, and the captures and the stored text read the target's raw
      reply followed by it (§8.1, §8.2, §9.4) (`prefill-continue-01`);
    - an earlier lore block that is invalid (its `when` reads `turn`) and owns its anchor, so a later block naming the
      same anchor is `duplicate_source`, the anchor is not placed and its entry falls back to `after_character`,
      with the run form of `lore.unbound_anchor` (§5, §6.3) (`gate-source-03`);
    - a JSON object without `"format": "mors.preset"` that holds `proxy_password` inside `extensions`: one `schema`
      item and no `reserved_name` (§12) (`gate-schema-10`); and its control, the same document with `format` and
      `version` `0.2`, a MORS preset of another version that is checked for reserved names as any refused file is:
      `schema` and `reserved_name` (`gate-schema-11`);
    - continue partial texts (§8.2, §10.3): the `names: "always"` prefix of a history block that does not run on
      `continue` (`hawser-continue-names-01`); a prompt transform on the partial text that reads a variable the
      target's own capture part wrote, while the blocks read the snapshot without it (`hawser-continue-state-01`); a
      prompt transform with `depth: {max: 0}` that reaches both the newest history message and the partial text,
      both at distance 0 (`hawser-continue-depth-01`); and a partial text that a prompt transform empties, still
      emitted (`hawser-continue-emptied-01`);
    - a history message that a prompt transform empties under `names: "always"`, laid out with the prefix alone
      (§6.2) (`hawser-names-emptied-01`);
    - a greeting given as stored, its names already substituted, while the example messages get name substitution
      (§6.4, FORMAT) (`hawser-greeting-01`);
    - a hidden history message inside the removed range: not laid out, and not counted in the `removed` item's
      `count` (§6.2, §8.3, FORMAT `removed`) (`hawser-budget-hidden-01`).
  - added for the spec revision 14 text (2026-12-25):
    - the card's own prompts read in templates, `{{original}}` left as written, with overrides allowed and turned
      off (§7.3, §5.3) (`pulley-card-fields-01`, `-02`).
  - added for the spec revision 15 text (2026-12-25):
    - two independent captures, the second failing on its own while the first applies and strips (§9.4)
      (`pier-capture-split-01`);
    - an applied capture whose tag overlaps a failed capture's match: that tag stays, its other tag is stripped
      (§9.4 step 4) (`pier-capture-split-02`, with its preset inline).
  - added for the spec revision 16 text (2026-12-26), the host revision that adopts MORS State 0.1:
    - greeting and user captures inside a generation: the greeting's and the user message's commits in the history,
      read by the snapshot, and both captures listed with `ran: false` on the reply, whose `[CLOCK: …]` tag they
      leave alone (§9.4, §9.5) (`mooring-sources-01`);
    - the start-state order: start seeds, the greeting's active swipe (its seeds and greeting capture), then the
      start-state manual commit (§9.6) (`mooring-start-01`);
    - a template write of the wrong type refused with `logic.type`, a numeric string conformed (staged 8, recorded
      as written), and typed resolution of captures without `as`, one storing a number and one failing
      `not_numeric` (§9.2, §9.3, §9.4) (`mooring-typed-01`);
    - the `state` root in templates with a bound lorebook: block `when` reads the snapshot, block content the lore
      part; a write the owner allows, one it denies (`state.denied` at its target, with the block's id), and one to
      a namespace no bound owner holds (§7.3, §8.1 step 3, §9.3) (`mooring-state-root-01`);
    - `requires.state` with a window: S2 within window 10 against 20, within 20 against 20, and within 50 against
      plain `"S2"` (§9.6) (`mooring-window-01` to `-03`);
    - `state_instructions`, `state_label` and `state_rank` in blocks at S0, where they still work, with
      `state.unsupported` for the captures (§7.5, §9.6) (`mooring-instructions-01`);
    - a fold's manual commit whose `picks` answer a `pick` without a draw (§7.7, §9.7) (`mooring-fold-01`);
    - profiles: `requires.state` as an object counts as State, `state_version` alone does not, a non-empty `uses`
      does (§13) (`tide-profiles-10` to `-12`).
- `preset/presets/`: the presets they use (Lantern lives in `examples/preset/`); a preset with load errors is written
  inline in its case instead, so that every file here loads without load errors (some give warnings, such as
  `transform.not_portable` in `buoy.json`). The cases added for revisions 6, 7, 8 and 14 carry their presets inline;
  of those added for revision 9, the three `prefill-start-*` cases share `prefill-start.json` (a prefill block with
  `starts_reply`), and the others carry theirs inline. Of those added for revision 16, `mooring-sources-01`,
  `mooring-start-01` and `mooring-instructions-01` share `mooring.json` (a tracker with a greeting, a user and two
  reply captures, and declarations read with State's host functions); the others carry theirs inline, and
  `mooring-state-root-01` its lorebook in `books`.
- The MORS Logic table moved to [`logic/`](#logic) with MORS Logic 0.1.

First written by the first independent implementation from the Preset 0.1 draft text (expectations derived by hand,
then compared with that implementation and with an earlier sketch), and released here under CC0.

### Status

The fixtures follow the spec revision 17 text of 2026-12-26 (Preset spec sha256 `da2468d1…`, Preset schema
`57a65431…`, with the strict root; with MORS State spec `dd0e8400…` and schema `4d9afa6c…`, MORS Logic spec
`5b91c622…` (revision 2) and the Logic table `5b566884…`, Lore spec `b7fca6f8…` (revision 10) and schema
`cb00fa94…`, Trace 0.2 spec `a0c16f19…` (revision 6) and schema `f81debe6…`, Trace 0.3 spec `d5c53fab…` (draft)
and schema `87019fa0…`, and FORMAT.md `a8cc6c69…`). Preset revision 17, Lore revision 10 and the round 6 changes to the State,
Lore 0.2 and Trace 0.3 drafts and to FORMAT (2026-12-26) change no expectation: no case trims a card field it reads
mid-text (the one whose `scenario` holds only whitespace is `source_empty` either way), and the card's depth prompt,
which `hawser-depth-space-01` keeps as a space, is not trimmed (§6.4, §6.2), sends a prefill of several
messages to an adapter, mixes explicit and omitted ranks, writes two capture keys that expand alike, deletes from a
plain value, or records a lore anchor with a `role`; the FORMAT sentences on `hidden`, a continue's `display` and an
omitted `seed` state what the cases already do. (The State text pinned here also carries MORS Agents' AG-Q4, an
agent part applied operation by operation, which changes one State case and no Preset case: see [State](#state).) Preset revision 16 adopts MORS State 0.1: §9 points to
State, and a write whose value does not fit the declared type is refused instead of stored with a warning. Seven
cases change, each only by load warnings: their presets hold a `list` chat variable without `max` that a capture
writes, so each lists one `state.lint` with check `unbounded` per such variable (§9.2) at its declaration
(`beacon-bool-01`, `-fail-01`, `-fail-02`, `lantern-normal-01` and `lock-capture-fail-01`, `lock-stopped-01` one
each, `kettle-null-ops-01` four). Every case whose expectations K2 or typed resolution could touch (the five `pier-*`
cases with a `merge` into a number, `hawser-default-type-01`, `brine-dropped-01`, `pilings-quiet-find-01`,
`tally-multi-01`, and the seven above) was derived again from the revision 16 text, twice and blind, and adjudicated:
no other expectation changes, since no case writes a value of the wrong type with a template and no capture without
`as` sets a number or a boolean. The changed descriptions quote §9.2. The twelve new cases were made as before:
inputs first, a first derivation, two blind derivations from the text, adjudication item by item (the blind
derivations settled the id of a template write's `state.denied`, which §14 now states). The MORS Playground, run on
them, changed no expectation; it needed fixes of its own (run-time diagnostics of block content, the profiles of
§13, the id of that `state.denied`). Preset revision 15 makes each capture all or nothing on its own and records a commit's capture part
per capture: `captures` holds one capture record `{capture, ops}` per capture that applied, and `capture_errors` the
captures that failed. Every commit in the cases is reshaped into records, with the same operations grouped by the
capture that made them, in document order: the expected commits of eighteen cases and the history commits of
thirteen (`ledger-resume-01`'s history commit listed `coins` before `mood` and is now in document order, which
changes no state). The eight cases with `capture.error` were derived again by hand from the revision 15 text
(`beacon-bool-fail-01`, `-02`, `ledger-state-01`, `lock-capture-fail-01`, `pier-capture-reasons-01` to `-04`): in
the first four the reply's other captures now apply and strip, and in the pier cases the one failing capture is now
listed in `capture_errors` beside an empty `captures`; each description quotes the sentence that decides it. Two
cases are new (`pier-capture-split-01`, `-02`), derived the same way. An implementation run on them afterwards
changed no expectation. Preset revision 14 lets templates read the card's system prompt and post-history instructions
(`card.system_prompt`, `card.post_history`); two cases test them (`pulley-card-fields-01`, `-02`, derived by hand from
the text) and no expectation changes. Preset revision 13 adds the host sentences MORS Logic revision 2 asks for (the key-segment lint in an
item that has load errors, `choice_label` and `choice_text` with equal-valued choices, declared types and key-path
writes, the standalone-line rule in a transform `replace`) and changes no case expectation; MORS Logic revision 2
defines read records in §4, changes no row's expectation and adds 54 rows (see [Logic](#logic)).
Preset revision 11 and Lore revision 9 correct the informative mappings of other engines, and Lore revision 9
applies its section 7 converter rule to decorators that restrict activation; no expectation changes. Preset
revision 10 moves MORS Logic to its own module, and Lore revision 8 points to it; neither
changes a meaning or an expectation, and the Logic table moved to `logic/` with its rows unchanged byte for byte.
Preset revision 9 and Lore revision 7 change no expectation: the readings they settle were removed (below). Preset revision 8 and Lore revision 6 add the
sentences Trace 0.3 needs and change no expectation. Revision 7 changes no expectation: `hawser-budget-overflow-01`
now lists the trimmed `messages` and `hawser-capture-idle-01` lists `ops: []` on the captures that did not run. The
seven budget cases that remove history now list it as one `removed` range (FORMAT); their outcomes are the same. The
rows and cases added for revisions 3, 4 and 5 were derived by hand from the text of their revision, independently
twice, and the two derivations were adjudicated against the text before they were compared with any implementation;
readings that revision 4 now settles were removed from the older fixtures (among them the `reason` `not_bool` of a
failed `as: "bool"`, now listed, and the `path` members §14 now fixes in `gate-invalid-01` and
`quay-capture-escapes-01`). Revision 5 settles more of them, and they were removed too: the position and operand
order of the multi-select lint (`tally-multi-01` now lists `pos`), the load-only `block.override_ignored`
(`crane-override-01`), the `state.replay` path of a manual commit skipped whole (`ledger-continue-manual-04`, `-05`
now list it), which commit a continue's `commit` names (the six continue cases), `staged` of a stopped reply
(`lock-stopped-01`), the two `matches()` rows of revision 4, and the undeclared-read reading of `tide-profiles-09`.
The `lore.unbound_anchor` items now list what §14 fixes: `path` `/blocks` on the load form (`jetty-anchor-*`), and
the normative `data` and no `path` on the run form. Revision 6 changes no expectation; `pilings-switch-default-01`
and `gate-invalid-03` now list the `placement_switch` path §14 fixes, and the reading of the former is gone. The
twenty cases added for revision 6, the eight budget cases among them, were made the same way: inputs first, two
blind derivations from the text, adjudication item by item, and an implementation run on them only afterwards; none
carries a reading. A twenty-first, `jetty-anchor-03`, added after review, is `jetty-anchor-02` with its entry
emptied; its expectation follows from the §6.3 sentences its description quotes. The sixteen cases added for
revisions 7 and 8 were made the same way, and an implementation run on them afterwards changed no expectation. Three
of them, the budget cases that end in `budget.overflow` (`hawser-budget-order-02`, `-order-03`,
`hawser-budget-override-01`), carried a `reading` on that diagnostic; revision 9 states it in §8.3 ("once every kind
in `trim_order` has no unit left"), so the readings are gone and the four overflow cases quote that sentence.
The fourteen cases added for revision 9 were made the same way: inputs first, two blind derivations from the text,
adjudication item by item, and an implementation run on them afterwards changed no expectation.
`hawser-budget-hidden-01` carries a top-level `readings` entry because FORMAT defines no history member for a message
the host excludes from the prompt: it reads `"hidden": true`, the member name of Trace 0.3's `hide` event. Four more
carry a `readings` entry where the text is silent, each explained in its description: the trailing space of a name
prefix left alone (`hawser-names-emptied-01`), a literal `{{user}}` in a stored greeting read as text from a hand edit
(`hawser-greeting-01`), and `display`, which the two continue cases with a prefill block leave out
(`prefill-continue-01`, `prefill-start-continue-01`). Where the text does not decide a member, the case leaves it out
and its description says why.
`gate-source-03` was written with a reading on the position of its `logic.parse` item (a root a block `when` may
not read); MORS Logic revision 2 states it in §10 ("at the name"), so the reading is gone.

Where the text does not decide a point, the expectation rests on a reading, and the fixture says so: `reading` on an
expected item or a Logic row, or the case's top-level `readings` map. These are annotations and are never compared.
The Logic table states once, in its `description`, the position rules it follows and how its `data` names are read.
Preset §14 makes some `data` members normative (`reason` of `option.invalid_selection`; `reason`, `capture`, `match`
and `op` of `capture.error`; `limit` of `logic.limit`; `slot` and `fallback` of `lore.unbound_anchor` at run; `check`
of `preset.invalid`); conformance compares only those, and the cases list them. Other `data` members in the fixtures
(such as `check` on a `logic.parse` row) are informative.

Two of the revision 3 points have no Logic row kind, so they are cases: `as: "bool"` values (`beacon-*`) and `\p{L}`
without `u` (`buoy-portable-01`, `quay-capture-escapes-01`; `matches()` always runs with `u`). The `gate-*` cases and
`quay-capture-escapes-01` compare `data.check` on load errors, as FORMAT.md's load-error rule says ("What passes
means").

## Logic

- `logic/logic-cases.json` (`mors.logic.cases` 0.1): 775 MORS Logic rows, run against the fixture of the reference
  host, MORS Preset 0.1, that [FORMAT.md](FORMAT.md) describes
  ([MORS Logic §12](../spec/logic/0.1/spec.md#12-conformance)).
  Preset revision 4 added the product rule of `matches()` for nested braced quantifiers (then Preset §7.5, now MORS
  Logic §7) and end-of-expression positions with trailing whitespace (then Preset §14, now MORS Logic §10). Until
  2026-12-25 the table was `preset/logic-cases.json`, format `mors.preset.logic-cases` 0.1, with the same rows.

The rows were written with the Preset cases (above) and follow the same conventions: readings, the revision history
and the hash pins in [Status](#status) apply to them too.

MORS Logic revision 1 (2026-12-25) appends 75 rows (rows 647 to 721), for the text of that revision. They come
from the editors' triage of the notes of an independent implementation written from MORS Logic, Preset §7 and the
table alone, with their inputs probed on more than one engine:

- 52 rows pin readings the text now states, or cases it already decided that no row covered; the engines probed
  agree with them;
- 6 rows follow text that an engine does not follow yet: `fn.round_extreme_digits` (MORS Logic §6),
  `set.lint_key_into_scalar_untaken` and `set.lint_key_into_scalar` (the key-segment lint at load, Preset §7.1),
  `cond.transform_control_tag` and `cond.transform_tilde_trims_nothing` (Preset §10.3: in `replace`, `~` trims
  nothing), and `reads.choice_lookup_not_a_read` (MORS Trace 0.3 §2.5);
- 17 rows pin the editors' decisions of revision 1: target segments (`parse.set_key_too_long`,
  `parse.set_name_too_long`), a `.` after a number (`parse.dot_after_number_*`), a malformed `#each` header
  (`parse.each_bad_form_body`, `parse.each_name_not_a_name`), one warning per cause in arithmetic
  (`arith.chain_through_parens`, `arith.chain_through_negation`, `arith.failed_call_then_arith`), integer values
  (`root.index_list_integral_fraction_string`), non-finite `weighted` totals and `randint` widths
  (`rand.weighted_total_not_finite`, `rand.randint_width_not_finite`), the depth of built data
  (`limit.depth_built_value`), stored values and `size` (`limit.size_stored_value`), `choice_label` matching
  (`fn.choice_label_numeric_value`), and the fixture's unsupplied roots and limited `expr` rows
  (`root.unsupplied_is_empty_map`, `cond.limit_value_false`).

No existing row changes; the table's `description` now points to the FORMAT fixture and comparison rules, and says
that the notes of the new rows name the document of each section they cite. FORMAT now states that a row without
`diagnostics` expects none, warnings included; every existing row already passes under that rule in the engines
probed. `fn.min_max` keeps its `reading`, which MORS Logic §6 now states (rows are not edited in this revision). An
engine run on the new rows afterwards fails 20 of them, the decided and text-decided rows it does not follow yet; no
expectation was changed for it.

MORS Logic revision 2 (2026-12-25) appends 54 rows (rows 722 to 775), from a second round of notes, triaged and
probed on both engines. Of these:

- 33 pin readings the text now states and both engines already follow: the first word of a malformed `#each` header,
  arity checked at the closing `)`, one warning through a ternary, `default` and an access on a failed `null`, a value
  once made, `round` past the largest double, `depth` on a stored value and a function result and before `size`,
  script properties and complement sets by spelling, key-path writes into declared variables, the transform
  standalone rule, choice options with equal values, and reads (order, quoted and numeric keys, loop locals, held
  picks);
- 13 follow text that the triage fixed or stated, which one engine does not follow yet:
  `parse.dot_after_number_spaced`, `cond.forbidden_call_wrong_arity`,
  `parse.unknown_function_before_syntax_error`, `cond.transform_output_deep_value`,
  the three `\p{…}` spelling rows (`parse.matches_lone_script_name`, `parse.matches_property_value_case`,
  `parse.matches_property_name_case`), `limit.transform_tag_size`, and the five read rows that rest on MORS Logic §4
  (`reads.same_chain_two_places`, `reads.loop_value_returns`, `reads.held_pick_twice`, `reads.null_key`,
  `reads.parenthesised_chain`);
- 8 pin the editors' decisions of that round: the `#set` target's extent (`parse.set_target_*`,
  `parse.set_block_target_stray_character`), a lint in an item with load errors (`set.lint_with_parse_error`),
  `depth` on a stored host value and a function result (`limit.depth_stored_host_value`,
  `limit.depth_function_result`), and the current ECMAScript property names
  (`fn.matches_extended_pictographic`).

No existing row changes; the table's `description` now names revisions 1 and 2. An engine run on the new rows fails
13 of them, the rows of items 1, 4, 8, 10 and 14 it does not follow yet; no expectation was changed for it.

## Lore

- `lore/cases/*.case.json`: 83 portable activation cases covering the steps of Lore §6, whole-word matching across
  scripts, bindings and namespaces, timers, retrieval evidence, unplaced slots (§5.1), the Keyword profile's
  unsupported features (§4.2) and the static checks and lints (§3.1, §6.8).
- `lore/books/`: the books they load.
- `lore/roll-vectors.json`: addressed-roll rows for §6.7.
- `lore/native/sillybunny/`: five informative native snapshots of one build of SillyBunny, a SillyTavern fork (not
  conformance cases).
- `lore/cases-0.2/` and `lore/books-0.2/`: the Lore 0.2 cases, below ([Lore 0.2](#lore-02)). The cases here are
  unchanged: a Lore 0.1 book keeps its meaning under Lore 0.2 (its §3.3).

First written by the first independent implementation from the Lore 0.1 text, and released here under CC0.
Expectations were derived by hand from the text, independently twice, and adjudicated; readings follow the Preset
convention above. Lore 0.1 revision 2 and Trace 0.2 revision 2 (2026-12-23) settle most of the open points these
readings name; no case is held any more. Revision 3 of both (2026-12-23) changes no expectation; it settles the step
7 pass rule and the other points the remaining readings named, so those readings are gone; since then only
`lore-recursion-exclude-03` (revision 5/6) carried one, until Lore revision 7 stated it, and no portable Lore case
carries a reading now (the native snapshots keep theirs). Eleven cases were added for
revision 3, made the same way. Revision 4 of both (2026-12-24) changes no expectation either; six cases now list
members it defines (`placement`, `by_slot`, the lore-buffer `matched_keys`). Sixteen cases were added for revision
4, made the same way and carrying no reading:

- step-4 filters that apply only to candidates: an entry that fails `window` and whose keys do not match, and one
  that fails `secondary` and `window` (`lore-filter-order-02`);
- regex triggers anchored with `^` / `$` on the scan buffer (`lore-scan-02`) and spanning the join of two chat
  messages, oldest first, texts not trimmed (`lore-scan-03`);
- group `select` (§6 step 6): a group with no member valid apart from `zero_weights`, and an entry in two groups
  whose `select` differs from both (`lore-group-select-03`); an entry invalid only through `zero_weights` of one
  group and first in another (`lore-group-select-04`); group names equal after NFC and two members with one title
  (`lore-group-select-05`);
- `zero_weights` counting every member, valid or not (§3.1) (`lore-static-zero-weights-02`), and a weighted choice
  whose survivors weigh 0 (§6.7) (`lore-group-weight-02`);
- lints on inline entries without a usable id, with `index` (`lore-static-no-id-02`); `regex_pattern` and
  `empty_match` on one entry (`lore-static-empty-match-02`); reserved member names inside `book.state` and
  `activation.when` (§3.2) (`lore-static-reserved-01`);
- the Keyword profile (§4.2): a regex trigger that matches `""` (`lore-unsupported-03`), entries that are disabled
  or invalid while using what it lacks (`lore-unsupported-04`), two fallen-back slots, one of them an append slot
  (`lore-unsupported-05`), and the Author's Note left out (`lore-note-off-01`);
- an unplaced slot and an unplaced outlet that hold only entries with empty content (§5.1) (`lore-outlet-03`).

Revision 5 of both (2026-12-24) changes no expectation: `lore-group-weight-02` now lists its zero-total group
address with `u` null, and `lore-filter-order-02` lists `pass` and `matched_keys` as `null` on an eligibility stop.
Lore revision 6 changes no expectation either, and neither does revision 7 (2026-12-25): `lore-static-reserved-02` and
`-03` now list their unbound book's entries in `no_decision` (FORMAT), and `lore-recursion-exclude-03` drops its
reading, which §6.9 now states. Eleven cases were added for revisions 5 and 6, made the same way (an
implementation run on them afterwards changed no expectation):

- books that fail only outside their entries: a reserved name in a book's `extensions` beside an entry that would
  fail `window_range`, one `reserved_name` and no entry finding (`lore-static-reserved-02`), and a top-level
  `api_key` beside `book`, `schema` and `reserved_name` (`lore-static-reserved-03`);
- regex flags outside `imsu`: `schema` only, no `regex_pattern`, `empty_match` or `regex_errors`
  (`lore-static-regex-03`); a group `weight` that is not a number, which counts as 100 for `zero_weights`
  (`lore-static-zero-weights-03`);
- groups: one group name written two ways, one draw at the address after NFC and `group.name` after NFC
  (`lore-group-weight-03`); `group` as `null` on delivered winners and a match stop (`lore-group-weight-04`); ids
  whose UTF-16 and code-point orders differ, in a group's `select` and draw (`lore-group-select-06`) and within one
  slot (`lore-slot-order-01`);
- eligibility stops of entries whose key matched, with `pass` and `matched_keys` listed as `null`: `cooldown`
  (`lore-filter-order-03`) and `greeting` (`lore-filter-order-04`), one design split in two so that an engine
  without greetings can run the first;
- a regex trigger that matches only across the `"\n"` between the scan buffer and the lore buffer, on an entry lore
  cannot trigger (`exclude_recursion`) (`lore-recursion-exclude-03`). It carried a reading on the pass it reports
  until Lore revision 7 stated it (§6.9; see [lore/README.md](lore/README.md)).

Two cases were added for revision 7 (2026-12-25), made the same way and carrying no reading:

- regex trigger flags that fail the schema (§3.1, §6.2, §6.9): `bell` with flags `iiv`, a repeated letter beside one
  outside `imsu`, gets `schema` only (no `regex_pattern`, no `regex_errors`), while `(` with flags `g` gets `schema`
  and `regex_pattern`, since its pattern is still checked, with `regex_errors` `["("]`; no trigger gets
  `empty_match` (`lore-static-regex-04`);
- a book that fails the schema outside `entries` (an unknown top-level member) and holds `password` only inside an
  entry's `extensions`: book-level `schema` and `reserved_name`, no entry finding, the book's entries in
  `no_decision`, beside a control book (§3.1, §3.2) (`lore-static-reserved-04`).

Nine cases (`lore-static-no-id-01`, `-02`, `lore-static-reserved-01` to `-04`, `lore-static-regex-03`, `-04` and
`lore-static-zero-weights-03`) carry their books inline; `lore-static-reserved-04` loads its control book,
`reserved-ferry.json`, from `lore/books/`. Details: [lore/README.md](lore/README.md).

## Lore 0.2

- `lore/cases-0.2/*.case.json` (`mors.lore.case`, with the members FORMAT marks "Lore 0.2"): sixteen portable cases for
  the [MORS Lore 0.2](../spec/lore/0.2/spec.md) first draft (2026-12-26), ids starting with `lore02-`:
  - conditions on entries, read on the snapshot and on `global`, on every route (a matched key, an `always` entry, a
    sticky entry, an entry whose key is absent), an undeclared variable read as `null`, the three `history` counts,
    `state_rank`, and an eligible entry whose key is absent that keeps a recursion pass running
    (`lore02-condition-entry-01`);
  - a book condition that is falsy beside one that holds, the step-3 order against `invalid` and `disabled`, and a
    book `level` with a window that the engine's window does not meet (`state.level`) (`lore02-condition-book-01`);
  - group conditions: one group shared by two books of a namespace, closed by one book's falsy condition, and a group
    whose condition holds before its selection (`lore02-condition-group-01`);
  - `timing.max_activations` and `activations()` with MORS State, sticky entries included
    (`lore02-max-activations-01`), and the same chat for an engine without State, where the limit still holds and the
    conditions are unsupported (`lore02-max-activations-02`);
  - an engine without State: conditions on books, groups and entries suppress, effects are reported and not followed
    (an empty `effects` list reports nothing), a book's captures are reported once (`lore02-unsupported-01`); and
    `max_activations` under the Keyword profile (feature `timing`) beside a condition (`lore02-unsupported-02`);
  - effects: the lore part in binding and id order, effects on the preset's namespace through `writers: ["lore"]` and
    by a book without a namespace, `max_step` against the snapshot, an entry whose effects fail whole
    (`state.effect_error`), an effect a lock skips (`state.locked`), an entry dropped at placement whose effects are
    staged, an entry cut by the budget that stages nothing, and `staged` (`lore02-effects-01`); `effect_var`,
    `state.denied` and `state.missing_dependency` disabling effects, effects on a namespace no owner holds, and a
    reserved name inside an effect value (`lore02-effects-02`);
  - the chat inputs (Lore 0.2 §6.10): books left out, an unknown binding and an unknown entry ignored, switches on and
    off, the chat's `budget.tokens` replacing the host's, a Lore 0.1 book beside a 0.2 book (`lore02-chat-inputs-01`);
    the chat's `max_entries` keeping the host's `context_fraction`, an invalid entry switched on, a sticky entry
    switched off (`lore02-chat-inputs-02`);
  - static checks: seven kinds of condition load errors, a group condition's load error invalidating its members
    (`lore02-static-01`); State's checks and lints inside `book.state` and `effect_var`, reported by an engine without
    State, and reserved names where the author owns them (`lore02-static-02`); a book condition with a load error
    without State (`lore02-static-03`);
  - a book whose State namespace is refused at bind, which runs as without State (`lore02-namespace-conflict-01`);
  - a Lore 0.1 book whose reserved `activation.when` and `book.state` a 0.2 engine with State never reads
    (`lore02-version-01`).
- `lore/books-0.2/`: the twenty-three books they load (twenty Lore 0.2 books and three Lore 0.1 books bound beside
  them) and `harbour.preset-state.json`, the State members of the preset that six cases bind (`preset`). One case
  (`lore02-unsupported-02`) carries its book inline. Every book passes its version's schema; the books that a static
  check must reject are wrong only in ways the schema cannot see.

`tools/validate.py` checks every Lore 0.2 book against `schemas/lore/0.2/schema.json` (which resolves State's `$defs`
locally), and every case: where it lives and its id, the paths of its books, the State claim (`engine`), the preset
against State's `HostDeclarations`, the snapshot (`state`) and `staged` against State's `State`, the chat inputs
(`lore`), and the expected `lore_part` against State's `LorePart`.

**How they were made.** The inputs of every case were written first, with no expectations. The expectations were then
derived from the Lore 0.2 draft text twice, by two derivations working independently and blind (neither saw the other,
the inputs' author's notes, or any implementation), each from Lore 0.2, this format and the parts of State, Logic and
Trace 0.2 the cases rest on. The two agreed on every value of every case: every slot, text, decision result, stage,
reason, route, pass, cost, budget figure, lore part, staged state and diagnostic. They differed only in optional
members, which the adjudication settled by the text: `via`, `pass` and `matched_keys` are listed as `null` on the
eligibility stops that test them (FORMAT: they "carry no `pass`, `matched_keys` or `via`"); a dropped entry lists its
`placement`, as `lore-outlet-02` does; a `lore.invalid` lists no `path`, which Lore §6.8 does not give it; and the
`state.missing_dependency` of a write target lists `namespace`, which State §14 makes normative and
`state-owner-missing-01` lists. The points where the derivations found the text silent were made explicit in the draft
before the cases were committed, without changing any expectation: an empty `effects` list is not reported without State
(§4.2, §6.8), a refused book's write targets are not checked at bind (§4.2), a condition's diagnostics point at the
member that holds it (§6.8), and `staged` compares `locked` and `namespaces` as `mors.state.case` compares them
(FORMAT). Each description cites the deciding sections and quotes their sentences, and every quote was checked word for
word against the texts. No case carries a reading. No implementation of Lore 0.2 exists yet; the MORS Playground's
engine was not changed for these cases.

**Pins.** The cases follow the MORS Lore 0.2 first draft (spec sha256 `90585390…`, schema `09148b50…`) and FORMAT.md
`61ebb1d7…`, which changes only the `mors.lore.case` section (the State cases' pin above names the text they follow;
their section did not change). Of the other modules they read MORS State 0.1 (spec `dd7d6fee…`, schema `cb2c66b1…`, as
pinned above) and MORS Logic 0.1 (spec `5b91c622…`). The round 6 texts of 2026-12-26 (Lore 0.2 spec `a3913c1c…`,
schema `09148b50…`; State spec `dd0e8400…`, schema `4d9afa6c…`; FORMAT.md `a8cc6c69…`) change none of their expectations.

## State

- `state/cases/*.case.json` (`mors.state.case` 0.1, [FORMAT.md](FORMAT.md#morsstatecase-01--one-step-on-one-chat)):
  ninety-four cases for the MORS State 0.1 draft (PR #14, four for its locks on key paths, and nine for the answers
  of 2026-12-28), each one step on one chat:
  - declarations and conforming (§3.2, §3.4): `integer` rounding of a captured `"12.5"` (`state-conform-round-01`);
    `max_step` against the baseline for a template write and two capture writes (`state-conform-step-01`); an enum
    with `ignore_case` and aliases (`state-conform-enum-01`) and its control without them, which fails on its own
    beside a capture that applies (`state-conform-enum-02`); a list with `max`, `unique`, `max_length` items and
    `drop_oldest`, and one with `ignore_new` (`state-conform-list-01`); a keyed list with `upsert` and structured values
    (`state-conform-keyed-01`); a map with `keys: "lower"`, an alias and a bracket target, its values resolved into
    numbers (`state-conform-map-01`); writes of the wrong type, refused for a template (skipped with `logic.type`,
    `state-conform-type-01`) and for a capture (that capture fails, `state-conform-type-02`); defaults that do not fit,
    warnings only (`state-default-lint-01`);
  - operations (§5.2): `replace`, `remove`, `pop` and `shift`, one of them on an empty list (`state-op-list-01`);
    `merge` with a list of maps merged by key, `patch` and `delete` on a map and a keyed list (`state-op-map-01`);
    `add` on an ordered enum from `null` and past its end (`state-op-enum-01`); `add` on a numeric string held by an
    `any` variable, which fails (`state-op-add-01`);
  - captures (§6): source `user`, with `matches: "last"` and a `{{ … }}` that stays text (`state-capture-user-01`);
    source `greeting`, with the card's seeds for that greeting (`state-capture-greeting-01`); an applied capture whose
    match overlaps a failed capture's and stays (`state-capture-overlap-01`); two lorebooks' captures in owner order,
    records with `binding`, one failing on its own (`state-capture-lore-01`); a capture one of whose operations a lock
    skips, which still applies (`state-capture-lock-01`); two captures failing in one message beside one that applies
    (`state-capture-errors-01`); capture `when`, reading the template part and not the other captures' writes
    (`state-capture-when-01`); `as` conversion into a number, an `any`, a bool and a list item (`state-capture-as-01`),
    and of a `replace`'s `with` (`state-capture-as-02`); typed resolution of structured `merge` values at the target
    (`state-capture-merge-01`); a greeting swipe's captures reading the earlier greeting and the start's manual commits
    (`state-capture-greeting-02`);
  - names (§5.5, 2026-12-28): a key reached by a nickname that an earlier reply recorded, and by a prefix the other
    way, each reported as `state.name` (`state-names-nickname-01`); a name that fits two records, which makes a new
    one and lists the candidates (`state-names-ambiguous-01`); a manual commit, which addresses the key as written
    (`state-names-manual-01`);
  - owners and namespaces (§4): a book writing its own namespace and the preset's `chat.*` through `writers`
    (`state-owner-writers-01`), and a book that names a namespace but declares no variables, which writes as `lore`
    (`state-owner-writers-02`); an entry disabled by `state.denied` beside one that applies (`state-owner-denied-01`),
    and one with two denied targets, reported once each (`state-owner-denied-02`); a namespace conflict
    (`state-owner-conflict-01`); a book bound mid-chat, picking up the seeds and operations that waited for it
    (`state-owner-bind-01`); `state.missing_dependency` for a missing namespace, an undeclared listed variable and an
    undeclared write target, beside an effect on an unbound namespace that is recorded (`state-owner-missing-01`); a
    template write to an undeclared variable, skipped with `logic.type` (`state-owner-missing-02`); a lore entry whose
    effects fail, `state.effect_error` (`state-effect-error-01`); an agent part refused by `writers`, skipped whole
    (`state-owner-agents-01`);
  - initial values and layers (§8.1, §9): start seeds, a greeting swipe's seeds and the answers before the chat, which
    win after the greeting (`state-layers-start-01`); a group chat whose two opening greetings replay before the start's
    manual commits, and a later greeting that replays after them (`state-layers-group-01`); the provisional group seeds
    rule, two members' cards seeding the same paths, on a rebuild (`state-layers-group-02`);
  - replay (§7.3, §8.1, §9.4, §10): choosing a swipe (`state-replay-swipe-01`); a regenerate that keeps the user
    message's commit (`state-replay-regenerate-01`); continues that replace the lore and capture parts
    (`state-replay-continue-01`) and the agent part of an agent that runs again, keeping another's
    (`state-replay-continue-02`); an edit that changes no commit (`state-replay-edit-01`); an edit that re-reads a capture whose tags stay in the text
    and keeps another capture's record (§10.1, 2026-12-28, `state-edit-reread-01`), and one where a capture with
    `on_edit: false` is not run and the re-read capture finds what it had (`state-edit-reread-02`); reprocess on an assistant
    message (`state-replay-reprocess-01`) and on a user message (`state-replay-reprocess-02`); a rebuild of an imported
    chat (`state-replay-rebuild-01`); a fork (`state-replay-fork-01`); deleting a middle message, folded into the one
    before (`state-replay-delete-01`), deleting the last messages, rolled back (`state-replay-delete-02`), and
    deleting an opening greeting, folded first among the start's manual commits (`state-replay-delete-03`); recorded
    verdict fallbacks (`state-replay-fallback-01`); a capture record skipped whole on replay after a declaration
    change (`state-replay-skip-01`); manual commits skipped whole on replay, at the start and on a message
    (`state-replay-manual-01`); a stopped generation the host keeps, with no commit (`state-replay-stopped-01`), and a
    failed swipe that leaves the chat as it was (`state-replay-failed-01`); a manual commit refused,
    `state.manual_refused` (`state-manual-refused-01`);
  - manual commits with a scope (§10.2, 2026-12-28): one of scope `message` recorded on the message, not its swipe
    (`state-manual-scope-01`); choosing a swipe, which keeps the message's change and drops the other swipe's
    (`state-manual-scope-02`); a regenerate of a message without swipes, after which the change of scope `message`
    holds and the other stays with swipe 0 (`state-manual-scope-03`); the active swipe's change winning over the
    message's (`state-manual-scope-04`);
  - locks (§10.4): lock in a manual commit (`state-lock-manual-01`); a manual change that writes a locked variable, with
    no base (`state-lock-manual-02`); a lore effect, a template write and a capture under locks, a key path under a
    locked map among them (`state-lock-skip-01`); a lock that holds from its manual commit on, after a reprocess
    (`state-lock-message-01`), and after a continue, whose template write replays before it (`state-lock-continue-01`);
    unlock (`state-lock-unlock-01`); seeds that write through a lock (`state-lock-seeds-01`);
    locks on key paths into maps (2026-12-26): a lock on one entry that a capture reaches through an alias, while
    another entry is written (`state-lock-key-01`); operations above a locked entry, stopped only when they would change
    it (§5.2 step 5, `state-lock-key-02`); locks switched one path at a time, listed in order (`state-lock-key-03`); a
    lock through a list, refused with `path` (`state-lock-key-04`);
  - levels (§8.2): S0 (`state-level-s0-01`); an S1 export (`state-level-s1-01`); "S2 within window N" meeting
    `{ "level": "S2", "window": 3 }` but not a book's plain `"S2"` (`state-level-window-01`), and a window too small
    (`state-level-window-02`);
  - migrations and `state_version` (§11): rename, map and drop on replay, with `state.migrate`
    (`state-migrate-01`); a snapshot normalised on import, with rename, map, drop, `normalise`, `default` and a version
    change, its base kept as it came (`state-migrate-02`); a normalisation that reports neither a variable the snapshot
    lacks nor a rename that moves nothing (`state-migrate-03`);
  - the snapshot document (§12): an S2 export with a book and locks (`state-export-01`); an import with a usable log
    (`state-import-01`); an import without one, its head kept as it came as the start's base with the start's seeds and
    manual commits removed (`state-import-02`); a count mismatch falling back to the head (`state-import-03`), a hash
    mismatch (`state-import-04`) and a swipe mismatch (`state-import-05`) doing the same, a swipe and a hash mismatch
    reported once each (`state-import-08`), a count mismatch after which nothing more is compared (`state-import-09`),
    and documents refused for their format (`state-import-06`) and their owners (`state-import-07`);
  - instructions (§3.7, §3.9): `state_instructions` read by a template (`state-read-instructions-01`).
- `state/documents/`: the documents most cases share: `harbour-log.preset.json`, the State members of a preset
  (sixteen captures of the three sources, ten variables); `gullhaven-cast.preset.json`, for the cases of 2026-12-28
  (a map of people with `names`, five captures, two of them with `strip: false`); and `breakwater.book.json`, a MORS Lore 0.2 fragment as State
  §15.2 draws it (namespace `breakwater`, a capture, two entries with effects). Cases that need another document carry
  it inline.

`tools/validate.py` checks every case: its members against this format, its documents against the State schema's
`$defs` (`HostDeclarations`, `BookState`, `Effects`, `CardSeeds`, for `card` and each of a group's `cards`), its
history commits and manual commits against `Commit` and `ManualCommit`, an imported document against the State schema
(which a document the case expects refused for its format must fail), its step's references against its history and
books, and that ids are unique.

**How they were made.** The inputs of every case were written first. The expectations were then derived from the State
text twice, by two derivations working independently and blind (neither saw the other, any implementation, or the
draft's notes), each from the State spec, this format and the parts of Preset, Logic and Lore the cases rest on. For the
first fifty-one cases the two derivations agreed on every state, commit, stored text and path; they differed on three
diagnostic members, and where the text did not fix a member the case left it out and said why in its `readings`. The
editors then answered the questions those readings raised (State's changelog, 2026-12-25): the readings they settle are
gone, and the members the text now fixes were derived from the new text twice, blind, and added (the exported log, the
import's base, empty namespaces for agents that only use others, and the ids, paths and `data.var` that State §14 gives
every diagnostic). The nineteen cases added with them were made the same way, with a third derivation for the
adjudication; all three agreed on every member they listed. Readings that remain record what the text still leaves open:
the block pointer of a template write's `logic.type` (`state-conform-type-01`, `state-owner-missing-02`), the optional
`position.last` of an export (`state-export-01`, `state-level-s1-01`) and the head of an S1 engine
(`state-level-s1-01`). The editors' second round of answers (State's changelog, 2026-12-25, "the questions the case
fixes left open") settled the others: the `path` of an `unbounded` lint and the id of a book's, now expected
(`state-op-list-01`, `state-op-map-01`, `state-capture-as-01`); where `add` on a `null` ordered enum starts
(`state-op-enum-01`); the version an import records (`state-migrate-02`); and the record and diagnostic of a failed
agent part, whose commit and empty diagnostics are now expected (`state-owner-agents-01`). No implementation was run or
written for any of these derivations. The eleven cases added with the editors' answers to the questions that the first
implementation raised (State's changelog, 2026-12-25, "the questions an implementation raised") were made the same way,
inputs first and two blind derivations from the new text, which agreed on every member both listed, and only then run on
that implementation; one of its readings had changed, and the case that shows it (`state-capture-greeting-02`) failed
there until the engine followed the text. One of the eleven questions has no case: a `null` swipe entry in an imported
log concerns an inactive swipe's commit, which one step cannot show. Each description cites the deciding sections and
quotes their sentences, and every quote was checked word for word against the texts. The nine cases of 2026-12-28
(names, re-reading on edit, manual commits with a scope) were derived once from the new text, inputs first, and then
run on the MORS Playground, changed for the new rules: they passed as derived, the eighty-five earlier cases still
passed, and three deliberately altered expectations failed as they should. Their descriptions say so.

**Pins.** The cases follow the State 0.1 draft text of 2026-12-25 with both rounds of answers to the cases' questions
and the answers to the questions its first implementation raised (State spec sha256 `dd7d6fee…`, State schema
`cb2c66b1…`) and FORMAT.md `dfe06810…` (Preset revision 16 changed only its `mors.preset.case` section). Of the other
modules they read MORS Preset 0.1 §9 and §14, then revision 16 (spec `d1ab29a9…`), which changes none of their
expectations. The round 6 texts of 2026-12-26 (State spec `dd0e8400…`, schema `4d9afa6c…`; Preset revision 17, spec `da2468d1…`;
FORMAT.md `a8cc6c69…`) change none either. With the first draft of MORS Agents (2026-12-26, its AG-Q4), an agent part
applies operation by operation (State §5.3, §8.1): `state-owner-agents-01` was derived again from that text (its
`lookout` part now keeps the allowed `sighted` write) and checked against the MORS Playground, changed for the rule,
which agrees on all State cases.
The cases of 2026-12-28 were derived from State spec `0bc758a8…` and schema `bf36d5ee…` (the review of
KazumaONIISAN, before that text was merged with the MORS Agents rules above), Preset revision 19 (spec `7228775e…`)
and FORMAT.md `5a2302ab…`; those texts change none of the eighty-five earlier cases' expectations.

## Trace

Trace conformance cases are to be added. Until then, the Trace 0.3 worked examples in `examples/trace/` are
validated by `tools/validate.py`, and every Preset case's `expect` is, member for member, a part of a Trace 0.3 turn
(MORS Trace 0.3, Annex A).
