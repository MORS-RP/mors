# Changelog

Each module is versioned separately. Drafts change without notice until published.

## Unreleased
- **State 0.1 draft: KazumaONIISAN's review** (S-Q18 to S-Q21). KazumaONIISAN, the author of Megumin Suite, answered
  the editors' questions about names, edits and manual fixes. Thank you!
  - **Names that grow** (§5.5): a map may declare `names`. The story's writers reach a record by its key, a nickname
    it lists, or the one key that a prefix fits either way ("Resha" and "Resha Helios"). A name that fits two
    records makes a new one and reports `state.name`; the engine never guesses.
  - **Re-reading on edit** (§10.1): a capture with `strip: false` runs again when the stored text is edited
    (`on_edit`, default true there) and replaces only its own entries. Moved in from "Planned for 0.2".
  - **Manual commits have a scope** (§10.2): `message` holds for every swipe of the message, `swipe` (also when
    absent) for the swipe that was active. A host SHOULD let the user choose and default to `message`.
  - **Locks a host shows** (§10.4): next to the value, and when a lock stopped a write.
  - **Preset 0.1 revision 19** (§9.7), Chat (`scope`; a message's own `manual`), Trace 0.3 (`scope` on `manual`
    events, `captures` and `commit` on `edit` events, `state.name`), the schemas and `tests/FORMAT.md`
    (`message_manual`, the `manual` step's `scope`) follow.
- **Logic 0.1 revision 3 (editorial):** §1 names MORS Memory Expressions as the separate language of Agents 0.2
  Memory functions; §§2–12 are unchanged from revision 2. The Lucien example and Agent Studio demo are now in English.
- [Agents 0.2](spec/agents/0.2/spec.md) now includes the full Core specification.
  Memory can run locally, pass private results to later steps and ask typed
  questions only when needed. See [the local cases](tests/agents/0.2/local.json).
- [Decision 0013](decisions/0013-memory-expression-values.md) sets the
  direction for sharing value rules between Logic and ME in a future
  Agents format. The [migration plan](docs/reference/memory-migration.md)
  remains a draft. Agents 0.2 evaluation is unchanged.
- **[MORS Memory Expressions (MORS ME)](spec/agents/0.2/spec.md#19-mors-memory-expressions-mors-me)** names the existing language
  of Agents 0.2 Memory functions. Adds a [Promises walkthrough](docs/guides/memory-expressions.md),
  [embedding notes](docs/reference/memory-expressions.md) and [interpreter cases](tests/agents/0.2/expressions.json).
  Clarifies where MORS Logic applies. Agent files, language semantics and profile names are unchanged.
- **[Updating an installed agent](spec/agents/0.2/spec.md#22-updating-an-installed-agent)** extends the
  Agents 0.2 draft with update review, opt-in copying of compatible Memory,
  swipe ownership and rollback. Includes [update cases](tests/agents/0.2/updates.json).
  Existing files and the JSON Schema are unchanged.
- **[MORS Agents 0.2](spec/agents/0.2/spec.md), draft for review** adds Memory,
  Panels and Privacy. Includes a versioned schema, a migration guide, four
  portable programs and a fixed two-turn Promises case. Agents 0.1 remains available.
- **MORS Agents 0.1, first draft** (`spec/agents/0.1/spec.md`, `schemas/agents/0.1/schema.json`, seven synthetic
  examples in `examples/agents/`, draft decision [0011](decisions/0011-code-in-agents.md)): background helpers as
  files. Triggers and phases; steps that read the chat, ask a model, compute, roll, pick or run a sandboxed pure
  function (the optional Scripted profile); writes to declared state; outputs as channels a preset places, panels,
  notes, choices, proposals and revisions; a capability manifest derived from the file, for consent; and the replay
  rule (model answers are recorded inputs, so a replay never calls a model). Written on 2026-12-23, before MORS State
  0.1, Chat 0.1 and the Logic module; its second pass (AG-Q1 to AG-Q6, decided 2026-12-26) makes it a host of MORS
  State: an agent declares State's members in `state` (its namespace is its `key`), reads and writes through State's
  roots and `uses`, keeps its operations in State's agent part and everything else (channels, notes, choices,
  proposals and the user's decisions, a revision, range records) in an **agent record**; a refused write is skipped
  alone; a first run that reads `first_run_only` inputs marks its part `seed`; at S0 an agent runs and its writes are
  ignored. Annex A says which of its earlier proposals State took over (a `max_step` in scale steps is still open).
  `ask` answers can now be held to closed lists computed for the run (`one_of`, and `choice` as an expression) and to
  limits (`max_length`, `max_items`), and engines SHOULD constrain decoding to the answer's form. For a small
  on-device model this is what keeps a list of ids from holding an id that doesn't exist (§7.6).
- **State 0.1 draft** (with MORS Agents AG-Q4, AG-Q5): an agent part applies operation by operation, like the template
  part: a refused operation is skipped alone, at commit and on replay (§5.3, §8.1; it had kept the all-or-nothing rule
  from before captures became all or nothing one by one). `AgentPart` gains `seed` (text and schema): the part of a
  first run that sets values from the earlier history conforms with no base, so `max_step` does not hold it back
  (§5.4). §15.3 now describes MORS Agents as the host. The case `state-owner-agents-01` changes: `lookout`'s allowed
  write applies and its part is recorded with that one operation (derived again from the text and checked against
  the MORS Playground, changed for the rule).
- **Chat 0.1 draft:** an alternative may carry `agents`, the records of what agents produced for it besides state
  (MORS Agents §8.3; text and schema).
- Docs: MORS Bench's first tools on the site. The home page card is "early" now: the endpoint that records what any
  app sends, and the first scenario. It is in "It started with a benchmark", in the tools of What is MORS, in the
  traces guide (where to see the sent request) and in the README.
- **State 0.1 draft: locks on key paths into maps** (S-Q15 reversed). A user can lock one entry, such as a notebook
  record an agent keeps rewriting, without freezing the whole variable (§10.4).
  - An operation at or under a lock path is skipped. One above it is skipped only when it would change the locked
    value (§5.2, new step 5; `state.locked` then carries `data.lock`).
  - Each lock path is switched on its own; a lock through a list fails with `path`.
  - `locked` lists lock paths (text and schemas; Trace redacts their key segments).
  - Two host functions read the locks: `state_locked(path, key…)` and `state_unlocked_keys(path, key…)` (§3.7).
    **Preset 0.1 revision 18** and the Lore 0.2 draft list them; the checker knows them.
  - Four new State cases (`state-lock-key-01` to `-04`). No existing expectation changes; the MORS Playground,
    changed for the rule, passes all 85.
- Docs: "It started with a benchmark" in What is MORS. Many failures blamed on the model come from the app around it.
  MORS began as the groundwork for measuring that app, next to RP-Bench, which measures models. The planned benchmark
  will compare apps through an adapter, without asking them to work alike inside.
- Docs: a "Help shape MORS" page (what to try, by who you are; what helps most; where the drafts need people; where to
  write), linked from a new first screen on the home page ("Lorebooks and presets you can carry, and check"; Start
  here, Help shape MORS, Explore a trace; "Usable today" and "Still being designed") and from the sidebar. The README
  and What is MORS say that the three implementations were written by AI coding agents under the editor's direction.
- Docs, accuracy (from an outside read of the site before inviting maintainers):
  - **Compatibility.** The home page and Start here no longer promise that every app runs a file the same way: apps
    that support the same features do, and what doesn't carry over is said.
  - **Traces.** A trace shows the prompt the app assembled, before the provider adapter, not "what the model received"
    (guide, viewer, glossary "Assembled prompt").
  - **Randomness.** It is reproducible from recorded inputs, not absent.
  - **Chat.** A chat file holds one path; branches are files of their own or a bundle (home, What is MORS, spec page
    note).
  - **Redacted traces.** They still show ids, variable names and numbers.
  - **State.** It follows the changes recorded with each message, not their edited text (the gold example).
  - **Claims.** Conformance claim examples follow Lore §4.3 and Preset §13 everywhere.
  - **Code.** "No code" now says no executable code.
  - **SillyTavern.** The FAQ names the extension, and the State guide tells the S1 conversion from the S2 extension
    apart.
  - **Logic** gets a card on the home page.
  - **Starting points.** Lore 0.1 or 0.2: where to start.
  - **Merge** introduces itself.
  - **Independent implementations.** Defined as written from the text without reading each other's code, all under
    the editor's direction today.
  - **Governance.** The sentence now says it is a commitment, not yet a system of checks.
- Round 6 (2026-12-26), from the notes of the engine that implemented Preset revisions 14–16, State 0.1 and Lore 0.2
  from the text (no case disputed), its display work, and the earlier queue. No case expectation changes.
  - **Preset 0.1 revision 17.** The card's description, personality, scenario, system prompt and post-history
    instructions (the text members of `card`) are trimmed before name substitution, as SillyTavern does (6.4).
    Corrected the same day: the first text also trimmed the depth prompt and the persona's description, which
    contradicted §6.2 ("whitespace is text") and the case `hawser-depth-space-01`; an implementation found it (134 of
    135 cases under the first text). An adapter that sends a prefill as one message SHOULD join the trailing messages with a
    blank line (8.1). §11.4 gives the minimum that display sanitising removes (scripts, frames and embedded documents,
    forms, `meta`/`base`/`link`, SVG `foreignObject` and animation elements, comments, event handlers, URLs outside
    relative, `#`, `http(s)`, `mailto` and `data:image/` on `img`), what it SHOULD keep (formatting HTML, CSS, `details`,
    SVG drawing), that unknown tags SHOULD show as text, and that a host which changes the output again MUST sanitise
    its own result. §4.3 no longer says that `(opt).a` reads `opt.a` (it is an error at `)`, as 7.8 and the Logic row
    say). Merge-by-key compares keys as JSON values and merges into the first match (9.4); §10.4 gives an example of
    the engine's limits.
  - **State 0.1 draft.** Two keys of a structured capture value that expand to the same text fail with
    `key_collision` (§3.4, §6.3); `delete` on a value that is not a map, a keyed list or `null` fails with `not_keyed`
    (§5.2). Clarified: a default of the wrong type is kept as written and a later write still converts (§3.2); a
    bracket segment already written as a JSON string is a literal key (§6.2); a strip range that overlaps a failed
    match by one code unit is left out whole (§6.5); at S0 a capture tries when its pattern matches (§8.2); seeds of
    one card keep their order (§9.2); imports align swipes by position and compare the receiving chat's active
    swipes (§12.3).
  - **Lore 0.1 revision 10** and the **Lore 0.2 draft**: when only some books have an explicit rank, a book without
    one takes its position in the usual order among all bound books (6.5). Lore 0.2 L2-Q2 is partly decided.
  - **Trace 0.3 draft.** The eligibility reasons `max_activations` and `state_condition` (MORS Lore 0.2), in the
    text and the schema. `display` is the text after the engine's sanitising, before the host's rendering (§2.6).
    `role` appears only on anchors whose placement chooses one (`at_depth`, the Author's Note anchors). A digest key
    MUST be at least 32 bytes. A lore budget's `limit` is always present (`null` without a merged budget; schema
    too), and a replay's `run.settings.budget` is `{}`, never `null`, without a lore budget (§3.4).
  - **FORMAT.** `hidden: true` on a history message; `display` on a continue; an omitted lore case `seed` means no
    random draw.
  - **Tools.** The trace viewer explains the two new reasons; the checker README says how its refusal codes relate
    to the codes cases expect.
- Docs: [MORS for SillyTavern](https://github.com/MORS-RP/SillyTavern-MORS), the SillyTavern extension built on
  `@mors-rp/engine` (0.12.1 with the engine 0.2.1), in the README (built on the implementations, for players), in
  "What is MORS" (the tools, and a step for creators: try the MORS version in SillyTavern and open a reply's trace),
  in the traces guide and on the home page. The creators' agent instructions name it for testing.
- Packages `@mors-rp/tools` and `@mors-rp/schemas` 0.3.1: the regex-script notes (`no_regex`, `format.st_regex`) and
  the checker page's preset-with-regex-export drop; the schemas are unchanged.
- Checker: SillyTavern presets carry only the regex scripts bound to them, so a conversion without any now says so
  (`no_regex`: export the global or character scripts from the Regex extension and convert them together). A Regex
  extension export dropped on its own is recognised (`format.st_regex`) instead of "Unknown kind of file". The checker
  page takes several files at once: a preset and its regex exports convert together, and a regex export dropped while
  a preset is on screen joins it.
- Guides: "Why is the Logic interpreter written in Rust?" in What is MORS.
- Docs: the site and the README name the implementations that pass the conformance cases at `preview-2026-12`
  (`@mors-rp/engine` 0.2.0 with `@mors-rp/logic` 0.3.0, the Python MORS Playground, and an engine inside an app); "What
  is MORS" adds State and Chat to the modules (Preset at revision 16), lists the embeddable engine among the tools
  (no longer "planned"), and points to the Playground on GitHub; the home page gains State and Chat cards and links
  Trace 0.3; the app developers' instructions offer embedding the engine as one option.
- Packages `@mors-rp/tools` and `@mors-rp/schemas` 0.3.0. The tools carry what main holds at `preview-2026-12`: MORS
  Chat files and the SillyTavern chat converter, Lore 0.2 books, State 0.1 checks and Preset 0.1 revision 16. The
  schemas package now exports `lore/0.2`, `state/0.1`, `chat/0.1` and `trace/0.3` as well; the Preset and Lore 0.2
  schemas reference the State schema by its `$id`, so register it first (the package README says how).
- Lore 0.2, first draft (`spec/lore/0.2/spec.md`, `schemas/lore/0.2/schema.json`): MORS Lore 0.1 revision 9 as the
  host of MORS State 0.1 for lorebooks (State §15.2, §17.2) and with the chat's lore settings as inputs (decided with
  the MORS Chat 0.1 draft, C-Q10). `book.state` (State's declarations and captures, `level` with the window form)
  replaces the reserved member; conditions on books (`book.when`), groups (a top-level `groups` list) and entries
  (`activation.when`) read the snapshot once per run, through `chat`, `state`, `global` and three `history` counts, with
  State's host functions and `activations()`, and stop an entry at eligibility with `state_condition` on every route;
  entry `effects` are staged into the reply's lore part, all or nothing per entry; `timing.max_activations` limits an
  entry by its activation history, with the stop `max_activations`, and needs no State; a chat's books left out, its
  budget and its entry switches are inputs of the run (§6.10). An engine without State suppresses the entries a
  condition covers and reports `lore.unsupported` with the features `when`, `effects` and `captures`; State is not a
  profile, and a claim names it ("Keyword + State"). Static checks for conditions and State's checks inside
  `book.state`; mappings for Marinara Engine's activation conditions, schedule, "Ephemeral" count and per-chat
  settings, and for Saucepan's book and chapter switches; section 9 points to MORS State; open questions L2-Q1 to
  L2-Q8. Lore 0.1 stays as published, and a 0.1 book keeps its meaning under 0.2.
- Lore 0.2 conformance cases (`tests/lore/cases-0.2/`, `tests/lore/books-0.2/`, `tests/FORMAT.md`,
  `tools/validate.py`): sixteen cases, their expectations derived twice, blind, and adjudicated, the two derivations
  agreeing on every value. `mors.lore.case` gains the Lore 0.2 inputs `engine` (the State claim), `preset` (the
  preset's State members), `state` (the snapshot), `global` and `lore` (the chat inputs), and the expectations
  `lore_part` and `staged`. The Lore 0.1 cases are unchanged. `tools/validate.py` resolves references between the
  MORS schemas locally (Lore 0.2 reuses State's `$defs`), checks the Lore 0.2 books, cases and spec example.
- Checker, Lore 0.2 (`tools/checker`): reads Lore 0.2 books beside 0.1 (schema, with State's `$defs`); checks
  conditions (syntax, roots, `history` members, random functions, `activations()` arguments, reads outside
  `book.state.uses`), State's checks inside `book.state` (duplicate variables, constraints, reserved namespaces,
  dependencies, migrations, capture targets and patterns, default lints, unbounded lists) and effect targets
  (`effect_var`); reports the profile with "+ State" and the apps that can express conditions, effects, captures and
  activation limits. The SillyTavern converter still writes Lore 0.1, since no SillyTavern setting needs a 0.2 member;
  converting a 0.2 book to SillyTavern or a card lorebook writes the entries a condition or `max_activations` covers
  switched off and reports effects and `book.state` as lost.
- Website: Lore 0.2 (draft) under Lore in the specifications sidebar, with a note of its own.
- State 0.1, the questions its first implementation raised (`spec/state/0.1/spec.md`, `tests/state/`): the
  editors' answers to eleven questions that implementing the draft in the MORS Playground raised. A lorebook that
  names a namespace but declares no variables writes as `lore`, never as `lore:<key>`; a greeting's captures read its
  baseline like any message's, the earlier greetings and the start's manual commits included; the place of a `merge`
  value is the target, and `as` converts a `replace`'s `with` too; `add` on a numeric string fails; normalising
  reports neither a variable that the snapshot lacks nor a `rename` that moves nothing; an import reports one
  `state.import` per reason, compares nothing more after a count difference, and keeps the chat's own commit for a
  `null` swipe entry; a bind reports one diagnostic per operation whose target fails; a continue's template writes
  meet locks where they replay; a template write to an undeclared variable is skipped with `logic.type`. Eleven new
  cases, eighty-one in all; the `null` swipe entry has none, since one step cannot show an inactive swipe's commit.
- State 0.1, the questions the second round of cases left open (`spec/state/0.1/spec.md`, `tests/state/`): a failed
  agent part is not recorded in `agents` and State reports nothing of its own; `state.lint` paths for `unbounded`,
  `enum_alias` and `migration_value`, a lorebook's lint carrying its binding id; an import records the document's
  versions; `null` counts as `0` for `add` on a number only; the log is used only when the last message's active swipe
  matches; `unbounded` counts every list write, once per variable; a lorebook that names a namespace but declares no
  variables is not an owner; entry ids in code point order; a denied template write is reported each time it runs.
  The readings these settle are gone from six cases, and `state-owner-agents-01` now expects its commit and no
  diagnostic.
- State 0.1 conformance cases, second round (`tests/state/`, `tests/FORMAT.md`, `tools/validate.py`): nineteen new
  cases, seventy in all. They cover two captures failing in one message, `state.missing_dependency`,
  `state.effect_error`, `state.manual_refused`, manual commits skipped on replay, the operations `replace`, `remove`,
  `pop`, `shift`, `merge`, `patch`, `delete` and `add` on an ordered enum, capture `when` and `as`, a stopped and a
  failed generation, imports with a hash or swipe mismatch and imports refused for their format or owners, agent
  parts refused by `writers`, a normalisation migration, and the group seeds rule. The first cases follow the
  editors' answers: the readings those answers settle are gone, and the members they fix (an export's log, an
  import's base, and the ids, paths and `data.var` of State's diagnostics) are now expected, derived from the new
  text twice, blind. FORMAT gains `cards` for a group chat, compares an exported `log` by its parts, and says what a
  stopped or failed generation keeps.
- State 0.1, answers to the conformance cases' questions (`spec/state/0.1/spec.md`): a template write that fails is
  not recorded, and one that applies keeps the value the block computed; the lore part lists only entries that
  staged an operation; a re-made agent part keeps its position; a first bind reports no version change; an agent
  that declares only `uses` is not an owner; an import without a usable log keeps its head as it came and normalises
  it on each use; an engine at S2 MUST write `log`; a message accepted with nothing to record has the empty commit.
  §14 gives every State diagnostic its id, `path` and `data.var`. New and provisional: in a group chat the start
  seeds are every member card's seeds in member order, the first member's seed kept where two cards seed the same
  path (S-Q17 asks for a better rule).
- State 0.1 conformance cases (`tests/state/`, `tests/FORMAT.md`): the `mors.state.case` 0.1 format, one step on one
  chat (documents, the engine's claim, the chat's start and path, and one action: a reply, a send, a greeting, a
  swipe, an edit, a reprocess, a manual commit, a deletion, a fork, a rebuild, a bind, an import, an export or a read),
  with what a runner compares; `tools/validate.py` checks every case against the format and the State schema's
  `$defs`. Fifty-one cases cover conforming and refused writes, the three capture sources and lorebook captures,
  owners and namespaces, the layers of initial values, replay over swipes, continues, edits, rebuilds, forks and
  deletions, locks, the levels with a window, migrations, export and import. Their expectations were derived from the
  State text twice, blind, and adjudicated; five rest on a reading the cases record, for the editors.
- State 0.1, group greetings (`spec/state/0.1/spec.md`, decision 0009): every greeting that opens the chat, one per
  member that greets in a group chat, replays before the start-state manual commits, not only the first message
  (§8.1 step 3, §9.3, §9.5). Deleting greetings that a kept greeting follows folds them before the start's manual
  commits (§10.3). Decided with the MORS Chat 0.1 draft (C-Q1).
- Chat 0.1, second pass (`spec/chat/0.1/spec.md`, decision 0010): the editors' answers to the first draft's
  questions. Every greeting that opens a chat replays before the start-state manual commits (the State 0.1 draft says
  so in its §8.1). A swipe may name its own `speaker`, for a group regenerate that picked another member. An imported
  branch may lack `fork.message` and names its source in `fork.source_name`. A host may leave a message out of the
  prompt of a member it is hidden from, until MORS Agents defines it. Annex A.4: a MORS chat exported to SillyTavern
  carries what SillyTavern has no field for in `mors` members, so it comes back whole. Importers mark imported
  alternatives `origin: "imported"`. SillyTavern's tool replies before 1.20 fold into the reply after them
  (`import.tools_folded`). The working file names stay; several users, an ordered list of parts, edit history, lore
  settings as Lore 0.2 inputs and the trace pool move to "Planned or deferred"; an id for character cards stays open.
  The schema (swipe `speaker`, the import-only fork) and the group example (a swipe that a regenerate gave to another
  member) follow.
- Checker: the SillyTavern chat converter follows the second pass: `mors` records on the way to SillyTavern and back
  (MORS -> SillyTavern -> MORS gives back every example unchanged; SillyTavern -> MORS -> SillyTavern still gives back
  every line), swipe speakers, `fork.source_name`, `origin: "imported"`, and folded tool replies. `mors-check` checks
  swipe speakers and accepts a fork without a fork point.
- Chat 0.1, first draft for review (`spec/chat/0.1/spec.md`, decision 0010): one portable file for a roleplay chat.
  The file is JSON Lines (line 1 the header, then one message per line), with a JSON equivalent for embedding; one
  document holds one path, and a branch is its own document that copies the shared beginning with the same message
  ids and names its fork point by id. Swipes keep everything per swipe (commit, activation history, reasoning, tool
  calls, attachments, generation data); references name the card, personas, the preset and lorebooks by id, version
  or the SHA-256 of their RFC 8785 form; settings use the names of the conformance inputs; the commits sit on the
  swipes and the state head in the header (Preset §9, State 0.1 draft); a redacted chat follows Trace 0.3 §3.7; a
  bundle is a ZIP with the chat, its branches, media and the referenced documents. Annex A maps SillyTavern chat files
  field by field, with an import report. The schema `schemas/chat/0.1/schema.json` (the header line, the message line
  and the JSON equivalent); the examples in `examples/chat/` (a solo chat with the Lantern preset and the Harbor Town
  lorebook, a branch of it, a group chat); `tools/validate.py` checks them line by line, their forks and their
  reference hashes. Nothing in the other modules changes.
- Checker: `mors-check` reads MORS chats (`*.mors.jsonl` and the JSON equivalent) and reports the static checks of
  Chat §16 with their lines; `mors-convert` turns a SillyTavern chat file into a MORS chat and back (`--to
  sillytavern`, `--fork-source` for a branch), losslessly for SillyTavern. On the website, Chat 0.1 is in the
  sidebar with a draft badge, and the checker page converts chats in both directions.
- Converter and creator tools, from an agent following the creator skill on a public CC0 preset with the published
  tools. Its twelve findings were reproduced and traced to the code:
  - SillyTavern's `{{charPrompt}}` and `{{charInstruction}}` (old name `{{charJailbreak}}`) become
    `{{ card.system_prompt }}` and `{{ card.post_history }}` (Preset revision 14). They used to stay literal, so the
    model saw the macro in an always-on block.
  - A header's section runs to the next header, as SillyTavern's list shows it; it used to end at the next
    placeholder, so a last section such as "DON'T TOUCH ANYTHING BELOW" held one prompt of twelve.
  - Placeholders keep their switches when they are on (lore, examples, chat history): readers can turn the chat
    history off again. The lore around the examples and the new-chat prompt follow their placeholder's switch
    (`when: opt.<id>`) instead of taking switches of their own, and the new-chat prompt still comes back to
    SillyTavern's field on export.
  - Notes: a macro left literal is listed with each block it sits in and whether that block runs by default; names
    in the prompt list without a prompt are `lost` only when switched on (an `info` note lists the ones switched
    off); the note on several prompt lists names the converted list and the kept ones with their sizes (100000 is
    SillyTavern's stock list, not a character's), and the other lists are kept in `native` and come back on export.
  - `mors-choices`: no placeholder or empty slot is an answer, and a section's choice ends at the first placeholder
    after its answers; headers that ask to keep their switches ("ALWAYS ENABLE", "DON'T TOUCH") get no suggestion; a
    header that only says how many to pick ("[🔊 = Pick One Max]") keeps its full text as the label, with evidence
    asking for a better one, instead of "[🔊 = Max]".
  - `mors-check --against` no longer says "Nothing the model sees has changed": it says no block changed compared
    with a fresh conversion, repeats what the conversion could not carry over (`lost` in `--json`), and reminds that
    only the two apps' prompt previews show the same prompt. Its usage shows `[--regex PACK.json]...`.
  - `mors-check --runs` gives its denominators: list entries not compared (headers, empty slots, names without a
    prompt) and blocks the conversion added, with how many of them run.
  - Creator skill: macros are compared one by one (a literal macro is asked about, never guessed), `{{getvar}}`
    becomes `chat.*` or `turn.*` by the converter's rule (the guide's table says the same), several prompt lists,
    `info` notes about the app's settings in the report, sections to the next header, "keep" headers, labels that
    name no topic, and what `--against` does and does not prove; the report names the tools version.
  - `@mors-rp/tools` and `@mors-rp/schemas` 0.2.0 (the schemas are unchanged; the two packages share a version).
- Trace viewer: book settings outside Lore's ScanSettings (such as `rank`) are no longer compared, and settings that
  hold none count as absent (Trace 0.3 §6.4). Found by comparing two independent engines' traces of one run.
- State 0.1, per-capture records (`spec/state/0.1/spec.md`, decision 0009): a commit's capture part is a list of
  capture records `{capture, binding?, ops}`, one per capture that applied, in capture order, with a lorebook's
  capture carrying its `binding` (the separate `lore_captures` part is gone), and the failed captures in
  `capture_errors`. On replay each record applies all or nothing, and an operation that fails skips its record
  (`state.replay` at `…/captures/<i>/ops/<j>`); reprocess and rebuild replace both lists whole. Locks name whole
  variables only. Open questions S-Q14 and S-Q15 are closed. The schema and the Ferry Ledger example follow (same
  operations, grouped by capture). MORS Preset 0.1 revision 15 adopts the same shape.
- State 0.1, second pass (`spec/state/0.1/spec.md`, decision 0009): the editors' answers to the first draft's
  questions. Each capture is all or nothing on its own (a failed capture keeps its tags and is listed in
  `capture_errors`; the others apply); deleting a message that is not the last folds its commit into the message
  before; locks, as `lock` and `unlock` manual operations; the level "S2 within window N"; captures in lorebooks; a
  continue runs agents again; a verdict's fallback is recorded in the commit; size limits are the host's; variables
  may carry `instructions` and `examples`, read with `state_instructions`. The schema and the Ferry Ledger example
  follow. Preset, Lore and Trace are still unchanged: section 17 lists what they need, Preset's per-capture rule
  among them.
- State 0.1, first draft for review (`spec/state/0.1/spec.md`, decision 0009): story state as a module of its own,
  with MORS Preset 0.1 as the reference host and Lore 0.2 to follow; the schema `schemas/state/0.1/schema.json`
  (declarations as reusable `$defs`, and the `mors.state` snapshot document); the Ferry Ledger example in
  `examples/state/`; `tools/validate.py` checks the new schema and examples. Nothing in Preset, Lore or Trace changes
  yet: the spec's section 17 lists what they would need. On the website, State 0.1 is in the sidebar with a draft badge.
- Converter, SillyTavern -> MORS: Character Card V3 decorators (leading `@@` lines) are read as SillyTavern 1.20.1
  reads them: the lines are taken out of the entry's text (they used to reach the model), `@@activate` makes the entry
  always active and `@@dont_activate` writes it disabled (it wins over constant, as in SillyTavern); every decorator
  line is kept in the entry's `extensions["x-ccv3"].decorators` and comes back on export to SillyTavern or to a card
  lorebook. Entries whose decorators would limit activation in Card V3 apps are listed, since SillyTavern ignores
  those. A World Info file that names its own scan depth, recursion, case, whole-word or budget settings gets a note
  with the flags that follow them; as in SillyTavern, the conversion uses the SillyTavern settings.
- Guides: "Conditions and values: MORS Logic in brief" (`docs/guides/logic.md`): what the template language can do,
  what it deliberately can't (it always finishes, reaches nothing outside the preset, runs no foreign code), why the
  same seed gives the same prompt, how mistakes are handled, four rules that surprise people, and a table from
  SillyTavern macros. Linked from the sidebar, "What is MORS", the glossary and the Logic specification page.
- Checker, round 5: a regex trigger whose flags fail the schema is still checked for its pattern (no repeat check,
  no `empty_match`); a lorebook that is not bound gets one book-level `reserved_name` and no entry findings, not even
  the entries' schema items; a preset or lorebook of another version is still checked for reserved names; the trace
  viewer has a test for two hidden texts with the same key and different fingerprints ("differ").
- Website: the trace viewer (`/trace/`, "View a trace") opens a Trace 0.2 or 0.3 file in the browser and explains
  it turn by turn (Prompt, Not in the prompt, State, Reply, Lore, Raw JSON), shows redacted texts as "hidden (N
  characters)" and narrator content only on request, and compares two traces by Trace 0.3 §6 (inputs first, then the
  first divergence). The logic is in `tools/checker/src/trace/`; the checker now reads Trace 0.3 as well as 0.2 and
  offers "Open in the trace viewer" for a trace.
- Guides: the [MORS Playground](https://huggingface.co/spaces/lazyweasel/mors-playground) (a small MORS engine with a trace panel, on Hugging Face) is linked from
  "What is MORS" and "Why did that happen?".
- FORMAT: a `null` in an expected item means "absent" only for a field that is never `null`; where the specification
  defines `null` as the field's value (`lore.unbound_anchor`'s `data.fallback`, an operation's `value`, a block's
  `reason`), it is that value. Seven merged cases are read this way; their bytes do not change.
- Guides: "Why did that happen? Traces in brief" (`docs/guides/traces.md`): what a trace shows, the three usual causes
  of "the model ignored my lore", rebuilding a trace from a saved chat, and why the same reply rarely comes back.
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
- Checker, for the round-3 revisions: `group_select` once per entry, however many of its groups it differs from; a
  group with no member valid apart from `zero_weights` gives no `group_select` and no `zero_weights`, and an entry in
  two zero-weight groups gets one `zero_weights`; `empty_match` is tested on every trigger whose own pattern and flags
  are allowed, whatever the entry's other triggers fail; `placement_switch` once for the `by` and once per case key
  that is not a value, at the paths Preset §14 gives; a variable `default` of the wrong type is a `logic.type`
  warning at `/variables/<i>/default`; duplicate ids, groups, variables and choice values carry the path of the later
  item.
- Checker: a bad `extensions` key is one `schema` finding that names the key (was two, one printing
  `[object Object]`).
- Checker, for the round-4 revisions:
  - lorebooks: findings are keyed by an entry's position, so entries with equal titles no longer share findings (a
    group's `select`, lints, `zero_weights`); each entry finding carries the entry's `id`. Group names compare after
    NFC; ids sort by code point; reserved names inside `book.state` and `activation.when` are exempt (also in
    `tools/validate.py`). A reserved name outside the entries makes the whole book invalid and its entries are not
    checked. A book the schema refuses still gets `reserved_name`. Flags outside `imsu` are a schema finding only.
    `index` appears only on findings about an entry without a usable id;
  - presets: each source is placed by one block (`duplicate_source`, at the later block's `source`); a preset the
    schema refuses gets `reserved_name` and no other static check; the later declaration of a variable is not linted
    further; `path` on `logic.parse`, `unknown_group`, `regex_pattern`, `capture_not_portable`,
    `transform.not_portable`, `capture_var`, `history_blocks` and `preset.profiles`, as Preset §14 gives them.
- FORMAT: the history messages a budget removes, always the oldest, are one `removed` item `{kind: "history", from, to,
  count}` instead of one item each, so a trace of a long chat stops growing with every turn (decided with the Trace
  0.3 review). Preset §8.3 says the same. The seven budget cases that remove history list it that way; their outcomes
  are the same.

## Preset 0.1 revision 16 — 2026-12-26 (the host revision that adopts State 0.1)
- §9 is MORS State 0.1 with MORS Preset as its reference host (State §15.1): each subsection keeps its number,
  points to the sections of State that hold the rules and gives only what the preset adds. A preset's variables,
  captures, `uses`, `migrations` and `state_version` are State's (§3, §9.2, §9.4); the `state` root reads and writes
  other owners' namespaces where the preset's `uses` and their `writers` allow (§7.1, §7.3, §9.3); the host functions
  `state_label`, `state_rank` and `state_instructions` (§7.5) read declarations, at every level.
- Behaviour change (K2, decided 2026-12-25): a write whose value does not fit the declared type is refused. A
  template write is skipped with `logic.type` at its target, is not staged and is not recorded; a capture operation
  fails its capture. Conforming normalises (a numeric string into a `number` gives its number), and captures without
  `as` resolve by type, so `"$1"` into a number keeps working and a non-numeric text fails `not_numeric` (§9.2,
  §9.4). A template write is recorded as the value the block computed.
- Captures of the sources `reply`, `user` and `greeting`, `matches`, bracket targets, structured values and the
  operations `replace`, `upsert` and `delete` (§9.4); commits for greeting swipes (seeds, captures, fallbacks) and
  user messages, and on replies the lore part, recorded fallbacks and agent parts; an absent part is an empty part
  (§9.5). The state for a history is State §8.1: start seeds, the opening greetings' commits, the start-state manual
  commits, then each message's commit and manual commits, with owners, writers, migrations and locks (§9.6).
- `requires.state` takes `"S0"`, `"S1"`, `"S2"` or `{ "level": "S2", "window": N }`, and an engine may claim "S2
  within window N" (§9.6, §13). Lore 0.2 conditions read the snapshot; the lore part is staged after activation and
  read by block content, never by block `when` (§8.1 step 3, §9.3). A continue replaces its lore part and the agent
  parts of the agents that run again (§9.4). Reprocess runs on user messages and greetings too; deleting a message
  that is not the last folds its commit into the message before, with its picks (§9.7).
- §13: State covers `chat` variables, reads and writes of `chat` or `state`, captures, `uses`, `migrations`, `pick`
  and `requires.state` above S0 (the object form always counts); `state_version` alone and calls of the three State
  functions do not. §14: State's codes and checks, with their ids and paths; a template write's `state.denied` carries
  its block's id. `state` is now a root, so it can no longer name a loop. Open questions Q12 and Q13.
- Schema: `variables`, `captures`, `uses` and `migrations` reuse the State schema's `$defs` across files (so the
  capture target pattern is State's), `state_version`, and `requires.state` as a level or the window object
  (`$defs/StateRequirement`). `tools/validate.py` resolves the cross-file references locally.
- Tests: `tests/FORMAT.md` (`mors.preset.case`) gains `start`, `books` and `engine.state_window`, states with
  `namespaces` and `locked`, history commits with every State part (greetings and user messages included), stage
  capture records with `binding`, commit parts compared with an absent part equal to an empty one, and `writes` of
  `state`. Seven cases gain their `state.lint` `unbounded` warnings (`beacon-bool-01`, `-fail-01`, `-fail-02`,
  `kettle-null-ops-01`, `lantern-normal-01`, `lock-capture-fail-01`, `lock-stopped-01`); every case K2 or typed
  resolution could touch was derived again, twice and blind, and nothing else changes. Twelve new cases
  (`mooring-sources-01`, `mooring-start-01`, `mooring-typed-01`, `mooring-state-root-01`, `mooring-window-01` to
  `-03`, `mooring-instructions-01`, `mooring-fold-01`, `tide-profiles-10` to `-12`) and the shared preset
  `mooring.json`: 135 preset cases. `tests/README.md` updates the count and the pins.
- Checker: the State schema is registered, so the Preset schema's cross-file references resolve; State's static
  checks and lints on a preset's State members (`scope`, `constraint_type`, `constraint_range`, `fallback`, `writer`,
  `uses`, `migration`, the widened `capture_var`, `bracket_target`; `default`, `unbounded`, `enum_alias`,
  `migration_value`); the `state` root, its reads and `#set` targets; the three State functions; a loop named after a
  root; profiles and the summary with "S2 within window N". The SillyTavern converter already declares its variables
  `any`, so K2 changes nothing it emits; a test asserts it. Sixteen new tests.
- Trace 0.3 (draft), changed in place for the Preset host (State §17.3, all but item 6, which MORS Lore 0.2 owns):
  states gain `namespaces` and `locked`; `Commit` gains `seeds`, `lore`, `fallbacks` and `agents`, capture records
  and errors `binding`, a fold's manual commit `picks`, and `Op` the operations `replace`, `upsert`, `delete`, `lock`
  and `unlock`, `with`, and `state.` paths with bracket segments; an absent part equals an empty one, and the commit
  stage still writes `template`, `picks` and `captures`. The `send` event gains the user message's captures and
  commit; new events `greeting`, `rebuild` and `import`, and `delete` records its folds and the messages rolled back;
  `reprocess` covers user messages and greetings; `manual` keys `before` and `after` by path (a key without a dot is a
  `chat` variable). `run.start_state` is the state before the first message, start-state manual commits are `manual`
  events with `message_id: null`, and the S2 check of §3.6 follows State §8.1, the window level included.
  `run.owners`, `implements.state` and `settings.agents_enabled`; State's bind diagnostics in `run.diagnostics`;
  reads and writes of the `state` root; §7's checks and Annexes A and B follow, and a new check `owners`. Every change
  is additive. The Lantern trace examples gain the `state.lint` (`unbounded`) load diagnostic in `run.diagnostics`.

## Preset 0.1 revision 15 — 2026-12-25 (each capture on its own, per-capture records)
- Each capture is all or nothing on its own (§9.4, an editors' decision of 2026-12-25): a capture whose operation
  fails, or whose matching runs over its time budget or cannot run, applies none of its operations and keeps its
  matched text, so its tags stay visible. The reply's other captures still apply, in document order, each starting
  from the working copy that the captures before it left, and strip their text; a range of an applied capture that
  overlaps a failed capture's match is not stripped. Every `when` is read before any capture applies. One
  `capture.error` per failed capture (§14). Values that must change together belong in one capture.
- The commit records its capture part per capture (§9.5): `captures` is a list of capture records `{capture, ops}`,
  one per capture that applied with operations, in document order (`[]` when none), and `capture_errors` lists the
  failed captures with `capture`, `match`, `op` and `reason` (absent when none). `captures: null` and the single
  `capture_error` with its prose `message` are gone.
- Replay (§9.6): template operations are skipped one by one; a capture record that no longer applies is skipped
  whole, reported once with `state.replay` at `…/captures/<i>/ops/<j>`, and the other records still apply. At S0 a
  capture whose matching fails strips nothing and is listed in `capture_errors`, while the others still strip.
- Reprocess (§9.7) recomputes every capture and replaces `captures` and `capture_errors` whole; the old commit no
  longer stays when a capture fails, and the failed capture's tags stay in the text to fix and reprocess again.
- Trace 0.3 (draft), changed in place: `Commit` holds `captures: CommitCapture[]` (Preset's capture records) and
  `capture_errors`, with schema types `CommitCapture` and `CaptureError`; §2.6 (a failed capture's `ops` is `[]`, the
  others keep theirs; `stripped` leaves out failed captures and ranges that overlap them), §2.7 (a reprocess always
  replaces the capture part), §3.7 and §6 (no `capture_error.message`; recorded timeouts come from
  `capture_errors`; the commit compares as a whole), §7 (`commit_mismatch` and `stripped_mismatch` for records). The
  Lantern trace examples are reshaped, with the same operations.
- Tests: `tests/FORMAT.md` gives the commit shape, compares `capture_errors` item by item on the listed members, and
  writes the `state.replay` path as `/history/3/commit/captures/1/ops/0`. Every commit in the cases is reshaped into
  records with the same operations, grouped by the capture that made them: the expected commits of eighteen cases and
  the history commits of thirteen (`ledger-resume-01`'s history commit is put in document order, which changes no
  state). The eight cases with `capture.error` were derived again by hand from the revision 15 text and quote it:
  `beacon-bool-fail-01` and `-02`, `ledger-state-01` and `lock-capture-fail-01` now apply and strip the reply's other
  captures (`ledger-state-01` keeps `[COINS -3]`, whose range overlaps the failed `trade` match), and
  `pier-capture-reasons-01` to `-04` list their one failed capture in `capture_errors` beside `captures: []`. New:
  `pier-capture-split-01` (two independent captures, the second fails, the first applies and strips) and
  `pier-capture-split-02` (an applied capture's tag that overlaps a failed capture's match stays; its other tag is
  stripped), 123 preset cases. `tests/README.md` updates the count and the pins.
- Checker: the trace viewer names each committed operation by its capture and gives one sentence per failed capture;
  the comparison takes recorded timeouts from `capture_errors`; the website's trace page follows. A test covers the
  new shape, the shapes it replaces, and a reprocess that lists a failed capture.

## Preset 0.1 revision 14 — 2026-12-25 (the card's own prompts in templates)
- The `card` root gains `system_prompt` and `post_history`: the card's `system_prompt` and
  `post_history_instructions`, name-substituted, `""` when the card has none (§7.3). They are the fields an override
  puts in place of a block (§5.3); read in a template, an `{{original}}` in them stays literal (§6.4). When the host
  has turned overrides off, both read `""`, so turning card prompts off removes them from templates too. This is
  what SillyTavern's `{{charPrompt}}` and `{{charInstruction}}` give (they are empty when its "prefer character
  prompt / instructions" settings are off); §16 adds the row.
- Tests: `pulley-card-fields-01` and `-02` (107 preset cases), derived by hand from the text: both fields read
  with overrides allowed, beside a block the post-history instructions override, and with overrides turned off. No
  expectation changes; `tests/README.md` updates the pins.

## Logic 0.1 revision 2, Preset 0.1 revision 13 — 2026-12-25 (a second round of notes)
- MORS Logic revision 2 answers a second round of notes from two independent implementations written from the text,
  MORS Preset §7 and the table alone; both passed every row and reported where they still differed. Where the text was
  silent and their reading sound, it now states it: a value once made does not change, so a read taken earlier keeps
  what it held (§2); only arithmetic and parentheses carry the `null` of a warning (§5); a `round` beyond the largest
  double is `null` with `logic.type` (§6); a complement set is broad only with the same spelling in both escapes
  (§7); the first word of a malformed `#each` header (§10); every `~` charged with the length of the string it builds
  in UTF-16 code units, and `depth` before `size` (§10).
- Logic, reads: §4 defines the read records itself: the access chain, `path` with computed keys in RFC 8785 form,
  `value`, `pos`, a held pick, the order they complete in, and `count` for identical reads (the same `path` or
  `pick`, `pos` and value, by JSON equality). A parenthesised chain ends at its `)`, so `(global.m).k` reads
  `global.m`. FORMAT and MORS Trace 0.3 §2.5 point here; §12 names no document but FORMAT and this text.
- Logic, decided: a `#set` target runs to the first whitespace or `=` and an invalid target is one error at its first
  character (§2); an item with load errors still reports the load-time lints of its tags (§10); `depth` and `size`
  bound the same values: list literals, `~`, function results, block `#set` text, and a variable after each write
  (§10); property names are those of the current ECMAScript edition for the `u` flag (`Extended_Pictographic`
  included), and ES2018 bounds syntax only; properties of strings need the `v` flag (§7).
- Logic, text fixes: the property-escape example, now `\p{Script=Greek}` and `\p{sc=Grek}` are valid while
  `\p{Greek}`, `\p{Script=greek}` and `\p{letter}` are not (§7); a `.` directly after a number literal is an
  error there, and `{{ 1 . }}` points at the `.` (§3); each violation in one expression is an error of its own, and a
  call's arity is checked at its closing `)` (§10); the first word of a malformed `#each` header is the longest run of
  letters, digits and `_` at its start (§10). L-Q1 no longer asks about property names added after ES2018.
- Preset revision 13, host sentences for Logic revision 2: the key-segment lint is also given in an item that has
  load errors (§7.1); `choice_label` gives the label of the first choice in declaration order whose value equals,
  and `choice_text` joins each selected choice once (§7.5); a declared-type warning is for a write of the whole
  variable, while a key-path write gets the load lint and then follows MORS Logic §2 (§9.2); in a transform
  `replace` the standalone-line rule of MORS Logic §2 does not apply (§10.3).
- Tests: `tests/FORMAT.md` follows: read records are those of MORS Logic §4; the declarations bullet adds the lint in
  an invalid item and the run-time rule of a key-path write; choices equal in value take the first in declaration
  order and join each selected choice once; the `transform` kind keeps its line breaks, and a tag's text is bounded
  by `size` (Preset §7.8); `reads` compares on the listed fields, a record without `count` has count 1, and no
  `option_when` row lists reads; rows, `inputs`, `check` and `expect` are closed member lists, and a row that
  shares its id or an input number beyond the double range is a case error. The Logic table appends 54 rows (775 in
  all): 33 for readings the engines agree on, 13 for text an engine does not follow yet, 8 for the decisions above.
  No existing row changes; the notes of the new rows name their documents. `tests/README.md` updates the count and
  the pins.

## Logic 0.1 revision 1, Preset 0.1 revision 12 — 2026-12-25 (an independent implementation's notes)
- MORS Logic revision 1 answers the notes of an independent implementation written from MORS Logic, Preset §7 and
  the Logic table alone. It passed all 646 rows and listed the choices the text had left open; the editors probed
  each one on more than one engine. Where the implementation's reading was sound and the text silent, the text now
  states it: standalone lines, blank lines and the last line, and `~` stopping at a removed tag (§2); a nested loop
  reusing an outer name (§2); targets without whitespace and with reserved words (§2); whitespace between tokens and
  where names, directives and `in` end (§3); `x not in y` as `not (x in y)` (§5); argument types, the candidates and
  result of `min` / `max`, the edges of `split` / `join`, `remove`, `slice` and an evaluated `get` default (§6);
  left-to-right evaluation order and held picks compared by §5 equality, `null` included (§9); recovery after
  misplaced or malformed tags, errors collected up to the first syntax error, a warning per evaluation, and where
  access, `#each` and write diagnostics point (§10); depth counted during evaluation, a block `#set` bounded before
  trimming, the first limit reached, and work units for scalars and unevaluated arguments (§10); empty groups and
  literal patterns (§7).
- Logic, text fixes: `{{#raw}}` ends at a closing `/raw` tag in any tag form, and nothing inside is a string literal
  (§2); `random()` is a degenerate call, not an arity error, and `random` with one argument draws from that
  argument unless it is a list (§6, §9); an invalid escape is reported at its backslash (§10); `trim` uses the
  whitespace of §2, `lower` / `upper` are the full Unicode default case conversions of ECMAScript (§6), and map
  output escapes strings as `JSON.stringify` does (§8).
- Logic, decided: a target `<name>` has at most 64 characters, and an invalid target is one error at its first
  character (§2); a `.` after a number literal is an error at the `.`, and only a final `1.` uses the end-of-input
  rule (§3); a malformed `#each` header is one error just after `#each`, its block is kept and its first word bound
  (§10); one cause gives one warning: the `null` of a construct that has just warned passes through arithmetic
  silently, also through parentheses and prefix `-`, but not into calls or comparisons (§5); an integer is a number
  or numeric string with an integer value wherever one is taken, so `'1.0'` indexes a list (§4, §6); a `weighted`
  total or `randint` width that is not finite is a degenerate call (§9); a built list or map nested more than 64
  levels exceeds `depth`, and a variable is bounded by `size` after each write (§10); property escapes use the
  engine's Unicode data, conformance tests use only data stable since ES2018, and an engine MUST NOT refuse an
  allowed `matches()` pattern because of its own matcher's resource limits (§7).
- Logic, standing alone: §7 states the `matches()` time budget itself (at least 50 ms SHOULD, not needed for a
  linear-time matcher) instead of pointing to Preset §10.4; §12 says the table runs against the fixture that
  `tests/FORMAT.md` describes, with no other part of MORS Preset needed.
- Preset revision 12, host sentences for Logic revision 1: the key-segment lint of §7.1 is given at load, also for a
  `#set` that does not run; `choice_label` finds the choice whose value equals `value` by MORS Logic §5 equality and
  gives `null` with `logic.type` for a value no choice has, and `choice_text` follows the option's declaration order
  (§7.5); an option `when` is `opt` followed by `.` and a member name, whitespace allowed, with members and indexes
  after it (§7.8). §10.3 is unchanged: `~` in a transform `replace` is accepted and trims nothing.
- Tests: `tests/FORMAT.md` gives `mors.logic.cases` its own section: the rows, the reference-host fixture (scope and
  item, roots, unsupplied roots as empty maps and `source` as `null`, declarations, choice options, the pick store,
  what a limit undoes, an `expr` row over a limit valued `false`, and the six kinds with the roots, tags and random
  functions each allows, the `transform` kind following the `replace` rules of Preset §10.3 without a match), and
  its own comparison rules: a row without `diagnostics` expects none, `output_length` counts UTF-8 bytes, and every
  `expect` member is defined (`draws`, `run_draws`, `writes`, `picks`, `reads`, `x`, `u`, …). The unused
  `check.part` is gone, and `inputs.picks` is listed. The Logic table appends 75 rows (721 in all): 52 for readings
  the engines probed agree on, 6 for text an engine does not follow yet, 17 for the decisions above. No existing row
  changes; only the table's `description` is updated. `tests/README.md` updates the count and the pins.

## Lore 0.1 revision 9, Preset 0.1 revision 11 — 2026-12-25 (mappings checked against code)
- The informative mappings of other engines were checked against their code and official documentation (SillyTavern
  1.20.1, RisuAI 2026.12.242, Marinara Engine 2.5.4, Lumiverse 1.2.5, Agnai `dev`, JanitorAI, Wyvern and Tavo help
  pages) and corrected. No conformance expectation changes.
- Lore §7, decided: a V3 or Risu decorator that restricts when an entry activates and has no Lore field
  (`@@is_user_icon`, `@@activate_only_every`, Risu's `@@exclude_keys_all`) falls under the existing rule for conditions
  a converter can't express: the entry is written disabled, or left out, and reported; the decorator is still kept in
  `extensions["x-ccv3"].decorators`. It used to be listed among the decorators that are only preserved, which would
  have let such an entry activate more often.
- Lore §7: the Risu column now follows its `@@` decorators (`@@probability`, `@@activate_only_after`, `@@is_greeting`,
  the activate-after-match pair, recursion and whole-word decorators); keys always ignore case; Risu has no `enabled`
  and its card import ignores it, so a converter leaves disabled entries out. Agnai matches whole words (ASCII `\b`)
  and joins with `"\n"`. The JanitorAI column describes Lorebook scripts; the Advanced Lorebook script moves to a
  note. The Wyvern column gains `name`, `priority`, `activation_chance`, scan depth, case sensitivity and its regex
  list. SillyTavern's `probability` applies only with `useProbability`; two more scan sources are named.
  Saucepan chapters nest by `level` in a flat list.
- Lore §7.1: Lumiverse's secondary-key codes (0–3 are `and_all`, `not_any`, `and_any`, `not_all`, a primary key is
  always required), its placement order (priority first, then order value), its position codes 7 (At Marker) and 8
  (Outlet Only, named by `outlet_name`; SillyTavern's outlet is 7), its probability roll (after cooldown and delay, as
  in Lore), folders and tags, constants that skip probability and timers, and ASCII-only word boundaries. Marinara
  Engine's group weights, per-entry recursion switch and scan depth, its position codes and its Delay. The table now
  says it follows the code where a guide differs.
- Lore Annex A (SillyTavern): recursion and budget (rolled but unadmitted entries feed the next pass; remaining
  `delayUntilRecursion` levels still run after an overflow), group losers in later passes, and the `\x01` scan-buffer
  marker.
- Lore §9: Saucepan Playbook scripts are Luau.
- Preset Annex A: SillyTavern runs a script in both display and prompt when both flags are set; Tavo's stored stages
  and depth range; Lumiverse's bounded inputs belong to preset activation scripts, and other scripts insert macro values
  into `find` unescaped.

## Logic 0.1 (draft), Preset 0.1 revision 10, Lore 0.1 revision 8 — 2026-12-25
- MORS Logic becomes its own module, [MORS Logic 0.1](spec/logic/0.1/spec.md), extracted from Preset 0.1 revision 9
  §7 without change of meaning ([decision 0008](decisions/0008-logic-module.md)). It takes the language from §7
  (tags, grammar, names, values, functions, output, randomness, errors and limits), the definition of a portable
  pattern and the `matches()` rules (from §10.4 and §7.5), and the `logic.*` codes and positions (from §14), and adds
  §11, the list of what a host module defines. Where Preset named its own roots, blocks or assembly, Logic names
  what the host defines and gives the Preset case in parentheses. Preset open question Q5 is now Logic L-Q1.
- Preset revision 10: §7 keeps its heading and its subsection numbers 7.1–7.8, so references to "Preset §7.x" still
  resolve; each subsection points to MORS Logic and keeps the host part (the `turn` / `chat` targets and the
  key-segment lint, the roots table, `choice_label` and `choice_text`, the seed per generation and the pick map, the
  Preset load errors, the read table, invalid items, what an engine skips, and what a limit undoes). §10.4 keeps the
  transform and capture rules and points to MORS Logic §7 for portability; §13 and the `logic.*` rows of §14 point
  to MORS Logic. No expectation of a merged case or Logic row changes.
- Lore revision 8: regex triggers follow MORS Logic §7 and `mix64` is MORS Logic §9 (references only). Trace 0.3:
  references to output, write targets, call positions, degenerate draws, limit usage and seed forms point to MORS
  Logic.
- Tests: the Logic table moves to `tests/logic/logic-cases.json` as `mors.logic.cases` 0.1 (was
  `tests/preset/logic-cases.json`, `mors.preset.logic-cases`); its description names Preset as the reference host and
  cites MORS Logic; its 646 rows are unchanged byte for byte. `tests/FORMAT.md`, `tests/README.md` (pins, with the
  Logic spec), decision 0007 (amendment), the skills and the guides follow; `tools/validate.py` checks the table's
  place, format and row ids. The site lists Logic 0.1 under Specifications. Checker comments cite MORS Logic.

## Preset 0.1 (draft) — revision 9, 2026-12-25
- Answers the first independent implementation's notes on revisions 7 and 8. No expectation of a merged case or Logic
  row changes.
- New block member `starts_reply` (§5, §9.4). A prefill usually steers the reply and is not part of it; that stays the
  default. A prefill block with `starts_reply: true` writes the first words of the reply instead: when its message
  ends the list and was sent as a prefill, the **reply text** is that message's text followed by `R`. Captures, their
  ranges and the stored message use the reply text; `R` stays the model's output. Only the last message can start the
  reply, and on a continue the flag has no effect. Schema: one optional boolean.
- The prefill on a continue (open question Q11, decided): the trailing assistant messages are the prefill, a prefill
  block's message and, on a continue, the partial text after it (§8.1). `R` is the continuation alone (§9.4). An
  adapter for a model without prefill support reports `assembly.prefill_unsupported`.
- §5: the earliest block with a source owns it, valid or not; a source whose first block is invalid is placed by no
  block. A block skipped for a repeated source keeps its toggle option (§3). Channel names and outlets compare by code
  points as written.
- §8.2: a continue's partial text takes the name prefix of the valid history block's `names` whether or not that block
  runs, else `"group"`; it is emitted even when the prompt transforms empty it; the newest history message also has
  distance 0. Its prompt transforms read the state through the target, its whole commit included (§10.3).
- §8.3: `budget.overflow` once every kind in `trim_order` has no unit left; protected history messages and unlisted
  kinds are not units left.
- §12: a document that is not a MORS preset gets only a `schema` finding; a MORS preset of another version is checked
  for reserved names like any refused file. §14: a finding in no item carries no id.
- Clarified: an empty source contributes no message but its block still runs (§6.1); a message that a prompt
  transform empties is still laid out (§6.2); §8.1 steps 7–8 name the partial; §15 keeps picks whole.

## Tests, 2026-12-25 (round 5, Preset part)
- `tests/FORMAT.md`, Preset case:
  - a **case error** is defined once: a runner reports it and counts it neither as passed nor as failed;
  - `includes_prefill` on a continue is a case error; with a `starts_reply` prefill the text is used as it is;
  - a runner reports `assembly.prefill_unsupported` when the list ends with an assistant message and `model.prefill`
    is false;
  - history is given as stored (a greeting already substituted); `card.examples` as one text is a case error;
  - `removed.count` doesn't count hidden messages; capture ranges count in the text the captures read;
  - `null` as a value covers a write's `value`, a draw's `result` and a pick's `value` too; a member listed flat and
    under `turn` is defined through Trace 0.3 Annex A; on a continue with a target, `reply.id` is absent or the
    target's id.
- `hawser-budget-order-02`, `-03`, `-override-01`: the `reading` is gone now that §8.3 says it; the four overflow
  cases quote the new sentence. `hawser-default-type-01`'s description no longer says §14 gives a variable no id.

## Lore 0.1 (draft) — revision 7, 2026-12-25
- Answers the first independent implementation's notes on revisions 5 and 6. No expectation of a merged case changes.
- Decided: regex flags that hold a letter outside `imsu` fail only the schema, even when they also repeat a letter
  (`iiv`, `gg`). The trigger's pattern is still checked, under `u` alone whatever the flags, so a disallowed pattern
  under such flags is `regex_pattern` and is listed in `regex_errors`.
- Decided: a book that is not bound gets one `reserved_name` if it holds a reserved name anywhere, its entries
  included; its entries get no finding of their own.
- On `exclude_recursion`, Trace `pass` is the first pass that ran in which a key or pattern of the entry matched in
  the lore buffer as §6 step 7 defines it (a match across the join counts).
- `timing.sticky` and `timing.cooldown` default to 0 (schema `default` added).
- Clarified: a group's members are found by name after NFC; an entry that lore cannot trigger is still matched
  against the lore buffer, only to tell whether it stops with `exclude_recursion`; outlet names compare by code
  points as written, without NFC, as in Preset §5.

## Trace 0.2 (draft) — revision 6, 2026-12-25
- On `exclude_recursion`, `pass` is the first pass that ran in which a key or pattern of the entry matched in the
  lore buffer (MORS Lore §6 step 7).
- `group.name` is the name after NFC, and its scope follows binding or namespace, only under the `portable` policy;
  under a native policy it is the group as the engine names it.

## Trace 0.3 (draft), 2026-12-25
- The two Trace 0.2 revision 6 sentences, plus: `roll` is only the entry's probability roll (a group's weighted
  choice is not recorded on decisions); a decision that did not reach admission has no `cost`; under `portable`,
  `sticky_left` and `cooldown_left` are the generations left after this one.
- §6.3: two redaction objects with the same length, digests and the same key are equal if the digests are equal and
  differ if not; any other pair is not comparable. A summarised non-string and a string equal to its RFC 8785 text
  cannot be told apart.
- An id-less entry's diagnostics go to `run.diagnostics`. Annex A maps the lore case's `no_decision`.
- Preset part: the trailing assistant messages of the list are the prefill, the last of them the partial text on a
  continue (§2.5 `messages`); capture ranges count in the reply text, which starts with a `starts_reply` prefill, and
  `capture_mismatch` allows ranges in that prefill (§2.6, §7); a pick that the pick map answers is a read, summarised
  like any read, while pick values stay whole (§3.6); `removed` names the one valid examples block, and `count`
  counts laid-out messages only (§2.5).

## Tests, 2026-12-25 (Lore)
- `tests/FORMAT.md`, Lore cases: refs name entries everywhere in a case, `expect` included; `woken_by` compares as a
  set; new `expect.no_decision` (entries that must have no decision); the null rule names Trace 0.2 §2 for lore
  decisions; one `schema` item per entry or book.
- `lore-static-reserved-02` and `-03` list the unbound book's entries in `no_decision`; `lore-recursion-exclude-03`
  drops its reading, now text. No expectation changes.

## Lore 0.1 (draft) — revision 6, 2026-12-24
- §6.9: a placed entry whose text a preset's name substitution and prompt transforms make empty is `fired_empty`
  (Preset §6.3, MORS Trace 0.3 §2.4). No conformance format observes this yet. Merged with MORS Trace 0.3 (PR #10).
- §6.2, §6.8: `lore.regex_timeout` names the timed-out trigger in `data.trigger` (its 0-based index in the entry) and
  carries the entry's `ref`, so that a trace can record the timeout as an input (MORS Trace 0.3 §6.1). No case relies
  on a timeout.
- The header names the MORS Trace 0.3 draft among the companion documents.

## Trace 0.3 (draft), 2026-12-24
- First draft. A strict extension of Trace 0.2 in its schema: a 0.2 trace is a schema-valid 0.3 trace once `version`
  changes (`tools/validate.py` checks the 0.2 examples that way), unless it writes a zero-padded seed, an empty
  `message_id`, or a named `run.settings` member with another type. The lore part keeps its comparison rule (§6.4);
  its diagnostics of MORS Lore codes are now compared, and this spec's own codes are informative; `fired_empty` also
  covers an entry that a preset's prompt transforms empty, which a 0.2 trace could only report as `dropped`.
- New turn parts: `assembly` (Preset §15: options, the snapshot used, every block with its reason, phase, placement
  and messages, every prompt message with its origin, reads of every root with positions, writes, draws, staged picks,
  staged state, budget removals, prompt transforms), `commit` (status or discard reason, `R`, the reasoning part,
  captures, stripped ranges, the commit, state after, stored and display text, transforms) and `prompt` (the message
  list and origins of an engine that does not run a MORS preset); document-level `events` (reprocess, manual commits,
  edits, sent user messages, and the optional swipe choices, hiding, deletions and forks); `agents` reserved for MORS
  Agents.
- Record shapes are the `tests/FORMAT.md` case shapes verbatim, so a Preset case's `expect` is a part of a trace turn
  (Annex A maps each member).
- One generation per turn; continue, swipe, regenerate, impersonate and quiet are turns of their own, with `target`
  and `reply`. Whatever the engine cannot decide deterministically (the model's reply, recorded timeouts, the clock,
  user actions) is an input.
- Comparison (§6): inputs, decisions, measured values and informative values (`info`), with list rules that FORMAT
  cites. Validation (§7): `trace.invalid` with a named check.
- Privacy (§3.7): `includes_text` covers every text; redacted text keeps its length and an optional HMAC digest under
  a key the user keeps; narrator content is marked or omitted; a replayable trace is private.
- Worked examples: `examples/trace/lantern-turn.json` (the `lantern` Preset case as a full turn) and
  `lantern-turn.redacted.json` (the same turn as a shareable report, digests under a published test key).
- Answers to the first independent implementation's round-4 notes on FORMAT members: every chat message a
  trace names has an id, which a host without ids must give (a position is not an id); `info` on removals, captures,
  draws, writes, picks and reads, so an engine's extra members have a place; `ops: []` on a capture with no match;
  snapshots by reference noted under the text-pool open question. A repeated source (Preset rev 7) is listed in
  `blocks` like any invalid block. The lore part mirrors Trace 0.2 revision 5.
- Revised after the first independent implementation's review of the draft, which ran the Lantern case through its own
  engine (every decision agreed with the example) and recomputed every digest of the redacted example:
  - Checks that failed correct traces are fixed. `ref_unresolved` applies only to traces that claim `lore` and skips
    refs that `run.filter` leaves out; `commit_mismatch` and `capture_mismatch` allow for a continue's target;
    `staged_mismatch` folds over `snapshot.chat`; `continue_mismatch` and `commit_status` cover continues without a
    target and discarded continues; `redaction` exempts the model outputs of a replayable trace; `lore_origin` compares
    sets and no longer needs `Delivery.message`. New check `turn_inputs`; `seq` also checks the order of turns.
  - Size: the history messages a budget removes are one `removed` item `{kind: "history", from, to, count}`, as in
    FORMAT; transform records, their reads and `when_false` targets are written only for the messages that stay in the
    prompt; a bug report summarises large state values (`summarise_above`). With a context limit, a turn's size then
    stops growing once the chat outgrows the limit, as long as growing state is kept in variables and summarised. A
    text pool, snapshots by reference and a JSON Lines transport are deferred to 0.4.
  - Inputs: recorded timeouts are inputs; `run.settings` is read by name (with an assembly, `state_level`,
    `allow_overrides` and `context_limit`, `null` without a limit; `transform_timeout_ms` is informative);
    `message_count` is informative; `target` is a decision, and the host's request is the new input
    `requested_target`; `author_note`, `memory`, `channels` and `group` are fingerprinted in `run.inputs`; a case
    runner names the new reply by the case's `reply.id`, else `"reply"` (on a continue with a target, the target's
    id). Comparison gains steering members, a "not
    comparable" outcome, coverage for members only one trace records, and a leaf-by-leaf rule for states.
  - Commit and events: an explicit mapping from the reply status to the commit status; `commit.reasoning` for the
    reply's reasoning part; the S0 commit; the other captures' matches after a failed match; `state_after` of a
    discarded swipe; every edit is an event; new `send` and `hide` events; a `reprocess` of a message without a commit;
    `manual` values keyed by variable name.
  - Transforms and reads: an `unmatched` item is `{transform, effect}` and names a rule that ran and never matched,
    also when its `when` was false on other targets; outlets are ordered at `named`'s place, and a continue's partial
    text is a target; which reads merge with `count`, the order of reads within one unit, and string keys as JSON
    strings.
  - Privacy: the redaction construction is fixed (the key is bytes; `digest` is `hmac-sha256:` and 64 hex digits;
    lone surrogates become U+FFFD; no normalisation; the structural maps are named). Choice values stay by member, and
    reads of `gen.type`, `gen.group`, `model.*` and `time.*` stay plain like the turn inputs they repeat. Computed
    string keys in read paths are `[?]` with a `keys` list. A new flag `includes_keys` (default `true`, as in 0.2)
    redacts matched keys, failing patterns, group names and book names. Key strength, fresh keys and the test key;
    narrator content defined; diagnostics quote no text; more items under "What still leaks".
  - A new record kind `prompt` for engines that do not run MORS presets: only the messages and their origins, so the
    question "did fact X reach the model" works for them too.
  - Smaller: `policy` is required only with `lore`; `turn.preset` for a session that changed presets; a refused preset;
    seeds in decimal without leading zeros; `info` on decisions, deliveries, commits and every event but the reserved
    `agent_run`; the place of each of this spec's diagnostics; entries of only whitespace; which entries a `{block}`
    origin lists; block `units`; `run.start_state` is required with an assembly; a check that meets a value it cannot
    compute reports it as skipped.
  - The Lantern examples follow: `context_limit: null`, four more input digests, `requested_target: null`,
    `reasoning: null` and no `policy`; the redacted one sets `includes_keys: false` and writes the `gen.type` read
    plain (67 redaction objects).
- Re-checked by the first independent implementation: the Lantern turn agreed in every input and decision, and the 89
  Preset cases gave no §7 finding and convert from trace to case and back. This revision:
  - a `null` in a case's expected item is a value where the member may be `null` (§6.5, as FORMAT now says); Annex A
    maps a continue's target and leaves this spec's own codes out of a case's diagnostics;
  - with `summarise_above`, a producer MUST summarise every value of the listed kinds above it, measured on the full
    value, and no other; a summarised string is its own text's redaction object, so two producers give one shareable
    trace (§3.6);
  - comparison: the same `requested_target` with different `target`s is a disagreement on `target`, not "inputs
    differ" (§6.2); an event's differing input spreads to the later turns of its path; codes that no MORS module
    defines, `Book.name` and turn `status` are not compared; book settings compare by MORS Lore's `ScanSettings` names;
  - records: a timeout skip is recorded on a removed message too, and `lore.regex_timeout` is an input; `commit` needs
    `assembly`; a session that switches between a MORS preset and an engine's own preset is two documents, split at
    the switch (§2.1); a turn with an assembly never writes `generation: "preview"`; a lore replay names `window`,
    `budget` and the other lore settings; a replay may end with a quiet or impersonate turn, as a case does;
  - checks for what was unchecked: `prompt` origins, a record's effect and input, captures that did not run or did not
    match, inverted ranges, `key_id` with HMAC digests, `keys` per `[?]`, the requested target; the test key is the
    `test_key` warning; the schema compiles under ajv's `strict: true` with `strictRequired: false`;
  - privacy: ids stay plain in informative `data`, a bare `gen` read is redacted whole, more items under "What still
    leaks"; size (§8): the bound holds with a context limit below the chat's length, growing state in variables and
    `summarise_above`; new open questions: a host-independent chat digest, per-turn settings, native prompts;
  - the redacted Lantern example sets `summarise_above: 256`, which summarises no value, and names the test key by
    reference.
- Preset 0.1 revision 8 and Lore 0.1 revision 6 carry the sentences this needs; the FORMAT changes are under Tests.

## Preset 0.1 (draft) — revision 8, 2026-12-24
- The sentences MORS Trace 0.3 needs, merged with it (PR #10). No expectation of a merged case or Logic row changes.
- §5.1: when a block did not run for several reasons, the first of `invalid`, `generation_type`, `toggle_off`,
  `when_false` is recorded, and the conditions after it are not decided.
- §7.7: a pick answered from the pick map (which holds the picks staged earlier in the assembly) stages nothing, and a
  trace lists it among its block's reads.
- §7.8: a trace lists no undone writes or picks, and keeps the reads and the draws.
- §8.2: for prompt transforms, a continue's partial text has distance 0, and the history keeps its distances.
- §9.4: a capture that ran and matched nothing (`ran: true`, `no_match: true`) is the author's signal; one that did
  not run has `no_match: true` too.
- §9.7 and §15: every read of any root, with its unit and position; the full list of origins; staged picks; capture
  and transform reads; edits and user messages' stored transforms; a lore entry named by its ref (was `lore:<id>`), as
  MORS Trace 0.3 §2.5–§2.7 records them; state values may be summarised too.
- §8.3: the trace lists the removed history messages as one range (made with the FORMAT change of 2026-12-24, listed
  here so that a revision names it).
- The header names the MORS Trace 0.3 draft among the companion documents; open question Q11, a prefill on a
  continue.

## Tests, 2026-12-24 (Trace 0.3)
- `tests/FORMAT.md`, Preset case: a lore entry MAY carry `binding`, and each entry has an `id`, unique per binding
  (the 44 entries of the 14 cases with lore already have one); `engine` names what a trace writes in `run.settings`,
  and `transform_timeout_ms` is a hint no case relies on; `reply.id`, optional, names the generated message (a runner
  writes `"reply"` without it, or the target's id on a continue with a target); an optional `expect.turn` for the
  trace members the flat `expect` has no name for; the list rules are those of MORS Trace 0.3 §6.3.
- `lantern` gives its reply the id `m4`, an input. No expectation changes.
- After the re-check of the Trace 0.3 draft: the `null` rule cites MORS Trace 0.3 §6.5; `engine.state_level` is
  REQUIRED (all 89 Preset cases give it); a continue case with a target gives no other `reply.id`; blocks that share
  an id match in document order; a runner that cannot compare `expect.turn` reports the case as skipped. No case file
  changes.

## Trace 0.2 (draft) — example, 2026-12-24
- `examples/trace/harbor-town.json`: `run.settings` gains `window` (8192), which Trace 0.2 §3 already requires of a
  replay and the example left out. An example fix, not a revision of the 0.2 text; made in the Trace 0.3 pull request
  (PR #10).

## Lore 0.1 (draft) — revision 5, 2026-12-24
- Answers the first independent implementation's notes on revision 4. No expectation of a merged case changes.
- Decided: a group's name and namespace are written after NFC in a roll address, and Trace `group.name` is the name
  after NFC, so members that spell the name differently form one group with one address and one reported name.
- An admitted entry with empty content is `fired_empty` only when it is placed; when its slot or outlet is dropped,
  or the Author's Note is left out, it stops at placement like any other entry.
- Regex flags that are not a string or hold a letter outside `imsu` fail only the schema: no `regex_pattern`, no
  `empty_match`. A repeated letter is still `regex_pattern`.
- `zero_weights`: a member whose `weight` is not a number counts as the default 100; a group with no `select` is not
  checked.
- No value is drawn when a weighted choice's survivors weigh 0 in total; the first survivor in (binding rank, id)
  order wins.
- A book that holds a reserved name outside its entries is invalid as a whole and not bound (check `reserved_name`),
  like a book that fails the schema there.
- `activation.when` is not a condition in 0.1: an engine preserves it and evaluates the entry as if it were absent.
- Clarified: every order by `id`, binding id or name in §6 compares code points; a group winner is taken out of the
  groups not yet resolved; `recursion_limit` names its pass whether or not that pass runs; a key or pattern matches
  "in the lore buffer" when it matches only with the lore buffer appended, a match across the joining `"\n"`
  included.
- Annex A: SillyTavern's choice in a group whose weights total 0 (from its source; not yet pinned).

## Trace 0.2 (draft) — revision 5, 2026-12-24
- `pass` and `matched_keys` are present iff the entry reached the match stage. An eligibility stop carries neither,
  even one that MORS Lore decides after matching (`window`, `greeting`, `cooldown`).
- `group` is present only on a `group_lost` stop; a winner has none. `group.name` is the group's name after NFC
  (MORS Lore §6.6).
- On `exclude_recursion` and `recursion_limit`, `matched_keys` lists the keys that match in the lore buffer as MORS
  Lore §6 step 7 defines it; a match across the join counts.
- The worked example already follows these rules.

## Preset 0.1 (draft) — revision 7, 2026-12-24
- Answers the first independent implementation's notes on revision 6. No expectation of a merged case or Logic row
  changes.
- Each source is placed by at most one block (§5). A block's source is its `source.from`, with `anchor` and `outlet`
  for `lore` and `name` for `channel`. A later block with the same source as an earlier one is `preset.invalid` and
  skipped, as an extra history block already was: check `history_blocks` for the history source, and the new check
  `duplicate_source` for any other, both at `/blocks/<i>/source`. Of 74 repository presets and 14 converted community
  presets, only `gate-invalid-03` has one (its intentional extra history block).
- §8.3 (the budget) rewritten:
  - the engine removes one unit at a time and stops as soon as the list fits; a list exactly at the limit fits;
  - `trim_order` is taken kind by kind, each exhausted before the next; a kind it doesn't list is never removed, and
    `[]` removes nothing;
  - the list's size is the sum of its messages' counts; roles and framing count nothing;
  - the engine applies only the host's limit, and without one removes nothing; `context_tokens` and `reply_tokens`
    are hints for the host;
  - history messages are the chat messages the history block lays out (a greeting and system messages count); depth
    insertions are not history messages;
  - an example-dialogue unit is one dialogue of the preset's single examples block, with its separator, wherever the
    block is placed;
  - wrappers, an overridden examples block, a `keep_empty` empty message and every other block's messages stay; a
    unit that costs nothing is still removed and listed;
  - after each removal the list is laid out again from step 6, and nothing is evaluated again;
  - when nothing is left to remove, the engine emits the trimmed list and reports `budget.overflow`; when the history
    block is `trimmed` and when it has no reason.
- A continue's partial text costs what §8.2 already emits, the stored text as the history would render it, and is
  never removed (§8.2).
- Of two declarations of one variable in one scope, the first counts: the later is `duplicate_variable` and is
  skipped. A `default` of the wrong type is still the starting value (§9.2).
- A file that fails the schema is still checked for reserved names, and for nothing else (§12, as Lore §3.2).
- Depth insertions at the top of a shortened history: those whose depth equals the count stand there too, all
  deepest first (§5.4). "Later" across the four id arrays is the order options, blocks, captures, transforms (§3).
- §14: a variable-declaration problem carries the variable's `name`. New paths: `capture_var` at
  `/captures/<i>/ops/<j>/var` (one per operation), the capture key-path lint at the same member,
  `option.invalid_selection` at `/options/<i>`. The run forms of `block.depth_without_history` and
  `lore.unbound_anchor`, and `budget.overflow`, have no id and no path.
- Clarified: a transform that its `find` already skipped (a limit, or a pattern that doesn't compile) evaluates no
  `replace` tags (§10.2); a template's write to an undeclared variable is `logic.parse`, a capture's is `capture_var`
  (§7.8).

## Tests, 2026-12-24 (round 4)
- `tests/FORMAT.md`, Preset case:
  - `budget`: `codepoints/4` costs each message ⌈code points ÷ 4⌉ and the list the sum; the preset's hints and
    `model.context` are not applied; no `budget`, or `limit_tokens: null`, removes nothing (`removed: []`);
  - `card.examples` is always a list of dialogues;
  - a refused preset lists its `schema` items and any `reserved_name` items;
  - a capture that did not run has empty `matches`, `ranges` and `ops`; `no_match` is true exactly when there is no
    match;
  - `staged` holds the variables the assembly wrote (whole) and the picks it staged.
- `hawser-budget-overflow-01` lists `messages`, the trimmed list; `hawser-capture-idle-01` lists `ops: []` for its two
  captures that did not run.
- `tests/FORMAT.md`, Lore cases: `"u": null` in `rolls` holds whether or not any evaluation reached the address (a
  group with no `select`, or with no candidates).
- `lore-group-weight-02` lists its zero-total group address with `u` null; `lore-filter-order-02` lists `pass` and
  `matched_keys` as `null` on an eligibility stop of an entry whose key matched; `lore-outlet-03` and
  `lore-static-zero-weights-02` quote the revision 5 sentences that decide them. No expectation changes.
- `hawser-budget-relayout-01` quotes the revision 7 sentence of §8.3.

## Lore 0.1 (draft) — revision 4, 2026-12-24
- Answers the first independent implementation's notes on revision 3. No expectation of a merged case changes.
- Decided:
  - `zero_weights` counts every member of the group, valid or not;
  - while the host leaves its Author's Note out, the Author's Note slots' entries are dropped in every profile, with
    no fallback and no diagnostic;
  - `lore.unsupported` is reported only for an entry the engine suppresses (decision `unsupported_condition`), not
    for an invalid or disabled one; when several step 3 rows apply, the first in the table wins (invalid, disabled,
    suppressed, not requested);
  - a lore case's `by_slot` lists only delivered entries, so a `fired_empty` entry is under no slot key
    (`tests/FORMAT.md`).
- Groups: a group's members are the entries of its scope that list its name, valid or not; the group has one
  `select`, that of its first member valid apart from `zero_weights`, at load and at run time alike; a group without
  such a member has no `select` and gives no `group_select`; `group_select` is reported once per entry, however many
  of its groups it differs from.
- Lints on an entry without a usable id carry the binding and `data.index`, as its `lore.invalid` does.
- `empty_match`: the trigger's pattern and flags must follow §6.2, and only `""` is tried, with `u`; the check reads
  only `pattern` and `flags`; one finding per entry. Static checks and lints don't depend on the profile, so a Keyword
  engine reports `regex_pattern` and `empty_match` too.
- Clarified: the §4.2 slot fallback goes to a placed slot only and reports no `lore.unsupported`; append slots that
  fall back come after the `LoreAnchor` slots; an entry with empty content counts for `lore.unbound_anchor`; another
  pass runs whether or not the lore buffer changed; `matched_keys` count in the pass that `pass` names.

## Trace 0.2 (draft) — revision 4, 2026-12-24
- Every `placement.status` is defined: `bound`, `remapped`, `unbound`, `disallowed`, `dropped`, and `empty` for a
  `fired_empty` entry wherever it was placed (an empty entry that fell back included; §1 says so too). `requested`
  writes its defaults: `at_depth` with `depth` and `role`, `named` with `outlet`; an Author's Note anchor carries
  neither `depth` nor `role` there.
- `matched_keys` lists the keys matched in the pass that `pass` names; on `exclude_recursion` and `recursion_limit`,
  the keys in that pass's lore buffer; none on `no_key_match`.
- `cost.left` on `budget_overflowed` is the room of the budget that overflowed. `regex_errors` lists a native
  `/pattern/flags` key by the text between its delimiters.
- The diagnostics of an entry without a usable id (`lore.invalid`, and any `lore.lint`) name it by `data.binding`
  and `data.index`.
- The worked example claims `reason.budget_overflowed` in `producer.capabilities`.

## Preset 0.1 (draft) — revision 6, 2026-12-24
- Answers the first independent implementation's notes on revision 5. No expectation of a merged case or Logic row
  changes.
- Decided:
  - a card depth prompt whose text is `""` after name substitution gives no message, as a lore `at_depth` entry does;
    whitespace is text;
  - whether an assembly places a depth insertion (the run form of `block.depth_without_history`) is judged on the
    layout, before the budget: a block, depth prompt or entry that gives no message places nothing, and budget
    removals don't change the report;
  - the `extensions` keys keep the schema pattern `<vendor>.<name>` (`^[a-z0-9_-]+\.[a-z0-9_.-]+$`), restored after
    the strict root had dropped it.
- A placement switch's `cases` keys MUST be values of its `by` option: `placement_switch` is reported once for the
  `by` and once for each key that is not a value (keys are checked only when `by` is a single choice), at
  `/blocks/<i>/placement/by` and `/blocks/<i>/placement/cases/<value>`.
- §14 paths: a problem in an expression or template points at the string that holds it, at load and at run; a
  `default` of the wrong type at `/variables/<i>/default`; a capture write of the wrong type at
  `/captures/<i>/ops/<j>`; the `find`/`pattern` path of `transform.not_portable` is for the warning and error levels.
- Clarified: a block and its toggle option count as one id (§4.4); "has entries" for `lore.unbound_anchor` counts
  admitted entries, an empty one or one a prompt transform empties included, in the same words as Lore §5.1; a
  transform whose `find` can match evaluates its `replace` tags whether or not it then matches (§10.2).

## Tests, 2026-12-24 (round 3)
- `tests/FORMAT.md`, Preset cases: `expect.options` (every option, block toggles included); `pos` members compare
  only when listed, and `snapshot`, `staged` and `state_after` compare whole; Logic positions are `pos` objects;
  `removed` items are `{kind: "history", id}` or `{kind: "examples", index}`, in removal order.
- `tests/FORMAT.md`, Lore cases: `index` on `lore.lint` items too (a book-level item has none); under a profile
  without the Author's Note slots, their entries are listed under the slot they fell into; `by_slot` lists only
  delivered entries; an `at_depth` `texts` string skips entries with empty content, with no joiner; native snapshots
  list no `requires`.
- `pilings-switch-default-01` and `gate-invalid-03` list `path: "/blocks/<i>/placement/by"` on `placement_switch`.
- `lore-outlet-02`, `lore-empty-depth-01` and `lore-unsupported-02` list `placement` (and `lore-empty-depth-01`
  lists `by_slot`); `lore-recursion-exclude-01`, `lore-recursion-0-01` and `lore-recursion-2-01` list `matched_keys`
  from the lore buffer; `lore-group-select-01`, `-02` and a roll-vector note use the new `select` wording. No
  expectation changes.

## Lore 0.1 (draft) — revision 3, 2026-12-23
- Answers the first independent implementation's notes on revision 2. No expectation of a merged case changes.
- Decided:
  - `group_select` is reported once for each member whose `select` differs from the group's, with its ref;
  - an entry that is both disabled and invalid is reported `invalid`;
  - another recursion pass runs only if an entry that has not been a candidate can still be woken (enabled, valid,
    not suppressed, with a route that works in a later pass, and allowed by its `max_recursion`);
  - lints apply to invalid entries too;
  - a `context_fraction` budget is the product rounded down as an IEEE-754 double.
- Clarified, as the cases already read them: `fixed` costs list every entry of every bound book; static-check
  refs, reserved names, `regex_errors` for faulty flags, entries of unbound books; an empty `at_depth` entry gives
  no message; the fallback of an unplaced anchor applies only if the fallback is placed.

## Trace 0.2 (draft) — revision 3, 2026-12-23
- Required under `portable`: the reasons `invalid`, `window`, `greeting`, `manual_not_requested` and
  `unsupported_condition`; the vias `regex`, `tag`, `semantic` and `manual` stay policy-optional.
- Field rules for `pass`, `cost.left`, `budget.used` and `budget.limit`; the worked example follows them (and
  lists `matched_keys: []` where §2 already asked for it).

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
