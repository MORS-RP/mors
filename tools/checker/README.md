# @mors-rp/tools

Checks and converts [MORS](https://docs.mors-rp.org/guides/what-is-mors/) lorebooks, presets and chats, and files from
other apps (SillyTavern World Info, chat completion presets and chat files, Character Card V2/V3 lorebooks, PNG cards),
and explains every finding in plain language. The same code runs on the website's
[checker page](https://docs.mors-rp.org/check/) (in the browser; files are never uploaded) and in Node 20.10 or newer.
Apache-2.0. The MORS modules are drafts, so findings and conversions follow the current revisions.

```sh
npx -y -p @mors-rp/tools mors-check book.json                 # readable report; exit code 1 if a MORS file has errors
npx -y -p @mors-rp/tools mors-check preset.json --json        # the full report as JSON
npx -y -p @mors-rp/tools mors-convert "My preset.json"        # SillyTavern -> MORS, MORS -> SillyTavern
npx -y -p @mors-rp/tools mors-convert book.mors.json --to card-book   # MORS lorebook -> Character Card V3 lorebook
npx -y -p @mors-rp/tools mors-convert "My chat.jsonl"         # SillyTavern chat -> MORS Chat, and back with --to sillytavern
npx -y -p @mors-rp/tools mors-choices preset.mors.json        # switches that look like one choice
```

```js
// npm i @mors-rp/tools
import { checkText, checkBytes, convertToMors, convertToSillyTavern, convertToCardBook } from '@mors-rp/tools';
const report = checkText(json, { filename: 'book.json' });
// report.verdict: 'pass' | 'fail' | 'foreign' (another app's file) | 'unknown'
// report.items: [{ code, level, title, explain, fix, where, detail, pos?, spec?, check? }]
const { text, notes } = convertToMors(stPresetJson, { filename: 'My preset.json' });
```

**In CI and editors.** `--format github` prints GitHub workflow annotations, so each finding appears on its line in
a pull request; `--format sarif` prints SARIF 2.1.0 for code scanning and other tools; `--format json` (or `--json`)
the full report. Positions are lines and columns of the file itself, also for a mistake inside a string. A ready
GitHub Action is in [`actions/check`](../../actions/check/). Editors that read JSON Schema check a MORS file as you
type when it names its schema: `"$schema": "https://mors-rp.org/schemas/preset/0.1/schema.json"` (the schema URLs go
live with each module's release).

In this repository (`tools/checker`): `npm ci`, then `npm test` (it copies the repository's `schemas/` into the
package first; `npm run schemas` does only that), then `node src/cli.js FILE`.

What it checks:

- **Schema**: the file has the shape the standard expects. Errors are reported for the form the author meant
  (an option with `"type": "toggle"` is checked as a toggle), not for every alternative.
- **Chats** (MORS Chat 0.1 draft, `*.mors.jsonl` or the JSON equivalent): the lines of the file (§3.1), the schema
  line by line, and the static checks of §16: unique ids, the active swipe, a branch's `fork`, references and their
  kinds, bundle paths, speakers and members, greetings, reserved connection names, redacted chats, and the lints for
  missing activation records and unknown bindings. Findings name the line they are on.
- **Static checks** of Preset 0.1 §3–§12 and Lore 0.1 and 0.2 §3.1 (for Lore 0.2 also its conditions, MORS State's
  checks inside `book.state` and the targets of entry effects): shared ids, groups, choice ranges and defaults, placement
  switches, history blocks, declared variables, MORS Logic tags and roots (§7.8, MORS Logic §10), regex validity and
  the portable profile (§10.4, MORS Logic §7), foreign templates (§11), connection fields (§12). `spec` and `check` on each finding give the
  diagnostic code and check name used by the specifications. A file the checker refuses before any static check
  reports its own codes (`format.unknown`, `format.version`, `connection_field`) where a conformance case expects the
  engine's (`preset.invalid` with check `schema` or `reserved_name`); the substance is the same. Diagnostics that
  come from running a preset (assembly, commit) are outside a static check.
- **MORS State in a preset** (Preset 0.1 revision 16, State 0.1): State's static checks on the preset's
  `variables`, `uses`, `migrations` and capture targets (`scope`, `constraint_type`, `constraint_range`, `fallback`,
  `writer`, `uses`, `migration`, `capture_var` with the `state.<key>` namespaces, `bracket_target`), each a
  `preset.invalid` at the member that breaks it; a declaration that fails one counts as not declared. State's lints
  (`state.lint`: `default`, `unbounded`, `enum_alias`, `migration_value`). In templates and expressions: reads and
  `#set` targets of the `state` root (only namespaces listed in `uses`, never the whole root or `state.chat`), and the
  first argument of `state_label`, `state_rank` and `state_instructions`. Declarations of other owners (lorebooks,
  agents) are not in the preset, so their variables are checked only against `uses`; bind-time findings
  (`state.missing_dependency`, `state.denied`) need the bound documents and are not reported.
- **Notes for creators**: settings that apps read differently (scan depth, whole-word matching, recursion 0,
  SillyTavern `delay`, chance inside groups, macros in entry text).
- **Where it works**: the profiles a preset needs (§13) and the lowest state level it supports ("S2 within window 20"
  for `{ "level": "S2", "window": 20 }`), the lowest Lore profile for a book (§4.1; "+ State" for a Lore 0.2 book
  with conditions, effects or captures), and which apps can
  express each lorebook feature it uses. The app table in [`src/engines.js`](src/engines.js) comes from the mapping
  tables in Lore 0.1 §7, which cite each app's public documentation; it has not been tested against the apps yet.
  Corrections are welcome.

## Converting lorebooks

```sh
node src/convert-cli.js MyBook.json                 # SillyTavern World Info, a card (JSON or PNG) -> MyBook.mors.json
node src/convert-cli.js MyBook.mors.json -o out.json # MORS -> SillyTavern World Info
node src/convert-cli.js MyBook.json --st-whole-words off --st-max-steps 3   # the SillyTavern settings it was used with
```

```js
import { convertToMors, convertToSillyTavern } from './src/index.js';
const { text, filename, notes, check } = convertToMors(worldInfoJson, { settings: { depth: 4 } });
```

The converter follows SillyTavern 1.20.1 (field names, codes and defaults read from its source) and aims for the
same behaviour, not just the same fields:

- A World Info file doesn't store scan depth, whole-word matching, recursion or name prefixes; they are SillyTavern
  settings. The conversion takes them as input (defaults: a fresh install) and writes them into the MORS book. On the
  way back they are written into every entry, so the book doesn't depend on the reader's global settings.
- SillyTavern's whole-word check only works for single words in Latin letters; other keys match inside longer words
  ("кот" in "котик"). The MORS book keeps that with `whole_words: false` on those keys. MORS keys that SillyTavern
  can't express (a case or whole-word setting that differs within one entry, prefix keys, whole words in other
  scripts) become equivalent regex keys.
- `priority` copies `order`, because SillyTavern keeps higher-order entries first when the budget runs out.
- SillyTavern-only settings (delay until recursion, generation-type filters, character filters, automation ids, regex
  secondary keys) are kept in `extensions["x-st"]`, so SillyTavern -> MORS -> SillyTavern gives the same file apart
  from the losses the converter announces.

The converter writes MORS Lore 0.1: no SillyTavern setting needs a member that Lore 0.2 adds. A Lore 0.2 book converted
to SillyTavern keeps its entries, but SillyTavern can't check conditions on chat state or limit how often an entry
fires, so the entries a condition or `max_activations` covers are written switched off, and effects and the book's
own variables are reported as lost (Lore 0.2 §3.3, §7).

Every conversion returns `notes` in plain language: what doesn't carry over, what changed on the way, and what to set
in the other app. Behavioural equivalence will be checked against a reference engine once one implements Lore 0.1;
until then the tests pin the mapping field by field (`test/convert.test.js`).

## Converting SillyTavern presets

`convertToMors()` and `mors-convert` also take SillyTavern chat completion presets (1.20.1). The conversion follows
SillyTavern's own assembly:

- Every prompt in the prompt list becomes a block, in list order, with a switch that is on or off as in the preset.
  The list is the one SillyTavern uses for every character (100001); other lists are kept in `native` and come back
  on export. Markers become sources with their own switches (character fields, persona, lore before and after,
  examples with lore around them, chat history with the new-chat prompt before it and the group nudge after it);
  the lore around the examples and the new-chat prompt follow their marker's switch. `main` and post-history
  instructions keep the card overrides; depth prompts keep depth, order and role; generation-type filters become
  `on`. Names in the list without a prompt are reported, apart for the ones switched on.
- Empty prompts in the list become groups (section headers); a group runs to the next header, as SillyTavern's list
  shows it.
- Macros become MORS Logic, read as SillyTavern's default macro engine reads them (on by default since 1.17; the
  older engine's forms are read too): variables with their shorthands and operators (`{{.x == v}}`, `+=`, `++`, `??`),
  names built from other variables, `{{if}}`/`{{else}}` (also `{{#if}}`), `random`, `pick`, `roll`, scoped
  `{{setvar}}`, comments, `{{trim}}`, names and card fields (`{{charPrompt}}` and `{{charInstruction}}` read the
  card's own prompts, Preset §7.3). Arguments are trimmed, as SillyTavern trims them. A
  variable that every turn sets before anything reads it becomes a turn variable; the others stay chat state, as in
  SillyTavern. Macros without a MORS equivalent stay literal in `{{#raw}}` and are listed with the blocks they sit
  in.
- Regex scripts become transforms; a script on the model's replies whose replacement only sets chat variables from
  the match (`{{setvar::mood::$1}}`, a tracker) becomes a MORS capture. Prefill, continue and impersonation prompts
  become blocks for those generation types. Connection settings (proxy, endpoint, model, custom headers) are dropped at any depth; settings only
  SillyTavern understands go to `native["sillytavern@1.20.1"]`.

Switches that mean "pick one" stay separate switches: grouping them into one MORS choice needs the author's intent.

## Converting chats

`mors-convert` and `convertToMors()` read a SillyTavern chat file (1.20.1, JSON Lines) and write a MORS chat
(`*.mors.jsonl`); `--to sillytavern` and `convertToSillyTavern()` go back. The mapping is the one in Annex A of the
MORS Chat draft:

```sh
node src/convert-cli.js "Mara - 2026-12-25@10h00m00s.jsonl"         # -> Mara - 2026-12-25@10h00m00s.mors.jsonl
node src/convert-cli.js "Fog - Branch #1.jsonl" --fork-source Fog.jsonl   # a branch, with the chat it came from
node src/convert-cli.js chat.mors.jsonl --to sillytavern -o chat.jsonl
```

- Swipes keep everything per swipe: text, times, model, reasoning, tool calls, links to media. The active swipe's
  text is stored once. Messages get ids from their place (`st-0`, `st-1`, …), so a branch and its chat share the ids
  of their common messages. Every swipe and message is marked `origin: "imported"`: SillyTavern does not record which
  lore it saw.
- Tool calls that SillyTavern before 1.20 wrote as separate hidden messages are folded into the reply after them,
  with their results (`import.tools_folded`); the lines wait in that reply's `native` and come back on export. A tool
  message with no reply after it stays a hidden system message.
- SillyTavern's "hidden" switch is read as a hidden message, its own notes as hidden system messages, narrator
  messages as narrator messages. Greetings and their alternates become the first message's swipes, with their index.
- Group chats get their members from the messages (the roster is in SillyTavern's group file). The chat lorebook, the
  persona lock, the Author's Note and the card overrides become references and settings.
- A branch file does not say where it forked: it names its chat by file name (`fork.source_name`). Given the source
  chat (`--fork-source`), the converter finds the message (`extra.branches`, else the shared messages) and records the
  fork by the source chat's id as well.
- Everything MORS has no field for stays in `native["sillytavern@1.20.1"]`, on the level where it was found. After
  converting, the converter exports the result back and compares it line by line; whatever it could not regenerate
  (a time in an old form, a stale copy of the active swipe) is kept in that line's `restore`. So SillyTavern -> MORS ->
  SillyTavern gives back every member of every line (`test/chat.test.js`); connection data is dropped.
- The import report comes back as `notes` with the codes of the spec (`import.ids_generated`, `import.hidden_mapped`,
  `import.fork_by_name`, …), each with the lines it concerns.
- The way back writes MORS state as `chat_metadata.mors_state` (a `mors.state` document with its log, as MORS State
  proposes), and what SillyTavern has no field for in `mors` members (Annex A.4): `chat_metadata.mors` for the
  header, `mors` on a message line, and `extra.mors` per swipe, each holding only the MORS members that the import
  would not give back by itself. So MORS -> SillyTavern -> MORS gives back the same chat, and a chat that came from
  SillyTavern goes back without them. A swipe's record says which swipe it was written for, because SillyTavern
  copies `extra` into new swipes; a branch made in SillyTavern keeps the MORS ids of the messages it shares.
- In a group chat the line's name is the speaker of the active swipe; a swipe that another member wrote keeps its
  speaker in its record.

## MORS lorebooks in character cards

`convertToCardBook(book)` and `mors-convert book.mors.json --to card-book` turn a MORS lorebook into a Character
Card V3 lorebook (`{ "spec": "lorebook_v3", "data": … }`), for a card or a character file that carries one next to
the MORS file. The entries are written the way SillyTavern writes a card lorebook: card fields for keys, order and
position, SillyTavern's own settings in each entry's `extensions`, regex keys as `/…/flags` (so `use_regex` is
false). The book's scan depth, token budget and recursion go into the card's own fields. Such a file converts back to
MORS with the same entries.

## MORS presets in SillyTavern

`convertToSillyTavern(preset, { selection })` and `mors-convert preset.mors.json` go the other way: a MORS preset
becomes a SillyTavern chat completion preset that works in a stock SillyTavern (its default macro engine, 1.17 or
newer; no extensions). SillyTavern has no place for a preset's questions, so the export is **baked**:

```sh
node src/convert-cli.js lantern.json --questions                        # the questions and their current answers
node src/convert-cli.js lantern.json --select muses=cook,liar --select planning=on -o "Lantern.json"
```

- Answers (choices, text, numbers, toggles) are built in: templates are evaluated with them. Block switches stay
  SillyTavern switches, starting as answered; text that depends on other switches is listed.
- What depends on the chat becomes SillyTavern's own macros: names, card fields, persona, last messages, date and
  time, generation type, `random`/`weighted`/`randint`/`roll`/`pick`, global variables, lore outlets. Conditions SillyTavern's macros
  can't test (the chat's length, group chats) are decided as for an ongoing one-on-one chat and listed.
- Chat state becomes SillyTavern chat variables: reads are `{{getvar}}`, writes `{{setvar}}`/`{{addvar}}`, conditions
  on it `{{#if}}` with variable comparisons (`{{.mood == calm}}`), and a first prompt sets the declared starting
  values. That is state level S1: SillyTavern keeps the values in the chat but swipes and deletions don't undo them.
  Turn values built inside such conditions become variables too, reset at the start of every generation.
- Captures that set a value become regex scripts on the model's replies: `{{#setvar::mood}}$1{{/setvar}}`, the tag
  removed unless the capture keeps it, a condition on chat state wrapped in `{{#if}}`. SillyTavern runs these scripts
  again on every streamed chunk, so captures that add, append or change lists are left out and listed.
- Sources map to SillyTavern's markers and their wrappers (`wi_format`, `scenario_format`, `personality_format`);
  the text right before the chat history with a group-chat variant becomes the new-chat texts; continue,
  impersonation, group-nudge and prefill blocks after the history become SillyTavern's fields for them.
- Transforms become regex scripts. Data in `native["sillytavern@…"]` (prompt identifiers, headers, settings) is
  used, so SillyTavern -> MORS -> SillyTavern gives back the same prompts apart from what needs chat state.

`presetQuestions(preset, selection)` lists the questions (options and block switches) with their answers, for a form.

The plain-language text of every finding lives in [`src/messages.js`](src/messages.js); the website's
"Checker findings" page is generated from it. The checker is a helper for creators, not a conformance suite: the
normative behaviour is in the specifications and the tests under [`tests/`](../../tests/).

Licence: Apache-2.0. Test fixtures in `test/fixtures/` were written for these tests.

## Reading traces

The website's [trace viewer](https://docs.mors-rp.org/trace/) runs on [`src/trace/`](src/trace/): plain functions
that work the same in Node.

```js
import { loadTrace, explainTurn, compareTraces } from '@mors-rp/tools';
const { ok, doc, errors, timeline } = loadTrace(json);      // Trace 0.2 or 0.3, checked against the schema
const turn = explainTurn(doc, 0, { preset, reveal: false });  // view models: prompt, notInPrompt, state, reply, lore
turn.notInPrompt.blocks.items[0].sentence.text;             // "its condition was false: opt.pov == 'second_present' …"
const report = compareTraces(doc, otherDoc);                // Trace 0.3 §6: inputs first, then the first divergence
report.first?.sentence;                                     // "Turn 1 · reply · g1: assembly.blocks[2].reason differs: …"
```

Redacted texts come out as "hidden (N characters)", and narrator content stays hidden unless `reveal` is true
(Trace 0.3 §3.7, §5). `preset` is optional: when it is the preset the turn ran (by id and version), the sentences quote
its conditions and names.
