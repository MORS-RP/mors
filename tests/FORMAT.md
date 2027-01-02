# Conformance fixture formats (draft)

Five formats, all drafts. The first independent implementation built the first four while it read the Preset 0.1 and
Lore 0.1 drafts, and `mors.state.case` was written with the first MORS State 0.1 cases (2026-12-25). MORS adopted the
Preset case format and the MORS Logic table on 2026-12-23 ([decision 0007](../decisions/0007-conformance-formats.md)),
and the two Lore formats with Lore 0.1 revision 2 the same day. The MORS Logic table, first named
`mors.preset.logic-cases`, became `mors.logic.cases` when MORS Logic became its own module
([decision 0008](../decisions/0008-logic-module.md)); its rows did not change. With MORS Logic revision 1 its section
became self-contained: the table's own fixture and comparison rules; revision 2 defines read records in MORS Logic §4,
so the rules for them no longer rest on another document. Changes go through this repository like any spec change.

## `mors.preset.case` 0.1 — one generation

One JSON file holds every input of one generation and, optionally, what the run must produce.

```jsonc
{
  "format": "mors.preset.case", "version": "0.1",
  "id": "lantern-normal-01",
  "description": "…",
  "preset": { "path": "../../../examples/preset/lantern.json" },   // relative to the case file, or { "inline": {…} }
  "engine": { "state_level": "S2", "allow_overrides": true, "transform_timeout_ms": 100 },   // "state_window": N
  "options": { "muses": ["cartographer", "cook"] },   // stored selections, raw: invalid ones are allowed on purpose
  "global": {},
  "state": { "chat": { "visits": 2 }, "picks": {} },  // optional: the state before the first history message
  "start": { "seeds": [], "manual": [] },             // optional: the chat start's seeds and manual commits (MORS State)
  "books": [{ "binding": "reach", "kind": "chat", "rank": 1, "book": { "path": "../books/reach.book.json" } }],
  "card": {
    "name": "Mara", "description": "…", "personality": "…", "scenario": "…", "tags": [],
    "system_prompt": "", "post_history_instructions": "{{original}} …",
    "depth_prompt": { "depth": 4, "prompt": "…", "role": "system", "order": 100 },
    "examples": [[{ "role": "user", "content": "{{user}}: …" }, { "role": "assistant", "content": "{{char}}: …" }]]
  },
  "persona": { "name": "Ilya", "description": "…", "pronouns": null },
  "group": null,
  "lore": {
    "anchors": { "before_character": [{ "id": "sallow", "content": "…", "order": 100 }] },
    "named": {},
    "at_depth": [{ "id": "fog", "depth": 2, "order": 100, "role": "system", "content": "…" }],
    "joiner": "\n"
  },
  "channels": { "summary": "" }, "author_note": "", "memory": "",   // author_note: text, or null when left out
  "history": [
    { "id": "m0", "role": "assistant", "kind": "greeting", "content": "…",
      "commit": { "seeds": [{ "op": "set", "var": "chat.visits", "value": 0 }] } },
    { "id": "m1", "role": "user", "content": "…" },
    { "id": "m2", "role": "assistant", "content": "…", "raw": "… [TAG] …",
      "commit": { "template": [{ "op": "set", "var": "chat.visits", "value": 1 }], "picks": { "clerk": "Sef" },
                  "captures": [{ "capture": "coins", "ops": [{ "op": "add", "var": "chat.coins", "value": -2 }] }] },
      "manual": [{ "ops": [{ "op": "set", "var": "chat.bag", "value": "empty" }] }] },
    { "id": "m3", "role": "assistant", "swipes": [{ "content": "…", "commit": {} }, { "content": "…" }], "active": 1 }
  ],
  "model": { "id": "example-model", "context": 32000, "prefill": true, "system_role": true, "reasoning": false },
  "gen": { "type": "normal", "group": false, "speaker": "Mara", "target": null },   // target: a message id
  "seed": "42",                                                // decimal or "0x…" string
  "clock": { "instant": "2026-12-22T19:30:00Z", "zone": "Asia/Nicosia" },
  "budget": { "limit_tokens": 2000, "tokenizer": "codepoints/4" },
  "reply": { "text": "…", "includes_prefill": false, "status": "completed", "reasoning": null },
  "expect": { "messages": [], "blocks": [], "draws": [], "writes": [], "picks": [], "removed": [],
              "options": {}, "snapshot": {}, "staged": {}, "diagnostics": [],
              "commit": {}, "state_after": {}, "stored": "…", "display": "…", "captures": [] },
  "readings": { "/expect/blocks/1": "why this expectation rests on a reading" }
}
```

### Inputs

- **History** carries per-message commits (resolved ops), swipes with the active one, manual commits, and the raw
  reply text where a message can still be continued or reprocessed. The snapshot (§9.6) and the baseline of
  `regenerate` / `swipe` / `continue` (§8.2) are derived from it, never given. History messages are given as stored: a
  greeting's name tokens are already substituted (Preset §6.4). `hidden: true` on a history message: the host
  excludes it from the prompt (Preset §6.2); it stays on the path and keeps its commit (§9.6).
- **`state`** is the state before the commits of the history and of `start`: it stands in for the initial values of
  MORS State §8.1 step 1 (the runner replays `start` and the history's commits on top of it, in the order of State
  §8.1). It exists for cases whose start state can't be derived from their history. A partial `state.chat` is
  completed from the preset's declared defaults, and each book's namespace from its declared defaults; `state` may
  also give `namespaces` (by key, for the books' namespaces) and `locked` (State §12.1). Its values are taken as
  given, without conforming them.
- **`start`** (optional, Preset revision 16): the chat start's record, a MORS State `StartCommit` without `base`:
  `seeds` (the start seeds) and `manual` (the start-state manual commits, in the order made). State §8.1 replays the
  start seeds before the opening greetings' commits and the start-state manual commits after them. Absent: an empty
  start.
- **`books`** (optional, Preset revision 16): the bound lorebooks that declare state, written as in
  `mors.state.case` (`{binding, kind, rank, book}`, `book` a MORS Lore 0.2 fragment as State §15.2 draws it: `id`,
  `name`, `state` and `entries` with `effects`). Owner order follows `rank`, then binding id; each book owns the
  namespace its `book.state.namespace` names (State §4.1), and its captures join the capture order after the preset's
  (State §6.6). An entry of `lore` (any slot) whose `binding` names a book and whose `id` names one of that book's
  entries is an **admitted** entry of that book (State §15.2 item 2: an entry that placement then drops included); the
  runner stages the effects of the admitted entries into the lore part (Preset §8.1 step 3). Other entries of `lore`
  are text only. Diagnostic paths into a book are pointers into that document, as in `mors.state.case`.
- **History commits**: a commit that no longer applies (§9.6) is replayed with `state.replay`, as an engine would; a
  malformed commit (not the shape of a MORS State `Commit`, such as a capture part written as one list of operations,
  or `null`) makes the case invalid. Since Preset revision 16 a history commit may hold every part of State §7.1
  (`seeds`, `lore`, `template`, `picks`, `captures` with `binding` on a book's records, `capture_errors`, `fallbacks`,
  `agents`), a greeting may carry a commit (its seeds, its greeting captures and its recorded fallbacks), a user message
  its user captures, and a manual commit `lock` and `unlock` operations and, for a fold, `picks`. A message without a
  commit has the empty commit. A capture record, a lore entry's operations, an agent part or a manual commit that no
  longer applies is skipped whole and reported at its first operation that does not apply. In a case the host's
  record is the case file: the `path` of `state.replay` is a JSON pointer into it
  (`/history/3/commit/captures/1/ops/0`, `/history/2/manual/0/ops/0`, `/start/manual/0/ops/1`).
- **History ids** are required. `gen.target` names the message being replaced or extended; without it, the last
  message if it is an assistant message.
- **Seed**: a decimal string up to 2^64−1, or `0x` with up to 16 hex digits (JSON numbers lose precision above
  2^53).
- **Clock**: `instant` is an RFC 3339 date-time **with an offset**; `zone` an IANA zone. The engine derives `time.*`
  (`date` `YYYY-MM-DD`, `time` `HH:MM` 24 h, `weekday` an English day name, `zone`). A case whose instant has no
  offset is invalid.
- **Lore** comes as entry lists per slot, already activated (activation is MORS Lore's job), joined by `joiner`:
  `anchors` is keyed by Lore slot name (any slot except `at_depth` and `named`, so including `personality_append`,
  `scenario_append`, `author_note_top` and `author_note_bottom`), `named` by outlet, and `at_depth` lists depth
  entries. The engine applies Preset §6.3 to them. An entry MAY carry `binding`, the id of the book it came from;
  traces name an entry by `{binding, entry}` (MORS Trace 0.3 §2.9), and a runner uses `"input"` when it is absent.
  Each entry has an `id`, unique among the case's entries of one binding (among all of them, when no entry carries
  `binding`).
- **`author_note`**: the note's text, or `null` when the host leaves it out. Absent: `null`. A note in the prompt
  with empty text (`""`) still carries its slot entries (Preset §6.3). (Unlike `mors.lore.case`, where `author_note`
  is a boolean and absent means in the prompt. Each format follows its own convention for an absent member: here an
  absent text means no note.)
- **Budget**: `limit_tokens`, the host's limit for the whole list (Preset §8.3), and `tokenizer`, a fixed counter, so
  results don't depend on a provider's tokenizer. Cases use `codepoints/4`, which is also the counter when `tokenizer`
  is absent: a message costs ⌈n ÷ 4⌉, where n is the number of Unicode code points of its content as written (not
  normalised), and the list costs the sum of its messages. The preset's `reply_tokens` and `context_tokens`, and the
  case's `model.context`, are not applied. Without `budget`, or with `limit_tokens: null`, there is no limit: nothing
  is removed, and `removed` is `[]`.
- **`card.examples`** is a list of dialogues, each a list of `{role, content}` messages (Preset §6.2), never one text
  (a case that gives one is a case error); `removed` and trace origins index it.
- **Card override fields** use their usual card names (`system_prompt`, `post_history_instructions`).
- **`engine`**: `state_level` (REQUIRED: the level to run at), `state_window` (an integer ≥ 1, only with
  `state_level` `S2`: the engine is at "S2 within window N", Preset §9.6) and `allow_overrides` (default `true`), which
  a trace writes in `run.settings`; `transform_timeout_ms`, the time budget of Preset §10.4, which no case relies on (a trace
  writes it as informative, if at all).
- **`model`**: the `model` root of the generation (Preset §7.3). A runner reports `assembly.prefill_unsupported`
  (Preset §8.1) when the list ends with an assistant message and `model.prefill` is false, as an adapter would; it
  does not change the list.
- **Reply**: `status` is `completed` (the default) or `stopped` (§9.3: a stopped reply the host keeps).
  `includes_prefill: true` means `reply.text` starts with the assembled prefill (Preset §8.1), which the runner
  removes to get `R` (Preset §9.4); otherwise `reply.text` is `R`. With a `starts_reply` prefill (Preset §9.4),
  `includes_prefill: true` means `reply.text` already holds the reply text that captures read, and the runner uses it
  as it is. A continue case does not set `includes_prefill` (a case error): on a continue, `R` is the continuation
  alone. `id`, optional, names the message the generation produces; a runner that traces the case writes it as
  `reply.message_id`, or `"reply"` when it is absent (for a continue with a target, the target's id, MORS Trace 0.3
  §2.3; such a case gives no `reply.id`, or gives the target's id; any other is a case error).

### What "passes" means

- `expect` lists what a conforming engine must produce; a runner compares **only the listed fields**. A case
  without `expect` is not a test (a runner reports it as skipped and must not count it as passed). A case that breaks a
  rule of this format is a **case error** (an invalid case): a runner reports it with the rule it breaks and counts it
  neither as passed nor as failed.
- `messages` compares the whole list (role and content).
- Lists of records (`draws`, `writes`, `picks`, `removed`, `captures`) compare item by item, on the fields each expected
  item lists, and must have the same length. `blocks` compares the listed blocks by id; blocks that share an id (an
  invalid repeat) match in document order. These are the list rules of MORS Trace 0.3 §6.3, where each member is the
  same-named member of a trace turn's `assembly` or `commit` (Trace 0.3 Annex A). Members an expected item does not list
  are not compared, so an engine's extra members never fail a case.
- `turn` (optional): a part of a MORS Trace 0.3 turn, for the members that the flat `expect` has no name for
  (`assembly.reads`, the transform lists of either stage, `origin` on messages, `units`). It compares by Trace 0.3 §6.5,
  on the members and fields it lists. A member listed both flat and under `turn` (a flat member and the `turn` member
  that MORS Trace 0.3 Annex A maps it to; `diagnostics` and diagnostics at any level of `turn`) is a case error. A
  runner that cannot compare `turn` reports a case that lists it as skipped, and must not count it as passed.
- **Expected items.** `blocks`: `{id, ran, reason}`, where `reason` is the block's trace reason (Preset §5.1, §5.2,
  §8.3) or `null`. `captures`: `{id, ran, no_match, matches, ranges, ops}`: the matched texts, their `[start, end)`
  ranges in UTF-16 code units of the text the captures read (Preset §9.4: the reply text, which is `R` unless a
  prefill starts the reply; on a continue, the target's raw reply followed by `R`), and the resolved operations
  (Preset §9.5). `draws`: `{index, fn, block, u,
  result}`. `writes`: `{block, target, value, staged}` (`value` is the value the block computed, as the template part
  records it, and `staged` is true for a `chat` or `state` write, Preset §9.3). `picks`:
  `{block, key, value}`. `removed`: the budget removals (Preset §8.3), in removal order: one item
  `{kind: "history", from, to, count}` for the history messages removed, which are always the oldest (their first and
  last `id` in the case, and how many: `count` counts the messages removed, and a hidden message between `from` and
  `to` is not one, Preset §6.2), and one item `{kind: "examples", index}` per example dialogue (its 0-based
  index in `card.examples`). `snapshot`, `staged` and `state_after`: `{chat, picks}`, the chat variables and the pick map,
  with `namespaces` (by key) for the books' namespaces and `locked` (State §12.1) where a case has them.
  `snapshot` is the snapshot the assembly starts from. `staged` holds, for each variable the assembly wrote (a `chat`
  variable, or under `namespaces` another owner's), its value after its last write (the whole variable, for a write
  into a key path; the conformed value, Preset §9.3), and every pick it staged, not the lore part or the rest of the
  working state (also when Preset §9.3 discards them). `state_after` is the state after the commit. For a continue,
  `commit` is the commit the target holds afterwards (Preset §9.4 Continue). A write that fails (Preset §9.2, §9.3) is
  not one of the `writes`.
  `options`: the effective value of every option (Preset §4.1, §4.3), block toggles (Preset §4.4) included, compared by
  JSON equality. `pos`: `{line, col, offset}` as Preset §14 defines them; each of its three members compares only when
  the expected item lists it (the fixtures list `line` and `col`). `snapshot`, `staged` and `state_after` compare as
  wholes, by JSON equality, except that `namespaces: {}` equals an absent `namespaces`, and `locked: []` an absent
  `locked`.
- `captures` has one record per capture of the preset, in document order, invalid ones included, then one per capture
  of each book, in owner order (State §6.6), with `binding` (its book's binding id). A capture that did not run (its
  `when` false, skipped as invalid or disabled, or of a source other than `reply`, Preset §9.4) has `ran: false` and
  empty `matches`, `ranges` and `ops`.
  `no_match` is `true` exactly when the capture has no match, whether it ran or not, and `false` otherwise. A capture
  that failed (Preset §9.4 step 3) lists the matches it found with `ops: []`; the others keep their `ops`, since each
  capture is all or nothing on its own.
- `commit` compares its parts one by one by JSON equality (since Preset revision 16, an absent part equals an empty
  one: `[]` or `{}`, State §7.1), except `capture_errors`. Its `captures` (Preset §9.5) are the capture records of
  the captures that applied, compared in order, each with its `capture`, its `binding` (a book's capture) and its
  `ops`; `[]` when none applied. `capture_errors` compares item by item, in order, on the members each expected item
  lists, and the two lists must have the same length; an expected commit without `capture_errors` asserts that no
  capture failed.
- `diagnostics` compares as a multiset of the listed fields; no extra diagnostic is allowed. Each item compares
  `code`, `level`, `id`, `path`, `pos` and the normative `data` members of Preset §14 (for State's codes, of State
  §14), each only when the expected item lists it. A listed informative `data` member is an annotation and is not
  compared. The bind diagnostics (State §4.5) of the case's documents are reported once, and the replay diagnostics of
  each state the run derives as Preset §9.6 says.
- A load error compares its `code`, its position (`path` and `pos`) and the normative `data` members of Preset §14,
  as the expected item lists them; `level` and `id` compare when listed, as for any diagnostic.
- Warnings that the spec requires validators to give are diagnostics like any other: a case that does not list one
  asserts that it is absent.
- A case lists one `preset.invalid` item with `data.check` `schema` per schema violation, without `path` or `pos`;
  further `schema` diagnostics of a refused preset are not extra (how many diagnostics one violation gives is up to
  the validator, Preset §14).
- A case whose preset is refused (not JSON, or fails the schema; Preset §7.8) lists only `diagnostics`: its `schema`
  items and any `reserved_name` items (Preset §12). Nothing runs, and an engine that produces any other result fails
  the case.
- A field given as `null` inside an expected item means the engine must not produce it, unless the specification defines
  `null` as a value of that field (MORS Trace 0.3 §6.5; a lore case's decisions take their types from MORS Trace 0.2
  §2, where no member is `null`): then `null` is that value and compares by JSON equality
  (for example `lore.unbound_anchor`'s `data.fallback`, Preset §14; an operation's or a write's `value`; a draw's
  `result`; a pick's `value`; a block's `reason`).
  `expect.commit: null` means no commit (a stopped, failed, `quiet` or `impersonate` generation). For a stopped reply,
  `stored` and `display` are compared, and there are no `captures`. On a continue, `display` is the display text of
  the whole continued message, the target's text followed by the continuation (MORS Trace 0.3 §2.6); a prefill
  block's text appears in it only when the block has `starts_reply` (Preset §9.4).
- Prose fields (`message`) are compared only when listed.
- `reading` on any expected item and the top-level `readings` map (keys are JSON pointers from the case root,
  such as `/expect/blocks/1`) are annotations and are never compared. A `readings` key may also point at a member
  the case leaves out, or at its parent, to say why that member is not listed.
- Other fields compare by JSON equality.

Open: whether extra `info` diagnostics should be allowed.

## `mors.logic.cases` 0.1 — MORS Logic table

`tests/logic/logic-cases.json`: `{format, version, description, defaults, rows}`, with `format: "mors.logic.cases"`
and `version: "0.1"` (until 2026-12-25 `mors.preset.logic-cases` 0.1 in `tests/preset/`, with the same rows).
`defaults` gives the seed (`seed`) and the roots (`roots`) every row starts from; `description` is an annotation.
This section and MORS Logic are all a runner needs: the fixture below stands for the reference host, MORS Preset 0.1
([MORS Logic §12](../spec/logic/0.1/spec.md#12-conformance)), and no other part of MORS Preset is needed. Read
records are those of MORS Logic §4.

### Rows

Each row has a unique `id`; `template`, its source (a template, or with `kind: "expr"` an expression); optional
`kind`, `"expr"` or `"rng"` (an `rng` row has `seed` and `k` instead of `template`: a raw SplitMix64 draw, MORS
Logic §9); optional `seed` (default `defaults.seed`; a decimal string up to 2^64−1, or `0x` with up to 16 hex
digits), `inputs` and `check`; optional annotations `note` and `reading`, never compared; and `expect`.

- **Inputs**: roots (`opt`, `turn`, `chat`, `global`, `char`, `user`, `card`, `persona`, `gen`, `model`, `history`,
  `time`, `group`, `source`); `draws_before` and `loops_before` (draws and loop iterations already used in the
  evaluation scope); `picks` (the pick store before the row); `choices` (choice options for `choice_label` /
  `choice_text`); `chatTypes` / `turnTypes` (declared variable types). The fixture below says what each means.
- **Expanders**: anywhere inside `inputs`, `{"$range": n}` stands for the list `[0, 1, …, n−1]` and
  `{"$repeat": [s, n]}` for the string `s` repeated `n` times; runners expand them before the row runs, so that
  rows near the limits stay small on disk.
- **`check`** gives the load-time context the row's text is checked in: `kind`, one of the kinds of the fixture
  (default `template`, and `condition` for an `expr` row). A `template` row may add `wrapper` (whether `source` may
  be read; default `false`), `chatVars` (declared chat variables) or `choiceOptions` (the choice options a literal
  may name).

### The reference-host fixture

The rows run against one fixture of the reference host. These are its answers to what MORS Logic §11 asks a host to
define:

- **Scope and item.** Each row is one item in one evaluation scope, seeded with the row's `seed`.
  `inputs.draws_before` draws and `inputs.loops_before` loop iterations are already used in the scope (default 0):
  the row's draws are numbered from `draws_before` on, and the limits count the earlier ones too. Diagnostics carry
  no item id.
- **Roots.** `opt`, `turn`, `chat`, `global`, `char`, `user`, `card`, `persona`, `gen`, `model`, `history`, `time`,
  `group` and `source`. A root in `inputs` replaces the default. `defaults.roots` gives `char` and `user`. Every other
  root, except `source`, is an empty map; `source` is `null`. No other default is applied: `gen.group` reads `null`
  unless the row supplies it. `turn` and `chat` are writable, and must be maps; the other roots are read-only. A write
  is visible to later reads in the row at once; a `chat` write is staged (`staged: true` in `writes`).
- **Declarations.** `inputs.chatTypes` and `inputs.turnTypes` map variable names to declared types (`text`, `number`,
  `bool`, `list`, `map`, `any`, the types of MORS Preset §9.2; `null` fits each). A write of a whole variable
  whose value does not fit its declared type warns (`logic.type`) at its target and is stored anyway. A `#set` with
  key segments into a variable declared other than `map` or `any` warns at load (`logic.type`), at its target, also
  when it does not run, and also in an item that has load errors. When it runs, such a write follows MORS Logic §2
  only: a non-map in the way skips it with `logic.type`, and a `null` gives way to a new map.
  `check.chatVars` lists the declared `chat` names: a write to another name is a load error at its target. Without
  `chatVars`, writes to `chat` are not checked against declarations.
- **Choice options.** `inputs.choices` maps an option id to `{choices: [{value, label, text?}], separator?}`
  (`separator` default `"\n\n"`). `opt.<id>` holds the selection as stored: a value, a list, or `null` for nothing
  selected. A choice is selected when its value equals (MORS Logic §5) the selection, or an item of it.
  `choice_label(id, v)` gives the label of the first choice, in declaration order, whose value equals `v` (MORS
  Logic §5), or `null` with `logic.type` when no choice has that value. `choice_text(id)` joins, with `separator`, the
  `text` of each selected choice once, in declaration order; a selection that is no choice's is skipped, and nothing
  selected gives `""`. The option id is a string literal; anything else is a load error at the argument.
  `check.choiceOptions` lists the ids a literal may name; without it, any string literal names a choice option. A row
  that evaluates a call of `choice_label` or `choice_text` supplies its option in `inputs.choices`.
- **Pick store.** `inputs.picks` is the pick store before the row (default empty): a map from key to held value. It
  is not visible as `chat`. An element that a `pick` draw chooses is stored there.
- **Limits.** A row that exceeds a limit:
  - outputs `""` (an `expr` row has the value `false`, as a `when` of MORS Preset does);
  - has its writes and picks undone: `writes` and `picks` are empty, and `turn_after`, `chat_after` and `picks_after`
    show the state before the row;
  - keeps the draws and loop iterations it consumed (`run_draws`), its warnings and its reads.
- **Kinds** (`check.kind`):

  | Kind | Preset context | May read | Tags | Random functions |
  |---|---|---|---|---|
  | `template` | block `content` | every root; `source` only with `check.wrapper: true` | all | allowed |
  | `condition` | block `when` | every root except `turn` and `source` | (an expression) | load error |
  | `option_when` | option `when` | `opt`, as `opt.<id>` only (below) | (an expression) | load error |
  | `capture_when`, `transform_when` | capture or transform `when` | `opt`, `chat` | (an expression) | load error |
  | `transform` | tags in a transform's `replace` | `opt`, `chat`, `global`, `char`, `user` | output and comment tags only (below) | load error |

  A read of another root, and a random function where the table says "load error", is a load error at the name (MORS
  Logic §10). In `option_when`, `opt` is followed by `.` and a member name (whitespace allowed); members and indexes
  may follow (`opt.muses[0]`); anything else after `opt` is an error at that token, or by the end-of-input rule. In
  `transform`, the `replace` rules of MORS Preset §10.3 apply: control tags, empty tags and an unterminated `{{` are
  load errors, one per tag at its `{{` (MORS Logic §10); a `~` is accepted and trims nothing, and the standalone-line
  rule of MORS Logic §2 does not apply either, so whitespace and line breaks around a tag stay (`a  {{~ chat.x ~}}  b`
  gives `a  X  b` when `chat.x` is `"X"`; a line holding only a comment tag keeps its line break). The `size` limit
  bounds the text of each tag (MORS Preset §7.8): a tag whose output exceeds 1 MiB exceeds `size`. `{{match}}`, the
  name tokens and `$` sequences of §10.3 need a match and are outside the table: no row uses them.

### What "passes" means

A runner compares the members `expect` lists, and only those, except `diagnostics`: a row without `diagnostics`
expects none at all, warnings included. Lists of records (`draws` given as a list, `writes`, `picks`, `reads`)
compare item by item, in order, on the fields each expected item lists, and must have the same length. Everything
else compares by JSON equality: numbers by value (`4` equals `4.0`), maps with the same key set. A row that breaks a
rule of this format is a case error: a runner reports it with the rule it breaks and counts it neither as passed nor
as failed. Rows, `inputs`, `check` and `expect` have only the members this section defines; any other member, a missing
`id`, `template` (or `seed` and `k`) or `expect`, and every row that shares its `id` with another, is a case error. A
JSON number in `inputs` is read as the nearest double; one beyond the double range is a case error.

- `output` (template rows): the output, exactly. A row that exceeds a limit outputs `""`.
- `output_length`: the length of the output in UTF-8 bytes (the unit of the `output` limit).
- `value` (`expr` rows): the value of the expression, not its truthiness. A row that exceeds a limit has the value
  `false`.
- `diagnostics`: a multiset; no extra diagnostic is allowed. An item compares `code`, the members of `pos` it lists
  (`line`, `col`, `offset`: 1-based line and column and 0-based offset in UTF-16 code units of the row's `template`,
  as MORS Logic §10 defines them; the rows list `line` and `col`), and `data.limit`. Other members (`level`,
  `data.check`, `data.reason`, `message`) are annotations; the `data` names are the table's own, and MORS Logic §10
  makes them informative.
- `limit`: the `data.limit` of the row's `logic.limit` diagnostic, which `diagnostics` lists too.
- `draws`: a number, how many draws the row consumed; or a list of draw records `{index, fn, u, result}`, one per
  draw, in order. `index` counts within the evaluation scope, so the first draw of a row with `draws_before: n` has
  index `n`. `roll` gives one record per die, whose `result` is that die, before the modifier. A degenerate call
  draws nothing and gives no record (MORS Logic §9).
- `run_draws`: the scope's draw count after the row (`draws_before` plus the row's draws), also when a limit undid
  the row.
- `writes`: one record `{target, value, staged}` per `#set` that took effect, in order. `target` is as written, key
  segments included; `value` is the value written; `staged` is true for `chat`. A write that a type problem skips
  (MORS Logic §2) is not listed.
- `picks`: one record `{key, value}` per element a `pick` draw stored, in order. `picks_after`: the whole pick store
  after the row.
- `turn_after`, `chat_after`: the whole `turn` or `chat` root after the row.
- `reads`: the reads of MORS Logic §4, in their order: `path` or `pick`, `value` and `count` (a record without
  `count` has count 1), compared on the fields each expected item lists. No row of kind `option_when` lists `reads`:
  MORS Trace records no option `when` reads, only their results. A runner that does not record reads reports such
  rows as skipped, and must not count them as passed.
- `x`, `u` (`rng` rows): `x` is the k-th SplitMix64 output, before the shift, written `0x` and 16 lower-case hex
  digits and compared as an integer; `u` is draw `k` (MORS Logic §9), compared by equality.

## `mors.lore.case` 0.1 — one lore activation

Described in [MORS Lore §8](../spec/lore/0.1/spec.md#8-conformance-tests) and
[MORS Lore 0.2 §8](../spec/lore/0.2/spec.md#8-conformance-tests); fixtures in [`lore/`](lore/README.md). The members
marked (Lore 0.2) below came with the first Lore 0.2 draft (2026-12-26). Shape:

```jsonc
{
  "format": "mors.lore.case", "version": "0.1", "id": "…", "description": "…",
  "policy": "portable",
  "books": [{ "binding": "char", "kind": "character", "rank": 2, "book": { "path": "…" } }],  // or "inline"
  "chat": [
    { "id": "m0", "name": "Mara", "role": "assistant", "text": "…" },          // the greeting: not a generation
    { "id": "m1", "name": "User", "role": "user", "text": "…" },
    { "id": "m2", "name": "Mara", "role": "assistant", "text": "…", "activated": ["char/harbor"] },
    { "id": "m3", "name": "User", "role": "user", "text": "Tell me about the old mill." }
  ],
  "greeting": 0, "message_count": 4,
  "sources": { "character": "", "persona": "", "scenario": "" },
  "evidence": [{ "binding": "char", "entry": "ghosts", "score": 0.82 }],
  "seed": "42",
  "cost": { "kind": "codepoints/4" },            // or { "kind": "fixed", "costs": { "char/mill": 40, … } }
  "budget": { "tokens": 1000, "max_entries": 10 },
  "context": { "tokens": 8000 },
  "profile": "extended",
  "placed": { "slots": ["before_character", "after_character", "at_depth"], "outlets": ["scene"] },
  "author_note": true,                           // a boolean here; the note's text in mors.preset.case
  "names": { "char": "Mara", "user": "User" },
  "expect": {
    "by_slot": { "after_character": ["char/harbor"], "at_depth:0:system": [], "named:scene": [] },
    "texts": { "after_character": "…" },
    "decisions": [{ "entry": "char/mill", "stage": "selection", "result": "stopped", "reason": "chance",
                    "roll": { "value": 0.9456320051, "needed": 0.5 } },
                  { "entry": "char/ghosts", "result": "delivered", "via": "tag",
                    "requires": ["via.tag"] }],
    "rolls": [{ "address": ["prob", "char", "mill", "0"], "u": 0.9456320051 }],
    "passes": 1, "budget_used": 12,
    "diagnostics": [{ "code": "lore.unbound_anchor", "level": "warning", "slot": "named:cellar", "fallback": null }]
  }
}
```

The members of a Lore 0.2 case, beside those above:

```jsonc
{
  "engine": { "level": "S2" },                    // MORS State as a Lore 0.2 host; absent: no State
  "preset": { "path": "../books-0.2/harbour.preset-state.json" },   // the preset's State members, or { "inline": {…} }
  "state": { "chat": { "hour": 20 }, "namespaces": { "watch": { "alarm": true } }, "locked": [] },   // the snapshot
  "global": { "season": "winter" },
  "lore": { "exclude": ["chat"], "budget": { "tokens": 40 }, "entries": { "char/mill": { "enabled": false } } },
  "expect": {
    "decisions": [{ "entry": "char/fog", "result": "stopped", "stage": "eligibility", "reason": "state_condition" }],
    "lore_part": [{ "ref": { "binding": "char", "entry": "mill" },
                    "ops": [{ "op": "add", "var": "state.watch.visits", "value": 1 }] }],
    "staged": { "namespaces": { "watch": { "alarm": true, "visits": 3 } } },
    "diagnostics": [{ "code": "state.effect_error", "level": "warning", "ref": "char/gate",
                      "path": "/entries/2/effects/0", "op": 0, "reason": "not_a_list" }]
  }
}
```

`chat` is the current path before the generation: every message before the one being generated, oldest first. The
generation's own reply, or the message it replaces, is not in it. Comparison rules are those of `mors.preset.case`,
except where a member below says otherwise (`decisions` compare by entry, not by length). Not yet in the format:
explicit `manual` requests, the generation type and its target; they come with the first case that needs them.

**Refs.** Everywhere in a lore case, `expect` included (`entry`, `group.winner`, each item of `woken_by` and of
`no_decision`, a diagnostic's `ref`), an entry is named by the string `"<binding>/<entry>"`, split at the first `/`.
Binding ids MUST NOT contain `/`; entry ids may. A ref that names several entries (a duplicated id, Lore §3.1) names
all of them: an expected decision is compared against each, and in `activated`, `costs` and `no_decision` the ref
applies to each. `evidence` keeps the object form of Lore §6.3.

### Inputs

- **`policy`**: `"portable"` or `"native:<engine>@<version>"`, the policy whose behaviour `expect` describes (the
  strings of MORS Trace `producer.policy`). Absent: `"portable"`. A runner compares a case only under a policy it
  implements, matching the whole string, and reports any other case as skipped, never as passed or failed. Native
  cases are informative snapshots of one engine build (decision 0001) and never count toward a conformance claim. In
  a native case, a member the capture cannot show is left out of `expect`; where the capture merges a slot's text
  with other text, `texts` holds only the entries' part; `readings` say which.
- **`activated`** on a chat message: the message is a generation whose reply was accepted, and the list gives that
  generation's activation history (Lore §6.4) as refs: the entries it admitted, those later dropped at placement
  included; `[]` when it admitted none. (The member keeps its name; in Lore's terms these are the admitted entries.)
  Only assistant messages carry it. Timers count only messages that carry it. Absent: the message is not a
  generation (a greeting, an imported or hand-written message). The list is an input taken as given; a runner does
  not recompute it.
- **`seed`**: as in `mors.preset.case`. Absent: the case makes no random draw; a runner that would need one reports a
  case error.
- **`message_count`**: the message count of the Lore §6 input, read by `window`. Absent: the number of messages in
  `chat`.
- **`profile`**: the Lore profile the case is written for (§4.1), `keyword` or `extended`.
- **`placed`**: `{slots, outlets}`, the ordinary slots (Lore §5.1) and the named outlets that the host prompt
  places (Lore §5.1, step 9). Absent, or a member absent: every slot (or outlet) of that kind is placed.
  `author_note_top`, `author_note_bottom`, `personality_append` and `scenario_append` are not listed: the first two
  follow `author_note`, and the append slots always go with their card field (Preset §6.3). `at_depth` is always
  placed; listing it changes nothing. `placed` says what the host places, not what the consumer implements: a slot
  outside the consumer's profile is handled as Lore §4.2 says, whether or not it is listed.
- **`author_note`**: whether the host's Author's Note is in the prompt. Absent: `true`. With `false`, the entries of
  `author_note_top` and `author_note_bottom` are dropped: no fallback, no diagnostic, and their decisions are
  `placement` stops with reason `unbound_slot`. They appear under no `by_slot` key. With `true` they are listed
  under their own slot keys, and `texts` for those keys holds only the entries' part (a lore case has no note text);
  under a profile without those slots they fall back (Lore §4.2) and are listed under the slot they fell into.
  (Unlike `mors.preset.case`, where `author_note` is the note's text and absent means left out. Each format follows
  its own convention for an absent member: here, as for `placed`, absent means in the prompt.)
- **`names`**: `{char, user}`, the character's and the persona's names for name substitution in entry content (Lore
  D2; tokens as in Preset §6.4). `codepoints/4` costs and `texts` see the substituted content. Absent: no
  substitution, and the case must not depend on it. Which other text sees the substitution is Lore's: keys and
  patterns are matched as written (§6.1), and the lore buffer holds substituted content (§6, step 7).
- **`context`**: `{tokens}`, the host's context size in cost units, of which a `context_fraction` budget is a
  fraction (the double product, rounded down, Lore §6 step 8). Absent: the case must not use `context_fraction`.
- **`cost`**: `{"kind": "codepoints/4"}`: an entry costs ⌈n ÷ 4⌉, where n is the number of Unicode code points in its
  content after name substitution, as written (not normalised); joiners cost nothing.
  `{"kind": "fixed", "costs": {"<ref>": n}}`: the cost of each entry; `costs` lists every entry of every bound book,
  and a case that leaves one out is invalid (an entry without a usable id, Lore §3.1, has no ref and is not
  listed). Absent: `codepoints/4`. Budget figures (`budget.tokens`, book budgets, `context.tokens`) are in the same
  units.

**Lore 0.2 cases.** A case that binds a Lore 0.2 book, or holds `engine`, `preset`, `state`, `global` or `lore`, is a
Lore 0.2 case; the Lore 0.2 cases are in `lore/cases-0.2/` and their books in `lore/books-0.2/`. A runner that
implements only Lore 0.1 reports them as skipped. A Lore 0.2 case may bind books of both versions (Lore 0.2 §3.3).
Its inputs, beside those above:

- **`engine`** (Lore 0.2): the engine's claim for MORS State as a Lore 0.2 host (Lore 0.2 §4.1, §4.3; State §15.2):
  `level`, `S0`, `S1` or `S2`, and, only with `S2`, `window`, an integer ≥ 1, for "S2 within window N" (State §8.2).
  Absent: the engine does not implement MORS State, so conditions, effects and a book's captures are handled as Lore
  0.2 §4.2 says, and `preset`, `state` and `global` are not read. A case for an engine with State binds no Lore 0.1
  book whose reserved members it relies on being read: they are never read (Lore 0.2 §3.3).
- **`preset`** (Lore 0.2): the chat's preset as a **State document**, as in `mors.state.case`: `id` (REQUIRED), `name`,
  `requires` with only `state`, and the State members (`state_version`, `variables`, `captures`, `uses`,
  `migrations`). It owns the namespace `chat` (State §4.1) that conditions read and effects may write, and comes first
  in owner order. Absent: no preset is bound, and no owner holds `chat` (a read of it gives `null`, State §4.2). Its
  captures do not run in a lore case. Diagnostic paths into it are those of a whole preset (`/variables/0`).
- **`state`** (Lore 0.2): the snapshot the conditions read (Lore 0.2 §6.11; State §2), written as the `head` of a
  `mors.state` document (State §12.1): `chat`, `namespaces` (by key) and `locked`; `picks` is allowed and not read.
  The runner derives nothing: the snapshot is given as the chat holds it before the generation. A variable of a bound
  owner that it leaves out, or a namespace it leaves out, takes its initial values (State §9.1), and a value of a
  variable that no bound owner declares is unreadable. The snapshot is also the base of the lore part's operations
  (State §5.4), and `locked` the variables a lock holds (State §10.4). Absent: every variable at its initial value,
  nothing locked.
- **`global`** (Lore 0.2): the host's cross-chat store, an object, read by conditions as `global` (Lore 0.2 §6.11).
  Absent: `{}`.
- **`lore`** (Lore 0.2): the chat inputs of Lore 0.2 §6.10, `{exclude, budget, entries}`, with the names MORS Chat 0.1
  gives them in `settings.lore`, so a host copies them. `budget` replaces members of the case's `budget` as §6.10 says,
  `entries` keys are refs. Absent: no chat input.
- **Counts.** A condition reads `history.count` as the message count (`message_count`, else the length of `chat`), and
  `history.user_count` and `history.assistant_count` as the user and assistant messages of `chat`; a case whose
  conditions read either of those two gives no `message_count` other than the length of `chat`. `activations()` and
  `max_activations` count the messages of `chat` whose `activated` lists the entry (Lore 0.2 §6.4), as timers do.

### Expectations

- **Slot keys**: `by_slot` and `texts` are keyed by slot: a slot name, `at_depth:<depth>:<role>` (depth in decimal,
  role always written) or `named:<outlet>`. They name where entries end after Lore §5.1: `by_slot` lists the entries
  whose result is `delivered`, an entry that fell back under the slot it fell into; a dropped entry and a
  `fired_empty` entry are listed under none. Each listed key compares on its own: `by_slot` as an ordered list of
  refs, `texts` as the slot's joined text (Lore §5). `[]` and `""` mean empty; a key the case leaves out is not
  compared. For an `at_depth` key, `texts` is a comparison string: the contents of the entries that give a message,
  in slot order, joined with the joiners of Lore §5 as if they shared one message, although each is its own message
  there (an entry with empty content gives none and adds no joiner).
- **`decisions`**: compared by `entry` (a ref), not by position or length; entries not listed are not compared. An
  item may list any MORS Trace 0.2 `Decision` field except `ref`; `stage` stands for `stopped_at`. Object-valued
  fields compare by JSON equality, except `roll.value` (see `rolls`) and `placement`, which compares `requested` and
  `status` only: a lore case has no delivery records, so `delivery` and `deliveries` are never listed. In a lore
  case, `delivered` means admitted and placed in a slot; an admitted, placed entry with empty content is
  `fired_empty`. `matched_keys` holds what Trace §2 says (the primary keys as written and, for a regex trigger, its
  pattern; secondary keys are not listed, and a tag, `always`, sticky, evidence or requested route lists none) and
  compares as a set. `woken_by` compares as a set, like `matched_keys`.
- **`requires`** on an expected decision: the policy-optional Trace 0.2 values (Trace §1) that its `via` or `reason`
  uses, as capability names (`via.tag`, `reason.window`). The runner takes the producer's capabilities from its Trace
  `producer.capabilities`. For an engine that writes no trace, they come from the runner's configuration, which the
  runner reports with its results. A capability the producer does not claim takes that field out of the comparison
  (`via` for `via.*`, `reason` for `reason.*`), and the rest of the item is compared. `requires` is an annotation and
  is never compared itself. Absent: every listed field is compared. A producer under the `portable` policy is taken to
  claim the values Trace §1 makes non-optional for it; `requires` naming one of them changes nothing in a portable
  case. Native snapshots list no `requires`: their policy names one engine build, which produces every value the
  snapshot shows.
- **`no_decision`**: a list of refs, each naming an entry that must have no decision, such as an entry of a book that
  is not bound (Lore §3.1). A ref listed here and in `decisions` is a case error. Absent: not compared.
- **`rolls`**: addressed rolls of Lore §6.7, each `{address, u}`. `address` lists the address parts, the pass in
  decimal. `u` is the roll truncated toward zero to 10 decimals. Compared by address; `"u": null` means no roll was
  drawn at that address, whether or not any evaluation reached it (a group with no `select`, or with no candidates).
  Rolls the run drew at addresses the case does not list are not compared.
- **Truncated values**: `u` in `rolls` and `value` in a decision's `roll` compare after the produced value is
  truncated toward zero to 10 decimals; the two are equal when they differ by less than 5 × 10⁻¹¹.
- **`passes`**: the number of scan passes that ran, as MORS Trace 0.2 `passes`. A case lists it only where the count
  does not rest on an open point of Lore, or with a reading. Absent: not compared.
- **`budget_used`**: Trace `budget.used`: the total cost of the entries admitted at Lore §6 step 8, budget-exempt
  ones included, with or without a merged budget. Absent: not compared.
- **`lore_part`** (Lore 0.2): the generation's lore part (Lore 0.2 §6.12; State §7.1), a list of
  `{ref: {binding, entry}, ops}` items in State's shape (the ref as an object, not as a string), compared as a list:
  the same length, item by item, by JSON equality. `[]` means that no entry staged an operation. Absent: not
  compared.
- **`staged`** (Lore 0.2): the state after the lore part is applied to the snapshot, which the assembly's templates
  read after lore activation (State §15.1 item 3), written as `state` is, with every declared variable of every bound
  owner at its value. Each member it lists (`chat`, `namespaces`, `locked`) compares as a whole, by JSON equality, as
  `state` does in `mors.state.case`: `locked` as a list in the order of State §12.1, `[]` equal to an absent `locked`,
  and `namespaces: {}` equal to an absent `namespaces`. Absent: not compared.
- **Diagnostic items**: `code`, `level` (Trace's `severity`), `ref` (an entry ref, or a binding id for a book-level
  finding), and per code: `check` for `lore.invalid` and `lore.lint`; `index` for a `lore.invalid` or `lore.lint`
  item about an entry without a usable id (Lore §3.1), whose `ref` is then the binding id (a book-level item has no
  `index`); `feature` for `lore.unsupported`; `slot` and `fallback` for `lore.unbound_anchor` (`slot` in the
  slot-key syntax; `fallback` is the slot key the entries went to, or `null` when they were dropped). These flat
  fields stand for the `data` members of the same names in Lore §6.8, which lists their values: `feature` is the
  activation member (`secondary`, `window`, `greetings`, `probability`, `group`, `timing`), the trigger type
  (`regex`, `tag`), or `slot`. Levels are those of Lore §6.8. A field the item leaves out is not compared. The
  diagnostics rule of `mors.preset.case` applies (a multiset; no extra diagnostic), so how many items one finding
  gives follows Lore (one `schema` item per entry or book, however many violations: Lore §3.1, §6.8), or the case's
  reading.
- **Lore 0.2 decisions and diagnostics.** The reasons `max_activations` and `state_condition` are eligibility stops
  (Lore 0.2 §6.9), written with `stage: "eligibility"`; like every eligibility stop they carry no `pass`, `matched_keys`
  or `via`. `feature` of `lore.unsupported` may also be `when`, `effects` or `captures`, and `check` of `lore.invalid`
  one of State's checks (Lore 0.2 §3.1). For the codes of MORS Logic and MORS State that a Lore 0.2 engine reports (Lore
  0.2 §6.8), an item lists `ref`, the id Lore 0.2 §6.8 and State §14 give (an entry ref, a binding id, or a namespace
  key for State's bind diagnostics); `path`, a JSON pointer into the document that holds the mistake (a book, or the
  case's `preset`; `"path": null` asserts that the diagnostic has none); and the normative `data` members of State §14
  as flat fields (`check`, `op`, `reason`, `var`, `writer`, `namespace`), or `limit` for `logic.limit`. A `lore.invalid`
  item, for one of State's checks too, lists the members above for `lore.invalid` and no `path` (Lore 0.2 §6.8). The
  diagnostics compared are those of one run: the load diagnostics of the bound books and of the `preset`, once each;
  State's bind diagnostics and `state.level`, once; and those the run makes, staging the lore part included. A book the
  chat leaves out (`lore.exclude`) is not bound and gives none.

## `mors.lore.roll-cases` 0.1 — Lore addressed rolls

`tests/lore/roll-vectors.json`: `{format, version, description, rows}`, one row per addressed roll of Lore §6.7.
Each row has an `id`, a `kind`, an `address` (the address parts as a list, the pass in decimal; the runner joins
them with U+0000 and encodes UTF-8) and a `seed` (decimal string), optional annotations `note`, `reading` and
`used_by` (never compared), and an `expect`:

- kind `roll`: `h` (64-bit FNV-1a of the address), `x` (the mixed value) and `u` (the roll as a JSON number);
- kind `choice`: also `members` (`{ref, weight}` in (binding rank, id) order) in the row; `expect` lists `u` and
  `winner` (the first member whose cumulative weight exceeds `u` × total), and may add `h` and `x`.

`x` is `mix64((seed ⊕ h) + 0x9E3779B97F4A7C15)`, before the shift; `h` and `x` are written as `0x` and 16 lower-case
hex digits and compare as integers; `u` compares by equality.

A row with a `reading` stands for a roll whose address depends on an open point of the text; the reading names the
interpretation it assumes.

## `mors.state.case` 0.1 — one step on one chat

One JSON file holds the documents a chat binds, the engine's claim, the chat as the host stores it (its start and its
path), and **one step**: one thing the story or the user does to the chat. `expect` says what the chat holds
afterwards. Written with the first MORS State 0.1 cases ([State §16](../spec/state/0.1/spec.md#16-conformance));
fixtures in [`state/`](README.md#state). Where a State case needs what a `mors.preset.case` already has (a history
message, a commit, a diagnostic item, what "passes" means), it uses the same members and rules, and this section says
only what differs.

```jsonc
{
  "format": "mors.state.case", "version": "0.1",
  "id": "state-conform-round-01",
  "description": "…",
  "engine": { "level": "S2", "hosts": ["preset", "lore"] },        // "window": N for "S2 within window N"
  "preset": { "path": "../documents/harbour-log.preset.json" },    // relative to the case file, or { "inline": {…} }
  "books": [{ "binding": "breakwater", "kind": "chat", "rank": 1, "book": { "path": "../documents/breakwater.book.json" } }],
  "agents": [{ "key": "lookout", "continue": true, "declarations": { "uses": [{ "namespace": "chat" }] } }],
  "card": { "mors_state": { "seeds": [{ "var": "chat.clock", "value": "Day 1 · 05:40" }] } },
  "start": { "seeds": [{ "op": "set", "var": "chat.clock", "value": "Day 1 · 05:40" }], "manual": [] },
  "history": [
    { "id": "m0", "role": "assistant", "kind": "greeting", "card_greeting": 0, "content": "…",
      "commit": { "seeds": [{ "op": "set", "var": "chat.tide", "value": 9 }] } },
    { "id": "m1", "role": "user", "content": "…" },
    { "id": "m2", "role": "assistant", "active": 0,
      "swipes": [{ "content": "…", "raw": "… [TIDE +1]",
                   "commit": { "captures": [{ "capture": "tide", "ops": [{ "op": "add", "var": "chat.tide", "value": 1 }] }] },
                   "manual": [{ "ops": [{ "op": "lock", "var": "chat.tide" }] }] },
                 { "content": "…" }] }
  ],
  "step": { "kind": "reply", "type": "normal", "id": "m3", "text": "… [CLOCK: Day 1 · 07:10]",
            "writes": [{ "block": "harbour_state", "target": "chat.coins", "value": 7 }],
            "lore": ["breakwater/lamp_room"], "picks": {}, "agents": [] },
  "expect": { "state": {}, "commit": {}, "stored": "…", "path": [], "start": {}, "output": "…", "export": {},
              "diagnostics": [] },
  "readings": { "/expect/state": "why this expectation rests on a reading" }
}
```

### Inputs

- **`engine`** (REQUIRED): the claim of State §8.2. `level` is `S0`, `S1` or `S2`; `window`, an integer ≥ 1 and only
  with `S2`, makes it "S2 within window N". `hosts` lists the host parts the engine implements: `preset` (always) and
  `lore` (MORS Lore 0.2 declarations, captures and effects, State §15.2), which every case that binds a book claims.
- **`preset`** (REQUIRED): the chat's preset, as a **State document**: the members a preset carries at its top level
  for State (State §15.1 item 1): `id` (REQUIRED; the owner id an export names, State §12.1), `name`, `description`
  and `license` (informative), `requires` with only `state` (a level as State §8.2 writes it: `"S0"`, `"S1"`, `"S2"` or `{ "level": "S2", "window": N }`), and
  `state_version`, `variables`, `captures`, `uses` and `migrations` (State's `$defs/HostDeclarations`). The rest of a
  preset (blocks, options, transforms) belongs to MORS Preset and is not in a State case: the step gives what the
  assembly produced. Diagnostic paths into the document are the pointers a whole preset would have
  (`/variables/3/default`, `/captures/1/ops/0`).
- **`books`**: the bound lorebooks, each `{binding, kind, rank, book}` as in `mors.lore.case`, `book` being `path` or
  `inline`. Owner order (State §4.1) follows `rank`, then binding id (MORS Lore §6.5). A book is a MORS Lore 0.2
  fragment as State §15.2 draws it (the shape of `examples/state/*.lore-fragment.json`): `book` with `id`, `name` and
  `state` (State's `$defs/BookState`), and `entries`, each with a unique `id` and, where it has them, `effects`
  (`$defs/Effects`). Content, activation and groups are informative here: lore activation is MORS Lore's, and the step
  names the entries it admitted. Diagnostic paths into a book are pointers into that document
  (`/book/state/variables/0/default`, `/entries/1/effects/0`).
- **`agents`**: the enabled agents (State §15.3), as stubs: `key` (an `Id`); `continue` (default `true`), whether the
  agent's trigger includes `continue`, so that it runs again for one (State §7.3); and `declarations`, its State
  members (`$defs/HostDeclarations`: `uses` lets it write another owner's variables, State §4.3). An agent that is not
  listed is not enabled. Absent: no agent is enabled, so every verdict's fallback is recorded (State §3.6).
- **`card`**: the card as the chat binds it now: `mors_state`, its `CardSeeds` (State §9.2). A `greeting` step and a
  `rebuild` read it. The seeds a chat already recorded are in `start` and in the greeting commits.
- **`cards`**: in a group chat, the members' cards in the group's member order, each as `card` is; a case gives
  `card` or `cards`, not both. A `rebuild` records the start seeds from them as State §9.2 says for a group chat.
- **`start`**: the chat start's record, a `StartCommit` (State §7.1): `base` (from an import), `seeds` (the start
  seeds recorded when the chat was created) and `manual` (the start-state manual commits, in the order made). Absent:
  an empty start.
- **`history`**: the current path, oldest first, written as in `mors.preset.case`: `id` (REQUIRED, unique), `role`
  (`user`, `assistant` or `system`), `kind: "greeting"` on a greeting, `name` (informative), `content` (the stored
  text), `raw` (the raw text, where the host kept it), `commit` (a State `Commit`, §7.1) and `manual` (its manual
  commits, in the order made); or, for a message with swipes, `swipes`, a list of `{content, raw, commit, manual}`,
  with `active` (default 0), and its own `manual` for its manual commits of scope `message` (State §10.2). `card_greeting`, on a greeting or on one of its swipes, is the card greeting it shows (`0`
  for the card's first message, `1`, `2`… for its alternates, as `CardSeeds.greetings` counts them). A message without
  `commit` has an empty commit, as a Preset 0.1 greeting does. The commits are the record the chat holds: the runner
  replays them (State §8.1) and never runs captures again for them. A commit or a manual commit that the State schema
  refuses makes the case invalid. The `state_version` the chat recorded for each owner (State §11.4) is the one its
  document has before the step.
- **`step`** (REQUIRED): one action, by `kind`:

  | `kind` | Members | What happens |
  |---|---|---|
  | `send` | `id`, `text` | the user sends `text` as a new message `id`, which the host accepts (State §6.4, source `user`) |
  | `greeting` | `id` or `target`, `card_greeting`, `text` | a greeting swipe is created (State §9.3): a new greeting message `id` at the end of the path, or a new swipe of the greeting `target`, made active; `text` is after name substitution |
  | `reply` | `type`, `id` or `target`, `text`, `writes`, `lore`, `picks`, `agents`, `status` | a generation ends (below) |
  | `select_swipe` | `target`, `swipe` | the user chooses swipe `swipe` (0-based) of `target` |
  | `edit` | `target`, `text` | the user replaces the stored text of `target`'s active swipe with `text`; its re-read captures run (State §10.1) |
  | `reprocess` | `target` | State §10.1, on `target`'s active swipe |
  | `manual` | `ops`, `scope` | the user makes a manual commit (State §10.2) of scope `scope` (`message` or `swipe`; absent: `swipe`), attached to the last message of the path (with `swipe`, to its active swipe), or, without a scope, to the chat's start when the path is empty |
  | `delete` | `ids` | the user deletes the messages `ids` (State §10.3) |
  | `fork` | `at` | the user forks a new chat whose path ends with `at`; `expect` describes the new chat |
  | `rebuild` | — | State §9.4, over the current path |
  | `bind` | `preset`, `books`, `agents`, `card` or `cards` | the chat binds these documents from now on (State §2, "Bind"); a member left out keeps the case's |
  | `import` | `document` | a `mors.state` document (`path` or `inline`) is imported into the chat (State §12.3); it passes the State schema, except in a case that expects it refused for its format (`state.import` with `reason` `format`), where it fails it |
  | `export` | — | the chat's state is written as a `mors.state` document (State §12.2) |
  | `read` | `template` | `template`, a MORS Logic template, is evaluated as the content of a preset block in the assembly of the next normal generation, with nothing staged (State §15.1 item 3); nothing changes |

  A **`reply`** is a generation: `type` is `normal` (the default; a new assistant message `id`), `regenerate` or
  `swipe` (a new swipe of `target`, made active; a target without `swipes` keeps its content and commit as swipe 0),
  or `continue` (`target` is extended, State §7.3, §15.1 item 5). `target` defaults to the last message of the path.
  `text` is the reply text that captures read (MORS Preset §9.4); for a continue it is the continuation alone, `R`,
  which follows the target's raw text. `writes` are the template writes the assembly made, in evaluation order, each
  `{block, target, value}`: the block that ran the `#set`, the path it wrote (State §5.1) and the value it computed; the
  runner stages each as MORS Preset §9.3 and State §5.3 and §5.4 say. `lore` lists the entries lore activation admitted,
  as refs `"<binding>/<entry>"`, in any order; the runner stages their effects (State §15.2). `picks` are the picks the
  assembly staged. `agents` are the agent parts made for the reply, each `{agent, phase, ops}` (`$defs/AgentPart`), in
  the order made. `status` is `completed` (the default), `stopped` or `failed`. A `stopped` generation is one the host
  keeps (MORS Preset §9.3): a normal reply's new message, a regenerate's or swipe's new swipe (made active), or a
  continue's continuation, appended to the target's stored text. Captures do not run on it, its writes, lore entries,
  picks and agent parts are discarded, and its text is stored as it came; a new message or swipe has no commit
  (`commit: null`), and a continue's target keeps its commit. A `failed` generation leaves the chat as it was. A step
  that breaks a rule of State (a
  `swipe` of a user message, a `target` that is not on the path, a ref to an entry no bound book holds) is a case
  error.

### Expectations

What "passes" means is as for `mors.preset.case`: a runner compares only the members `expect` lists; a case without
`expect` is not a test; a case that breaks a rule of this format is a case error; `null` for a member of an expected
item means the member must be absent, unless State gives `null` as a value of it (a variable's value, an operation's
`value`); and `readings` (with `reading` on any item) are annotations. Numbers compare by value and maps by their key
sets. The members:

- **`state`**: the head after the step (State §2), written as the `head` of a `mors.state` document (State §12.1):
  `chat`, `picks`, `namespaces` (by key, one member for each bound owner other than the preset) and `locked`. Each
  member it lists compares as a whole, by JSON equality; `locked` as a list in the order of State §12.1, `[]` equal to
  an absent `locked`, and `namespaces: {}` equal to an absent `namespaces`. A member it leaves out is not compared.
  After a `fork`, the head of the new chat.
- **`commit`**: the commit of the step's message after the step: of the new message or swipe for `send`, `greeting`
  and `reply`; of the target's active swipe for a continue, `reprocess`, `edit` and `select_swipe`. Its parts compare
  one by one by JSON equality, an absent part equal to an empty one (State §7.1: `[]` or `{}`), except
  `capture_errors`, which compares as in `mors.preset.case`: item by item, in order, on the members each expected item
  lists, the two lists of the same length; an expected commit without `capture_errors` asserts that no capture failed.
  `null` means no commit.
- **`stored`**: the stored text of the step's message (its active swipe) after the step, exactly. A State case has no
  `stored` transforms, so where captures ran it is the text that State §6.5 step 4 leaves.
- **`path`**: the path after the step, every message in order, each an item `{id}` with, optionally, `active`, `message_manual`
  (for a message with swipes, its own manual commits of scope `message`) and, for its active swipe, `commit`, `manual` and
  `stored`. The ids compare as a list: the same messages, in the same order.
  The other members compare where an item lists them: `commit` as above, a message that holds no commit (a Preset 0.1
  greeting, or one whose commits an import removed) comparing equal to `{}`; `manual` and `message_manual` as lists, by JSON
  equality, an absent `picks` in a manual commit equal to `{}`; `stored` exactly; `active` as a number.
- **`start`**: the chat start's record after the step, `{base, seeds, manual}`, each member compared where listed:
  `seeds` and `manual` by JSON equality, `[]` equal to an absent list; `base` as `state` compares, and `"base": null`
  means no base.
- **`output`**: the output of a `read` step, exactly (MORS Logic §8).
- **`export`**: the document an `export` step writes. The members it lists compare: `format`, `version`, `level` and
  `window` (`null`: absent) by value; `log` as below (`null`: absent); `head` as `state` compares; `owners`
  item by item, in order, the two lists of the same length, on the members each expected item lists; `position` on
  the members it lists, and its `last` on the members that lists. `producer`, `created` and `extensions` are the
  engine's own and are not listed. A `log` holds members that State leaves optional (`id`, `sha256`) and members with
  defaults, so it compares by its parts: `start` as the `start` expectation compares (an absent `start` equal to an
  empty one), and `messages` item by item, in order, the two lists of the same length, each on the members its
  expected item lists: `id`, `role` and each `sha256` exactly, `greeting` and `active` by value (absent equal to
  `false` and `0`), and `swipes` item by item, the two lists of the same length, an expected `null` matching only
  `null`, each swipe on the members it lists: `commit` as `commit` compares (an absent commit equal to `{}`) and
  `manual` as in a `path` item (an absent `manual` equal to `[]`).
- **`diagnostics`**: a multiset, as in `mors.preset.case`: no extra diagnostic is allowed, and each item compares
  `code`, `level`, `id`, `path` and the normative `data` members of State §14 (and of MORS Preset §14 for the codes it
  defines), each only where the item lists it. The diagnostics compared are: the load diagnostics of the documents
  bound before the step, and of each document a `bind` step brings, once each; the bind diagnostics (State §4.5) and
  `state.level`, once for the binding before the step and once more for a binding that a `bind` step makes; the
  diagnostics the step makes (State §5.2, §5.3, §5.5, §6.5, §8.2, §10.1, §10.2, §11.4, §12.3); and the replay diagnostics
  (`state.replay`, `state.migrate`) of deriving the head after the step, each once. Diagnostics of the states derived
  on the way (the head before the step, a baseline, the states `T` and `U` of a fold) are not compared: a case expects
  each skip of the head after the step once. The `path` of a `state.replay` is a JSON pointer into the case file, which
  holds the host's record (`/history/2/commit/captures/0/ops/1`, `/start/seeds/0`); the `path` of a load diagnostic
  points into its document (above), as does the `path` State §14 gives a bind diagnostic, an effect's
  `state.effect_error` or a book capture's `capture.error`; `"path": null` asserts that a diagnostic has none, as State
  §14 says of `state.locked`, `state.name`, `state.unsupported`, `state.level`, `state.migrate`, `state.manual_refused` and
  `state.import`. `id` is the one State §14 gives: for the preset's findings as MORS Preset §14 gives it (a variable's
  `name`, a capture's `id`, a block's `id` for a template write); for a book's as MORS Lore §6.8 does (an entry's ref
  `"<binding>/<entry>"`, or the binding id); a namespace key for the bind diagnostics and `state.migrate`; the message
  id for `state.replay`.

Not yet in the format: stage capture records (the `captures` of `mors.preset.case`), several steps in one case, hidden
messages, the stop of a generation that is `quiet` or `impersonate`, and greetings that a step reads from `cards` (a
group member's greeting); they come with the first case that needs them.
