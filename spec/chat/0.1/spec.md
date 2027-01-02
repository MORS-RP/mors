# MORS Chat 0.1 — draft

Part of **MORS — Measurable Open Roleplay Standard**.

Status: **draft for review**, second pass of 2026-12-25 (the first draft of the same day, with the editors' answers
to its questions applied). Not for implementation commitments yet. It writes down the editors' decisions of
2026-12-25 on a portable chat file ([decision 0010](../../../decisions/0010-chat-module.md)), taken after a survey of
how thirteen apps and exports store chats.
Companion documents: [MORS Preset 0.1](../../preset/0.1/spec.md) (§6.2 history, §9 state, §12 forbidden fields),
[MORS Lore 0.1](../../lore/0.1/spec.md) (§6.4 activation history), the [MORS Trace 0.3](../../trace/0.3/spec.md)
draft (§2.9 ids, §3.7 privacy), [MORS Logic 0.1](../../logic/0.1/spec.md) (§4: the RFC 8785 form), and MORS State 0.1
([draft](../../state/0.1/spec.md)), whose commit parts and snapshot a
chat carries. Everything in this text works with MORS Preset 0.1 §9 alone; MORS State adds parts.
Schema: [`schemas/chat/0.1/schema.json`](../../../schemas/chat/0.1/schema.json): the header line, the message line,
and the JSON equivalent.
Examples: [`examples/chat/`](../../../examples/chat/) (a solo chat with swipes, captures and lore activation, a
branch of it, and a short group chat).
Decision records: [`decisions/`](../../../decisions/) (0001, 0002, 0010).

The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119. A **host** is a program that keeps chats (a
frontend, an agent harness, a test runner); a **reader** reads a chat file, a **writer** writes one, and an
**importer** turns another app's chat into a MORS chat.

---

## 1. Scope and guarantees

A long roleplay chat holds more than its text: alternative replies, branches, the story's state at every message,
which lore each reply saw, the persona the user wrote as, pictures, the model's reasoning. Today every app keeps these
in its own shape, and every export loses some of them. MORS Chat is one file for one chat, so that a user can move a
chat between apps and keep all of it. A MORS chat guarantees:

1. **One path, complete.** A document holds the chat's active path, oldest first, every message with all its
   alternatives (swipes) and everything recorded per alternative: its commit, its activation history, its reasoning,
   its attachments, its generation data (§5, §6).
2. **The inputs MORS engines read.** The history that MORS Preset §6.2 lays out, the commits that MORS Preset §9 and
   MORS State replay, and the activation history that MORS Lore §6.4 derives timers from are in the file, in the shapes
   those modules define, so an engine builds its inputs by copying (§9, §11).
3. **Self-contained branches.** A branch is a document of its own that copies the shared beginning with the same
   message ids and names, by id, the message it continues from (§14); an imported branch whose source app does not
   record that message names its source by name until it is converted with its source (§14.2).
4. **References, not copies.** The card, persona, preset and lorebooks are named by reference, with a hash where the
   document has no id; copies travel only in a bundle (§7, §14.3).
5. **No connection data**, anywhere (§13.1), and a defined way to share a chat without its text (§13.2).
6. **A lossless way back.** Members another app has and MORS does not keep their place in `native`, so a chat
   imported from that app and exported back to it loses nothing (§15, Annex A). The other way round, a MORS chat
   exported to SillyTavern carries what SillyTavern has no field for, and comes back whole (Annex A.4).
7. **Inert.** A chat holds text and records, never code ([decision 0002](../../../decisions/0002-no-executable-code.md)).
   Stored text is data: no reader runs it, parses it as MORS Logic, or trusts it as markup.

MORS Chat does not define how a prompt is assembled (MORS Preset), which lore activates (MORS Lore), how state is
derived (MORS Preset §9, MORS State), how messages are displayed (a Display module, planned), or what a host does
with members it does not implement, beyond what §16 and §17 say.

## 2. Terms

- **Document**: one MORS chat, as a JSON Lines file (§3.1) or its JSON equivalent (§3.2).
- **Path**: the messages of the document, in order, from the first to the last. A document holds exactly one path.
- **Message**: one entry of the path. It has a role, a speaker, and one or more alternatives.
- **Alternative**: one version of a message: its text and everything that belongs to that version. A message with
  several alternatives holds them as **swipes**, one of which is **active** (§6.1).
- **Active alternative**: the only alternative of a message without swipes, or its active swipe. The path's text, the
  history an engine reads and the state of the chat follow the active alternatives.
- **Member**: a character of the chat (§10). A solo chat has one.
- **Reference**: an entry of `refs` naming a document the chat uses: a card, a persona, a preset, a lorebook (§7).
- **Branch**: a document that continues another chat from one of its messages (§14).
- **Bundle**: a ZIP archive with a chat, its branches, its media, and optionally the documents it references (§14.3).

## 3. The file

### 3.1 JSON Lines

A MORS chat file is **JSON Lines**, named `<name>.mors.jsonl`:

- The file is UTF-8, without a byte order mark.
- Lines are separated by LF (U+000A). The file MAY end with one LF after the last line. There are no blank lines, and
  no line holds a raw CR (U+000D); inside a string, JSON escapes line breaks (`\n`, `\r`) as always.
- Every line is exactly one JSON object.
- **Line 1 is the header** (§4): every member of the chat except its messages. It has `format: "mors.chat"` and
  `version: "0.1"`, and it never has a member `messages`.
- **Every later line is one message** (§5), in path order, oldest first. A chat with no messages is one line.

A reader MUST refuse a file whose lines break these rules (`chat.invalid`, check `jsonl`; §16), and MUST NOT drop a
line it cannot read and go on: a host that loads the rest of the file and saves it again would lose that message. A
reader MAY accept a leading byte order mark and CR LF line ends, with a warning (`chat.lint`, checks `bom` and
`crlf`). A writer appends a message by appending a line; a long chat never has to be rewritten whole to add one.

### 3.2 The JSON equivalent

The same document as **one JSON object** is its **JSON equivalent**, for embedding a chat where one value is needed:
an API request or response, a conformance case, a test fixture. It is not a file format of its own: files are JSON
Lines.

- **From JSON Lines**: the header object, with one added member `messages` whose value is the list of the message
  objects of lines 2 and following, in order. A chat with no messages has `messages: []`.
- **To JSON Lines**: line 1 is the object without `messages`; then each item of `messages`, in order, one per line.

The two forms are the same document: every rule of this specification applies to both, and a conversion either way
changes nothing else. Member order inside an object carries no meaning. A JSON pointer into a document is a pointer
into its JSON equivalent (`/messages/3/swipes/1/commit`), in both forms; a reader of a JSON Lines file may add the line
number (the message at `/messages/i` is on line i + 2).

The schema's root is the JSON equivalent; its `$defs/Header` and `$defs/Message` check the lines of a JSON Lines file.

### 3.3 Names

A JSON Lines chat file is named `<name>.mors.jsonl`. Where a media type is needed, `application/jsonl` with the file
name is enough: MORS registers no media type in 0.1. A bundle (§14.3) is named `<name>.mors-chat.zip`. The JSON
equivalent has no file name of its own; a file that holds one (a fixture) is named `<name>.mors-chat.json`.

## 4. The header

### 4.1 Members

```ts
type Header = {
  $schema?: string;                  // the URL of the schema, for editors; readers ignore it
  format: "mors.chat";
  version: "0.1";
  id: string;                        // REQUIRED: the chat's id (4.2)
  title?: Text;
  created?: DateTime;                // when the chat was created
  updated?: DateTime;                // when anything in it last changed
  producer?: { name: string; version?: string };   // the program that wrote the file
  fork?: Fork;                       // this document continues another chat (14.2)
  refs?: { [key: RefKey]: Ref };     // the documents the chat uses (7)
  members: Member[];                 // REQUIRED, at least one: the characters (10)
  settings?: Settings;               // chat settings (8)
  state?: ChatState;                 // the state head and its owners (9.2)
  privacy?: Privacy;                 // present on a redacted chat (13.2)
  extensions?: { [key: string]: unknown };   // "<vendor>.<name>" (15)
  native?: { [key: string]: unknown };       // "<engine>@<version>" (15)
};
type Text = string | Redacted;       // a text, or its redaction object in a redacted chat (13.2)
type DateTime = string;              // RFC 3339, with an offset: "2026-12-24T21:41:12+02:00", "…Z"
type RefKey = string;                // [a-z][a-z0-9_]{0,63}
```

Members not defined in this specification are not allowed in the header, in a message, in a swipe or in an
attachment; data of one app goes in `native`, data of one vendor in `extensions` (§15).

### 4.2 Identity and time

- **The chat's `id`** is a string, unique among the chats of its producer; a UUID is RECOMMENDED. It does not change
  while the chat exists: renaming, moving or exporting a chat keeps it. A branch has its own id (§14.2). An importer
  keeps the source's chat id when it has one that it can trust to be unique; otherwise it makes one and reports
  `import.ids_generated` (§14.4).
- **Message ids** are REQUIRED strings (1 to 256 characters), unique in the document, and unchanged while the message
  exists (MORS Trace 0.3 §2.9: a position is not an id; a creation counter will do). Message and swipe ids are the ids
  that traces, commits' replay reports and conformance cases use to name messages (§11.5).
- **Swipe ids** are OPTIONAL (`swipes[i].id`). When present, each is unique among the message ids and swipe ids of the
  document, so that one string names one thing. A host that gives swipes ids names a swipe by its id in a trace (MORS
  Trace 0.3 §2.9); otherwise a swipe is named by its message's id and its index.
- **Attachment ids** (§12) are unique in the document.
- **Times** are RFC 3339 date-times **with an offset** (`Z` or `±hh:mm`), as the conformance cases' clock. A writer
  that does not know when something happened leaves the member out. An importer that reads a time without an offset,
  or converts one from another form, says what it assumed (`import.timestamp_assumed`).

## 5. Messages

### 5.1 Shape

```ts
type Message = {
  id: string;                         // REQUIRED (4.2)
  role: "user" | "assistant" | "system" | "narrator";    // REQUIRED (5.2)
  speaker?: string;                   // a member id, or "user" (5.3); the default for its swipes
  persona?: { name: Text; ref?: RefKey };   // user messages: the persona the user wrote as (5.3)
  greeting?: true;                    // a greeting (5.4)
  hidden?: true;                      // on the path, out of the prompt (5.2)
  hidden_from?: string[];             // member ids that do not see it (10.3)
  // either the members of one alternative, inline (6.2) …
  content?: Text; /* …and every other member of Alternative */
  // … or its alternatives as swipes:
  swipes?: Swipe[];                   // at least one (6.1)
  active?: number;                    // REQUIRED with swipes: the active swipe, 0-based
  extensions?: object; native?: object;   // (15)
};
```

A message either holds the members of its one alternative **inline** (then `content` is REQUIRED and `swipes` and
`active` are absent), or holds `swipes` and `active` (then no member of an alternative is written on the message
itself). The two forms mean the same: a message without `swipes` reads as a message with one swipe that holds its
alternative's members, and `active: 0`. `extensions` and `native` on a message in the inline form belong to the
message and to its alternative alike. A writer MAY use either form for a message with one alternative.

### 5.2 Roles and visibility

- **`role`** is `user` (the user's side), `assistant` (a character's reply), `system` (an instruction or a note the
  host or the user put on the path) or `narrator` (narration that belongs to no character). MORS Preset §6.2 lays out
  user and assistant messages with their roles, and system and narrator messages as `system`.
- **`hidden: true`** keeps a message on the path and out of the prompt: MORS Preset §6.2 does not lay it out, and a
  host shows it as hidden. It is not a role: a hidden message keeps its role, its commit (MORS Preset §9.6) and its
  activation history (MORS Lore §6.4), and it counts where the path is counted. A host note that never belongs in a
  prompt is a `system` message with `hidden: true`.
- A message off the path does not exist in the document. Another path is another document (§14).

### 5.3 Speakers and personas

- **`speaker`** names who wrote the message. On an `assistant` message it is REQUIRED and is the `id` of a member
  (§10). On a `user` message it is `"user"` or absent, which means the same. On `system` and `narrator` messages it is
  absent, or a member id when a member wrote the narration. `"user"` is never a member id.
- **A swipe's own speaker.** In a group chat a regenerate may pick another member: the swipe it makes names that
  member in its own `speaker`. The message's `speaker` is the default: the **speaker of an alternative** is its own
  `speaker`, else the message's. A swipe's `speaker` is a member id (`chat.invalid`, check `unknown_member`); swipes
  of a user message have none (schema), and a message in the inline form has only the message's.
- **Users.** Every user message has the speaker `"user"`; the persona tells the users' characters apart. Chats with
  several users, each a member of their own, wait for a multi-user app that needs them.
- **`persona`** is allowed only on `user` messages: `{name, ref?}`, the persona the user wrote as, with its name as it
  was then and, when the persona is known, the key of its reference (§7). Users switch personas in the middle of a
  chat, so the persona is recorded per message; `settings.persona` (§8) is the chat's default. A user message without
  `persona` was written as the default persona, or the host did not record one.
- The name that MORS Preset §6.2 puts before a message's text (`names`) is the speaker's: the `name` of the member
  who is the speaker of the active alternative for an assistant message, the persona's `name` for a user message
  (else the default persona's).

### 5.4 Greetings

- **`greeting: true`** marks a greeting: the opening message of a character, taken from its card (MORS Preset §6.4:
  a greeting's name tokens are substituted once, when it becomes a chat message, and the stored text is that). This
  is `kind: "greeting"` of the conformance cases (`tests/FORMAT.md`). A greeting's role is `assistant` or `narrator`.
- Greetings come first: the messages with `greeting: true` are the first messages of the path, with no other message
  before or between them.
- A greeting's alternatives are its swipes: the card's first message and its alternate greetings, each a swipe. Its
  text is stored, so the chat keeps its greeting when the card changes or is missing. `greeting_index` on an
  alternative (0 for the card's first message, 1, 2, … for its alternate greetings in order, as MORS Lore and MORS State
  count greetings) says which greeting it was made from. It is a reference only: a reader MUST NOT replace the stored
  text with the card's text at that index.
- A greeting is not a generation: its alternatives carry no `activated` (MORS Lore §6.4).
- **Group chats** have one greeting message per member that greets, each with the member as `speaker` and its own
  swipes (§10.2). Each greeting swipe may carry its own commit (card seeds, greeting captures); MORS State replays
  the commits of all the greetings that open the chat, in path order, before the chat's start-state manual commits
  (MORS State draft §8.1 step 3), not only the first message's.

## 6. Alternatives and swipes

### 6.1 Swipes and the active one

`swipes` lists a message's alternatives in the order the host shows them; `active` is the 0-based index of the active
one, REQUIRED with `swipes` and less than its length (`chat.invalid`, check `active_range`). The active alternative's
text exists **once**: there is no separate copy of it on the message. User messages may have swipes too (an edit sent
again as a new version); assistant messages usually do.

### 6.2 What an alternative holds

```ts
type Alternative = {
  content: Text;                      // REQUIRED: the stored text (6.4)
  raw?: Text;                         // the reply text before captures (6.4)
  created?: DateTime;
  updated?: DateTime;                 // when its text last changed
  origin?: "generated" | "regenerated" | "continued" | "edited" | "imported";   // (6.3)
  edited?: true;                      // (6.3)
  greeting_index?: number;            // greetings only (5.4)
  commit?: Commit;                    // (9.1)
  manual?: ManualCommit[];            // (9.1)
  activated?: string[];               // "binding/entry" refs (11.1)
  reasoning?: Reasoning;              // (11.3)
  tool_calls?: ToolCall[];            // (11.4)
  attachments?: Attachment[];         // (12)
  gen?: Gen;                          // generation data (11.2)
  agents?: AgentRecord[];             // what agents produced for this version besides state (MORS Agents §8.3)
  extensions?: object; native?: object;   // (15)
};
type Swipe = Alternative & {
  id?: string;                        // the swipe's id (4.2)
  speaker?: string;                   // a member id: who wrote this swipe, when not the message's speaker (5.3)
};
```

Everything that belongs to one version of a message is recorded on that version: its commit and its manual commits
of scope `swipe` (9.1), which lore it activated, what agents produced for it (their records: channels, notes,
proposals, a revision; their state operations are in the commit), its reasoning, its tool calls, its attachments,
which model wrote it and, in a group, which
member, when that is not the message's speaker. Choosing another swipe chooses all of it.

### 6.3 Origin and edits

- **`origin`** says how an alternative came about: `generated` (the first generation for its place), `regenerated`
  (another generation for the same place: a regenerate or a swipe), `continued` (a generation that extended it),
  `edited` (made by editing another alternative and keeping both), `imported` (taken from another app's file). Absent:
  not recorded. A message the user typed has none.
- **Imported alternatives.** An importer sets `origin: "imported"` on every alternative it imports, whatever its
  role: it tells a host that the alternative has no activation history (§11.1) and no record of how it came about. A
  host that regenerates, continues or edits it later records the new origin as usual.
- **`edited: true`** says that the alternative's text was edited after it was created. Editing does not change the
  commit (MORS Preset §9.7). The texts before an edit are not part of a chat in 0.1; a host that keeps them puts them
  in `extensions`, until a second app keeps them too (Planned or deferred).

### 6.4 Stored, raw and display text

- **`content`** is the **stored text**: for an assistant reply, the text that MORS Preset §9.4 step 5 makes (captures
  applied and stripped, `stored` transforms run); for a user message, the text the host stored; for a greeting, the
  card's text with its name tokens substituted. It is the text the history holds (MORS Preset §6.2) and the text a
  person reads, before display rules.
- **`raw`** is the **reply text before captures** (MORS Preset §9.4), which a continue extends and a reprocess or a
  rebuild reads. A writer SHOULD keep it when it differs from `content` (captures stripped something, or `stored`
  transforms changed it), and MUST keep it while the alternative can be continued. Absent: equal to `content`, or not
  kept; an engine that needs it uses `content`.
- **Display text is never stored.** Display rules compute it from `content`. A translation or another rendering a host
  keeps goes in `extensions`.
- Macros that a host leaves unresolved stay unresolved in `content`.

## 7. References

### 7.1 The table

```ts
type Ref = {
  kind: "card" | "persona" | "preset" | "lorebook";
  name: Text;                         // REQUIRED: a name for people
  id?: string;                        // the document's own identifier
  version?: string;                   // the document's own version
  sha256?: string;                    // of the document's RFC 8785 form (7.2)
  path?: string;                      // the document's file in a bundle (14.3)
  binding?: string;                   // lorebooks: REQUIRED, the binding id (MORS Lore 6.5)
  rank?: number;                      // lorebooks: the binding's rank
  scope?: "card" | "persona" | "chat" | "global" | "other";   // lorebooks: where it is bound (MORS Trace Book.scope)
};
```

`refs` maps a **reference key** to a reference. Members name their card by key (§10.1), personas by key (§5.3), and
generation data the preset it ran (§11.2). Each kind:

- `card`: a character card (Character Card V2 or V3). Each member's `ref` names one.
- `persona`: a persona the user writes as.
- `preset`: a MORS preset (`id`: its `id`; `version`: its `preset_version`), or another app's preset.
- `lorebook`: a lorebook bound to the chat (`id`: its `book.id`; `version`: its `book.revision`). `binding` is the
  binding id that `activated` refs (§11.1) and lore commit parts use; it never contains `/`, and two lorebook
  references never share one (`chat.invalid`, check `duplicate_binding`). `rank` and `scope` say how the host bound
  it (MORS Lore 6.5; the scopes of MORS Trace 0.3's `Book`).

`binding`, `rank` and `scope` are allowed on lorebooks only. A reference holds no URL and no connection data (§13.1).

### 7.2 Identifying a document

- **`id` and `version`** are the document's own: a MORS document's `id` and its own version member, as above. Two
  documents with the same `id` and `version` are the same document.
- **`sha256`** is the SHA-256 of the UTF-8 bytes of the **RFC 8785 form** of the document's JSON (MORS Logic §4 and
  MORS Trace 0.3 §4 use the same form), in 64 lower-case hexadecimal digits. For a card inside a PNG, it is the hash of
  the card JSON the PNG carries. Any change to the document changes it.
- **Character cards have no id yet.** Until MORS gives cards one, a card is identified by its `sha256`; a writer that
  has the card SHOULD write it. A reference with only `kind` and `name` is a **name-only** reference: it says who, not
  which file.

### 7.3 Resolving

A reader that needs a document looks for it by `path` (in a bundle), then by `id` (and `version`), then by `sha256`. A
document it cannot find is `chat.ref_unresolved` (warning), and the chat still loads: its text, state and records do
not depend on the referenced files. A reader MAY match a name-only reference by name, and says so. A reference key
that a member, a persona or generation data names MUST exist in `refs` with the right kind (`chat.invalid`, check
`unknown_ref`); a reader treats a reference that names nothing as name-only, with the name it has.

## 8. Settings

`settings` holds what a host passes to MORS engines for this chat, in the **names and meanings of the conformance case
inputs** (`tests/FORMAT.md`, `mors.preset.case`), so that a host builds an engine input by copying.

```ts
type Settings = {
  options?: { [id: string]: unknown };   // stored option selections and block toggles, raw
  author_note?: null | { text: Text; depth?: number; role?: "system" | "user" | "assistant";
                         position?: "at_depth" | "prompt_top" | "after_character"; interval?: number };
  card?: { description?: Text; personality?: Text; scenario?: Text; mes_example?: Text;
           system_prompt?: Text; post_history_instructions?: Text };   // per-chat card field overrides
  lore?: { exclude?: string[];                                 // bindings left out of this chat
           budget?: { tokens?: number; max_entries?: number };
           entries?: { [ref: string]: { enabled: boolean } } }; // "binding/entry": switched on or off here
  memory?: Text;                         // the memory text (a running summary)
  channels?: { [name: string]: Text };   // named channel texts (MORS Preset 6.3)
  persona?: { name: Text; ref?: RefKey };   // the chat's default persona
  context_start?: string;                // a message id: the first message that reaches the prompt
};
```

**Engine inputs (normative).** A host that runs the chat with MORS engines passes these as the case inputs of the same
names:

- `options`: the stored selections of the chat's preset, block toggles included, **raw**, invalid ones included (MORS
  Preset §4.2; MORS Trace 0.3 `selections`); the engine works out the effective values.
- `author_note.text`: the note's text (`mors.preset.case` `author_note`). `author_note: null` leaves the note out of
  the prompt; absent `settings.author_note` means the same. A note in the prompt with empty text still carries its slot
  entries (MORS Preset §6.3).
- `card`: per-chat replacements of the card's fields, by their card names (`system_prompt` and
  `post_history_instructions` as MORS Preset §5.3 reads them; `mes_example` split into dialogues as for the card's own
  field, MORS Preset Annex B). A field given here replaces the card's field for this chat; `""` empties it.
- `memory` and `channels`: the case inputs of those names.
- `persona`: the persona of user messages that carry none (§5.3); its description comes from the referenced persona.

**Host settings (hints).** `author_note`'s `depth`, `role`, `position` (`at_depth`: in the history at `depth`;
`prompt_top`: before everything else; `after_character`: after the character's description) and `interval` (every N
user messages); `lore`; and `context_start` (the messages before it stay on the path and are left out of the prompt,
as hidden messages are). `lore` (bindings left out, budgets, entries switched on or off) is a hint in Chat 0.1; MORS
Lore 0.2 is to take these as engine inputs, as MORS Preset takes option answers (Planned or deferred). A host that implements a hint follows it; one that does not ignores it and still keeps it on
re-export. Where the note goes is the preset's business (MORS Preset §6.3): an engine that places the note elsewhere
keeps its text.

What a generation actually ran with is recorded with that generation (`gen.options`, §11.2), not here. Settings MORS
does not name (backgrounds, voices, translation) go in `extensions` or `native`. `context_start` names a message of
the document (`chat.invalid`, check `unknown_message`).

## 9. State

### 9.1 Commits on the alternatives

The chat's state log is its alternatives' commits. Each alternative carries the records that MORS Preset §9 (and
MORS State, when the host implements it) attaches to that message and swipe:

- **`commit`**: the commit made when the alternative was accepted. A MORS Preset 0.1 commit is `{template, picks,
  captures, capture_errors?}` (MORS Preset §9.5, revision 15: one capture record per capture that applied). MORS State
  0.1 (draft) §7.1 adds parts (`seeds` on greeting swipes, `lore`, `fallbacks`, `agents`) and captures on user
  messages and greetings; its commit is a superset, and the schema allows every part. A part that is absent is empty.
- **`manual`**: the manual commits attached to the alternative, in the order made (MORS Preset §9.7). A manual
  commit has a `scope` (MORS State §10.2): one of scope `message` holds whichever swipe of its message is active, and
  on a message with `swipes` it is recorded in the message's own `manual`, never in a swipe's; a swipe's `manual`
  holds only commits of scope `swipe` (or without `scope`, which means the same). On a message without swipes,
  `manual` holds both, each with its scope; when the message gets its first swipe, the commits of scope `swipe` go
  with its first version, now swipe 0.

Commits keep their meaning: operations are resolved, a continue or a reprocess replaces the parts its module says, and
replaying never reads text. Off-path alternatives (inactive swipes) keep their commits, so choosing a swipe chooses
its state.

### 9.2 The header: owners, start and head

```ts
type ChatState = {
  level: "S0" | "S1" | "S2";          // the level of the engine that wrote the file
  window?: number;                    // with S2: the N of "S2 within window N" (MORS State draft 8.2)
  owners: Owner[];                    // in owner order: { key, kind, id, name?, state_version? }
  start?: StartCommit;                // the chat's start: { base?, seeds?, manual? }
  head: State;                        // REQUIRED: the state for the whole path: { chat, picks, namespaces?, locked? }
};
```

`owners`, `level`, `window` and `head` have the shapes of the `mors.state` document (MORS State draft §12.1); `start`
is its `StartCommit` (§7.1). With MORS Preset §9 alone, there is one owner, the preset (`{key: "chat", kind: "preset",
id: <the preset's id>}`), `head` is `{chat, picks}`, and `start` holds only `manual`: the chat's start-state manual
commits (MORS Preset §9.7). `head` is the state for the document's whole path, as the writer derived it. Global values
never appear (MORS Preset §9.1). A chat does not contain a `mors.state` document: its commits sit on its alternatives,
so the counts, swipes and hashes that MORS State §12.3 checks are right by construction.

### 9.3 Reading the state

- **Complete commits.** A writer at S2 (`level: "S2"` without `window`) holds every commit of the path and writes
  each on its alternative. A reader at S2 derives the state from the chat's start and the commits of the active
  alternatives, in path order (MORS Preset §9.6; MORS State draft §8.1, which replays the commits of every greeting
  that opens the chat before the start-state manual commits), under its own declarations. An operation that no
  longer applies is `state.replay`, whose `path` is a JSON pointer into the chat
  (`/messages/5/commit/captures/0/ops/0`, `/messages/2/swipes/1/manual/0/ops/0`, `/state/start/manual/0/ops/0`). When
  the derived state differs from `head` (the reader's declarations differ from the writer's), the derived state wins,
  and `head` is rewritten on the next save.
- **Incomplete commits.** A writer at S1 or S0, or at S2 within a window, may lack some commits; it writes those it
  has and `head`. A reader at S2 then takes `head` as the chat start's `base` and does not replay the commits of the
  messages already in the file, whose effect `head` holds (MORS State draft §12.3 step 2); messages added later commit
  as usual. With MORS Preset alone, a reader loads `head` as the chat's state.
- Non-MORS state (another app's chat variables, trackers) stays in `native`.

## 10. Groups

### 10.1 Members

```ts
type Member = { id: string; name: Text; ref: RefKey; muted?: boolean };
```

`members` lists the chat's characters, in the host's order; a solo chat has exactly one. `id` is the member's id in
this chat (letters, digits, `_`, `.`, `-`, starting with a letter or digit; never `"user"`), unique among the members.
`name` is the name the chat shows. `ref` is the key of the member's card in `refs` (a name-only card reference when the
host has no card). `muted: true` means the member does not speak unless the user asks it to. Turn order, activation
strategies and other group behaviour are host settings: they go in `native` or `extensions`.

### 10.2 Speakers and greetings in a group

Each assistant message names its member in `speaker` (§5.3), and a swipe that another member wrote, by a regenerate
that picked that member, names it in its own `speaker`; speakers are never identified by name. Each member that
greets has its own greeting message, with its own swipes (§5.4); the greetings come first, in the order the host
created them.

### 10.3 Per-member visibility

`hidden_from` lists the members that do not see a message: an aside, a whisper, a secret. It is recorded so that
importing a chat from an app that has it loses nothing. MORS Agents (in preparation) is to define what it means for a
prompt. Until then, a host MAY leave a message out of the prompt it builds for a member that the message is hidden
from; a host that does not keeps the member and lays the message out as usual. Every id it lists is a member id
(`chat.invalid`, check `unknown_member`).

## 11. Generation records

### 11.1 Activation history

`activated` on an alternative lists the lore entries its generation admitted, as `"binding/entry"` refs (split at the
first `/`, as in `tests/FORMAT.md`): the generation's **activation history** (MORS Lore §6.4), the entries later
dropped at placement included; `[]` when it admitted none. MORS Lore derives sticky and cooldown timers from the
activation histories of the path, "and nothing is stored outside the chat": so the chat stores them.

- An accepted assistant generation in a chat that references a lorebook MUST record `activated` (`chat.lint`, check
  `activation_missing`, for an alternative whose `origin` is `generated`, `regenerated` or `continued` and which has
  none). An accepted `continue` replaces the history of the alternative it extends.
- Absent: the alternative is not a generation (a greeting, a message someone typed) or was imported without its
  history (`origin: "imported"`, §6.3), and timers do not count it, as in `mors.lore.case`.
- Hidden messages keep their activation history.
- A binding that no lorebook reference has is `chat.lint`, check `unknown_binding`.

Activation records are ids, so they stay in a redacted chat (§13.2).

### 11.2 Generation data

```ts
type Gen = {
  type?: "normal" | "continue" | "regenerate" | "swipe" | "impersonate" | "quiet";
  model?: string;                     // the model that answered, as the provider names it
  api?: string;                       // the kind of API, as the host names it ("openai", "claude", "manual")
  preset?: RefKey;                    // the preset the generation ran
  options?: { [id: string]: unknown };   // the stored selections it ran with, raw
  seed?: string;                      // the generation seed, as in the conformance cases
  started?: DateTime; finished?: DateTime;
  tokens?: { in?: number; out?: number; reasoning?: number; cached?: number;
             counted?: "provider" | "local" };   // who counted: the provider, or the host's own tokenizer
  finish_reason?: string;
  trace?: { turn: string; path?: string };   // the trace turn that recorded it (11.5)
};
```

All of it is informative: no engine behaviour depends on it. `api` is a name, never a URL, a host name or an account.
Full prompts are not part of a chat; they belong in a trace.

### 11.3 Reasoning

```ts
type Reasoning = { text: Text; duration_ms?: number; signature?: string; redacted?: true };
```

`reasoning` holds the model's reasoning for this alternative; `content` holds only the final text. `signature` is the
provider's opaque signature, kept because some providers need it to receive the reasoning back. `redacted: true`
means the provider withheld the reasoning's text (`text` then holds what it gave, often `""`). MORS Preset 0.1 does not
lay reasoning out as history (§6.2). An importer that finds reasoning written into the text in a known markup
(`<think>…</think>`, `<Thoughts>…</Thoughts>`, `<details type="reasoning">…</details>`) moves it into `reasoning` and
reports `import.reasoning_extracted`.

### 11.4 Tool calls

```ts
type ToolCall = { id: string; name: string; arguments: unknown; result?: unknown; error?: Text; text_before?: Text };
```

`tool_calls` lists the alternative's tool calls in call order: `arguments` as the model gave them (a JSON value, or
the text when the provider gives text), `result` as the tool returned it, `error` when the call failed, and
`text_before`, the text the model wrote before this call. The reply with its calls is one message: calls are not
separate messages on the path. `content` holds the final text only. An ordered list of parts (text, call, result,
text) for tool-heavy apps is not part of 0.1 (Planned or deferred).

An importer whose source keeps tool replies as separate messages folds each into the `tool_calls` of the reply it
belongs to, with the result on its call, and keeps what the way back needs in that reply's `native` (Annex A.1 for
SillyTavern before 1.20). It reports `import.tools_folded`.

### 11.5 Traces

A chat's message ids and swipe ids are the ids MORS Trace uses for them (MORS Trace 0.3 §2.9). `gen.trace` names the
trace turn that recorded the generation, by the turn's `id` (MORS Trace 0.3 §2.3), and, inside a bundle, the trace
file's `path`. How a trace refers to a chat's texts (by message id, swipe and the SHA-256 of the text's UTF-8 bytes,
instead of copying them) is left to the next Trace version (Planned or deferred).

## 12. Attachments

```ts
type Attachment = {
  id: string;                         // unique in the document
  kind: "image" | "audio" | "video" | "file";
  mime: string;                       // "image/png"
  name?: Text;                        // the file name for people
  uri: Text;                          // media/<sha256>.<ext>, https:…, or data:…
  sha256?: string;                    // of the file's bytes
  size?: number;                      // bytes
  alt?: Text;                         // a description for people who cannot see or hear it
  generated?: { prompt?: Text; model?: string };   // a generated picture or sound
  extensions?: object; native?: object;
};
```

`attachments` sits on an alternative (a picture the user sent with a message, a generated image of one swipe, a voice
reading of a reply). `uri` is one of:

- `media/<sha256>.<ext>`: a file inside the bundle (§14.3), named by the SHA-256 of its bytes (64 lower-case
  hexadecimal digits) and a lower-case extension. Equal files are stored once.
- an `https:` URL: a file elsewhere. It may disappear; a host that exports a bundle SHOULD fetch it into `media/`.
- a `data:` URI: the file inline. Suitable for small files only.

Text may mention an attachment by its id. An importer replaces another app's media tokens and media members with
attachment records, and keeps what it cannot reach (a file on that app's server, named by a server path) in `native`
for the way back (`import.native_kept`).

## 13. Privacy and sharing

### 13.1 No connection data

Endpoints, API keys, passwords, proxy settings and account identifiers are **forbidden** anywhere in a chat,
`native` and `extensions` included. The reserved member names of MORS Preset §12 apply, at any depth, and are checked
the same way: `api_key`, `apiKey`, `secret_key`, `access_token`, `password`, `proxy`, `proxy_password`,
`reverse_proxy`, `endpoint`, `custom_url`, `api_url`, `base_url` (`chat.invalid`, check `reserved_name`, at the
member's path; values are never checked). Names that someone other than the host chose are not checked: names inside
state values (`state.head`, `state.start.base`, the `value` and `with` of operations, pick maps), inside option
selections (`settings.options`, `gen.options`), and inside the `arguments` and `result` of tool calls, which a model
wrote. Importers MUST drop connection data and report `import.connection_dropped`.

A chat with text holds a story. A tool MUST warn the user before it shares, uploads or attaches a chat whose text is
included.

### 13.2 Redacted chats

A **redacted chat** is a chat without its text, for bug reports and benchmarks: the shape of the chat, its ids, its
state's structure and its records, so that "the mood stopped updating on message 40" can be shown without the story.
It follows MORS Trace 0.3 §3.7:

```ts
type Privacy = { includes_text: boolean; redaction?: { method: "length" | "hmac-sha256"; key_id?: string } };
type Redacted = { $redacted: { length: number; digest?: string } };
```

- A redacted chat has `privacy: {includes_text: false, redaction: …}`. A chat without `privacy`, or with
  `includes_text: true`, holds its text, and has no redaction object anywhere (`chat.invalid`, check `redaction`).
- **Texts become redaction objects**: `content`, `raw`, `title`, `fork.source_name`, the names of members, personas
  and references, the text of reasoning, the `error` and `text_before` of tool calls, the author's note, memory,
  channel texts and card overrides, an attachment's `name`, `uri`, `alt` and `generated.prompt`, and every string inside a recorded value
  (state values, operation values, picks, option selections, tool call arguments and results), with the rules of MORS
  Trace 0.3 §3.7 for values: numbers, booleans and `null` stay, a list keeps its places, a map inside a value is
  redacted whole as the text of its RFC 8785 form. A stored option selection that the redactor knows to be one of the
  option's declared choice values stays, as in a trace.
- `length` is the text's length in UTF-16 code units. With `method: "hmac-sha256"`, `digest` is
  `hmac-sha256:` and the lower-case hex HMAC-SHA256 of the text's UTF-8 bytes under the user's key, and `key_id` is
  REQUIRED and derived as MORS Trace 0.3 §3.7 derives it, so a chat and a trace redacted under one key compare. The
  key never appears in the chat. The published test key of MORS Trace 0.3 is for examples only (`chat.lint`, check
  `test_key`).
- **What stays**: ids (chat, message, swipe, member, attachment and reference keys), roles, speakers, flags
  (`greeting`, `hidden`, `edited`), `active` and the number of swipes, `origin`, times, generation data except
  `gen.options` values that are texts, `activated`, references' `kind`, `id`, `version`, `binding`, `rank` and
  `scope`, operation names and variable paths, pick keys, attachments' `id`, `kind`, `mime` and `size`.
- **What goes**: `native` and `extensions` (they may hold text the redactor does not recognise), `reasoning.signature`,
  the `sha256` of references and attachments (a plain hash links a known file to the chat), and `path` members.
- **A bug report** is a redacted chat with HMAC digests or lengths and no attachments. What still leaks, as for a
  trace (MORS Trace 0.3 §3.7): the ids that hosts and authors choose, times, numbers and booleans in state, lengths,
  model names, the shape of the story. A tool SHOULD say so before a report is sent.

## 14. Branches and bundles

### 14.1 One document, one path

A document holds one path. There is no list of off-path messages inside a document: a **branch** is a document of its
own. Exporting a story with all its branches is a bundle (§14.3).

### 14.2 Branches

```ts
type Fork = {
  chat?: string;          // the source chat's id; REQUIRED unless `source_name` is given
  message?: string;       // the last copied message; absent only in an imported branch (below)
  swipe?: number;         // the swipe of that message the branch followed
  source_name?: Text;     // imports: the name by which the source app names the source chat
};
```

A branch document:

- has its own chat `id`;
- holds the **shared beginning as a copy**: the source chat's messages up to and including the fork message, in order,
  with **the same message ids** (and swipe ids), each with all its swipes and records;
- names in `fork` the chat it continues (`chat`, the source chat's id), the message it continues from (`message`, the
  id of the last copied message, which MUST be a message of the branch: `chat.invalid`, check `fork`), and, when that
  message has more than one swipe, the swipe it continued from (`swipe`, an index of that message's swipes);
- continues with its own messages, whose ids SHOULD NOT occur in the source chat.

A branch is self-contained: its state is derived from its own messages and their commits (MORS State draft §8.1: a
fork starts from the state at the fork point), and it reads correctly without its source. After the fork the copies
may change in the branch (an edit, another swipe chosen); `fork.swipe` records the swipe the branch followed when it
was made. `fork.chat` is an id, never a file name; a link by file name breaks when a file is renamed or imported. A
`fork` whose `chat` is the document's own id is invalid. A reader that finds an invalid `fork` reads the document as
if it had none.

**Imported branches.** Some apps name a branch's source by its file name and do not record where the branch forked
(SillyTavern, Annex A.1). For such a branch, `fork.message` is optional:

- An importer that does not have the source chat writes `source_name`, the name by which the source app names the
  source chat (for SillyTavern, its file name without `.jsonl`), leaves `message` and `swipe` out, writes `chat` only
  when it knows the source chat's id, and reports `import.fork_by_name`.
- Given the source chat, the importer finds the fork point and writes `chat`, `message` and, when that message has
  more than one swipe, `swipe`; it keeps `source_name`, which the way back to the source app uses.

`source_name` is informative: a reader never resolves a fork by it, and a user may convert the branch again with the
source chat it names. A branch without `message` is self-contained as every branch is; only the end of its shared
beginning is not named. In the schema, a `fork` has `chat` or `source_name`, `message` needs `chat`, and `swipe` needs
`message`.

### 14.3 Bundles

A **bundle** is a ZIP archive (`<name>.mors-chat.zip`) that carries a chat with what it needs:

- `chat.mors.jsonl` at the root: the main chat;
- `branches/<name>.mors.jsonl`: branch documents, one file each, each with a `fork` that names the main chat or
  another chat of the bundle;
- `media/<sha256>.<ext>`: the files that attachments name (§12);
- optionally the documents the chat references, each at the `path` its reference names (`cards/mara.json`,
  `presets/lantern.json`, `lore/harbor-town.json`), and traces that `gen.trace` names.

Paths are relative to the root, use `/`, and consist of segments of ASCII letters, digits, `_`, `.` and `-` that do not
start with `.` (so no `..`), with no leading `/` and no `\` (`chat.invalid`, check `ref_path`). A `path` member is
allowed only in a chat inside a bundle. Entries are stored or deflated, unencrypted. A reader of a bundle finds the
main chat at `chat.mors.jsonl` and the branches by listing `branches/`; it does not need a manifest. "Every chat with
this character" is a ZIP of bundles or of chat files; MORS adds no format for it.

### 14.4 Importing chats from other apps

An importer returns an **import report**: a list of diagnostics `{code, level, source?, data?}`, where `source` names
the place in the source file (`{line, pointer}` for a JSON Lines source, the line 1-based and the pointer into that
line's object; `{pointer}` for a JSON source). The report goes to the user, not into the chat.

| Code | Level | When | `data` |
|---|---|---|---|
| `import.ids_generated` | info | the importer made ids the source does not have | `kind`: `chat`, `message`, `swipe`, `member`; `count` |
| `import.hidden_mapped` | info | a source flag that means more than one thing was read as `hidden` | — |
| `import.fork_by_name` | warning | the source names the chat it continues by a file name, not an id: `fork.source_name` holds it, and `fork.message` only when the importer had the source chat (§14.2) | `name` |
| `import.ref_unresolved` | info | a document the chat uses is named in the source only by a name or a local file name; the reference is name-only | `kind`, `name` |
| `import.timestamp_assumed` | info | a time without an offset was read as UTC, or a time in another form was converted | `from` |
| `import.swipe_clamped` | warning | the source's active index was out of range and was clamped | `from`, `to` |
| `import.dropped` | warning | a source value is carried nowhere in the chat, not even in `native` | — |
| `import.connection_dropped` | info | connection data was dropped (§13.1) | — |
| `import.native_kept` | info | source values kept only in `native`: other apps do not read them; the way back restores them | — |
| `import.members_inferred` | info | the members were inferred from the messages (the source keeps its roster elsewhere) | — |
| `import.reasoning_extracted` | info | reasoning markup was moved from the text into `reasoning` (§11.3) | — |
| `import.path_chosen` | warning | the source is a tree without a recorded active leaf; the importer chose the path | — |
| `import.tools_folded` | info | tool replies that the source keeps as separate messages were folded into the reply they belong to (§11.4) | `count` |

**Everything an importer does not map goes to `native`** under the source's key, on the level where it was found (the
header, the message, the swipe, the attachment), so that the way back to the source app is lossless (§15). **Every
alternative it imports has `origin: "imported"`** (§6.3), unless the source carries the MORS origin (Annex A.4).
Annex A gives the mapping for SillyTavern.

**Tree-shaped sources** (exports that keep every alternative as a node with a parent): the path from the root to the
shown leaf becomes the main document. Of the siblings of a node on that path, those without descendants become swipes
of its message (the node on the path is the active one); a sibling with descendants starts a branch, and every other
leaf's path becomes a separate document with a `fork` (in a bundle), or is dropped with `import.dropped` naming its
source path. Node ids become message and swipe ids. A source that records no shown leaf takes the most recently
created one, with `import.path_chosen`.

## 15. `extensions` and `native`

- **`extensions`** holds data of one vendor, keyed `"<vendor>.<name>"` (lower case). Readers MUST preserve extensions
  they do not know on re-export.
- **`native`** holds data for the way back to one engine, keyed `"<engine>@<version>"` (`"sillytavern@1.20.1"`). It
  is informative ([decision 0001](../../../decisions/0001-portable-and-native.md)): no MORS behaviour depends on it. A
  host that exports to that engine reads it; others keep it.

Both are allowed on the header, on each message, on each swipe and on each attachment, and nowhere else. Both are
checked for connection data (§13.1).

## 16. Validation and diagnostics

| Code | Level | When | Normative `data` |
|---|---|---|---|
| `chat.invalid` | error | a rule of this specification is broken | `check` |
| `chat.lint` | warning | a finding that leaves the document valid | `check` |
| `chat.ref_unresolved` | warning | a reader cannot find a referenced document (§7.3) | `key` |
| `import.*` | info, warning | an importer's report (§14.4) | as §14.4 says |
| `state.*`, `capture.error` | — | from replaying commits (MORS Preset §14; MORS State draft §14) | as those say |

`check` of `chat.invalid`:

- `jsonl`: a JSON Lines rule of §3.1 (a line that is not one JSON object, a blank line, a header that is not line 1 or
  that has `messages`);
- `schema`: the header, a message or the JSON equivalent fails the schema;
- `duplicate_id`: a message id, a swipe id or an attachment id that occurs twice (§4.2), or a member id that occurs
  twice (§10.1);
- `active_range`: `active` is not an index of `swipes` (§6.1);
- `fork`: `fork.message` is not a message of the document, `fork.swipe` is not an index of its swipes, or `fork.chat`
  is the document's own id (§14.2);
- `unknown_ref`: a member's `ref`, a persona's `ref` or `gen.preset` names no reference, or one of another kind (§7.3);
- `unknown_message`: `settings.context_start` names no message (§8);
- `duplicate_binding`: two lorebook references share a binding (§7.1);
- `ref_path`: a `path` that is not a bundle path (§14.3);
- `unknown_member`: an assistant message without a speaker, a speaker that is neither a member id nor `"user"`, a user
  message whose speaker is not `"user"`, a swipe speaker that is not a member id, or a `hidden_from` id that is not a
  member id (§5.3, §10.3);
- `greeting`: a greeting after a message that is not one, a greeting whose role is not `assistant` or `narrator`, or a
  greeting alternative with `activated` (§5.4);
- `reserved_name`: a reserved connection name (§13.1);
- `redaction`: a redaction object in a chat with text, a plain text where a redacted chat needs a redaction object, or
  `native`, `extensions`, `reasoning.signature`, a `sha256` or a `path` in a redacted chat (§13.2).

`check` of `chat.lint`: `bom`, `crlf` (§3.1), `activation_missing`, `unknown_binding` (§11.1), `test_key` (§13.2).

**What a reader does.** A reader MUST refuse a document with a `jsonl`, `schema`, `duplicate_id` or `active_range`
finding: it cannot read such a path reliably. For every other check it loads the document and works around the member
at fault: an invalid `fork` reads as absent; a reference key that names nothing, as a name-only reference; an unknown
speaker, as an unnamed one; an unknown swipe speaker, as absent (the message's speaker applies); an invalid
`context_start` or `hidden_from`, as absent; a reserved name is reported, and a
tool MUST NOT share the file until it is removed. Diagnostics carry a `path` (a JSON pointer, §3.2) and, for a JSON
Lines file, MAY carry the line number. Conformance compares `code`, `level`, `path` and the normative `data` members.

## 17. Conformance

- **A writer** conforms when every document it writes passes every check of §16 without a `chat.invalid` finding, it
  writes the records it has (commits, manual commits, activation histories, raw text while continuable) where §6, §9
  and §11 say, and it keeps `extensions` and the `native` data of other engines it read.
- **A reader** conforms when it reads both forms (§3), refuses what §16 says, keeps every member it does not
  implement on re-export, and builds MORS engine inputs as §5, §8, §9 and §11 say.
- **An importer** conforms when its output is a conforming document, it returns the import report of §14.4, it drops
  connection data, it keeps what it does not map in `native`, and it marks the alternatives it imports with
  `origin: "imported"`.

A host states what it implements, for example "MORS Chat 0.1: reader and writer; SillyTavern importer". Conformance
cases follow the formats of [`tests/FORMAT.md`](../../../tests/FORMAT.md) ([decision
0007](../../../decisions/0007-conformance-formats.md)); the first ones are round trips (SillyTavern → MORS →
SillyTavern on synthetic chats) and the static checks of §16. A `mors.preset.case` history is a chat's path in the
JSON equivalent's message shape, with `kind: "greeting"` for `greeting: true`.

## Annex A. SillyTavern chat files (informative)

SillyTavern 1.20.1 keeps one JSON Lines file per chat: line 1 a header `{chat_metadata, user_name, character_name}`,
then one message per line. The mapping below is what an importer does and what the way back undoes; the converter in
[`tools/checker`](../../../tools/checker/) implements it (`mors-convert chat.jsonl`, `mors-convert chat.mors.jsonl --to
sillytavern`). "native" is `native["sillytavern@1.20.1"]` on the same level. The rule for every member: what MORS
represents exactly moves to MORS members; what MORS represents only in part moves there **and** stays in native; the
rest stays in native.

### A.1 SillyTavern → MORS

**Header line.**

| SillyTavern | MORS | Notes |
|---|---|---|
| `chat_metadata.integrity` | `id` | a UUID per file (branches get a new one); without it the importer makes an id from the file name (`import.ids_generated`), and the way back writes that id as `integrity`, as SillyTavern itself does on its next save, so the chat keeps its id when its file is renamed |
| `chat_metadata.main_chat` | `fork.source_name`; with the source chat, also `fork.chat`, `fork.message`, `fork.swipe` | a file name, not an id (`import.fork_by_name`). The fork point is not in the branch file: with the source chat at hand, the importer finds the message whose `extra.branches` (or `extra.bookmark_link`) names the branch, else the last message the two files share, and writes `fork` with the source's id; without it, `fork` holds only `source_name` (§14.2) |
| `note_prompt`, `note_depth`, `note_position`, `note_role`, `note_interval` | `settings.author_note`: `text`, `depth`, `position` (0 `after_character`, 1 `at_depth`, 2 `prompt_top`), `role` (0 `system`, 1 `user`, 2 `assistant`), `interval` | `note_interval: 0` turns the note off: `author_note: null`, and the `note_*` members stay in native |
| `world_info` | a lorebook reference `{binding: "chat", scope: "chat", name}` | the chat lorebook's name; its content is not in the file (`import.ref_unresolved`) |
| `persona` | `settings.persona` | the persona lock is an avatar file name; the name comes from the user messages when they agree; the member stays in native (`import.ref_unresolved`) |
| `scenario`, `mes_example`, `system_prompt` | `settings.card` | per-chat card overrides |
| `mors_state` | `state`, and the commits on the alternatives | a `mors.state` document (MORS State draft §12.4), read as its §12.3 says: its `log` when the counts and hashes match, else its `head` as the start's `base` |
| `mors` | the header members it holds | a MORS chat that went through SillyTavern (A.4) |
| `tainted`, `variables`, `timedWorldInfo`, `attachments` (Data Bank), `chat_id_hash`, `lastInContextMessageId`, `pick_reroll_seed`, `script_injects`, `quickReply`, `custom_background`, `chat_backgrounds`, `narrator_name`, `cfg_*`, any other member | native (`import.native_kept`) | `variables` are SillyTavern's chat variables, not MORS state; MORS derives lore timers from `activated` |
| `user_name`, `character_name` | native | deprecated; always `"unused"` |
| connection names (§13.1), at any depth | dropped (`import.connection_dropped`) | |

**Message lines.**

| SillyTavern | MORS | Notes |
|---|---|---|
| the line's position k (0-based, header not counted) | `id`: `"st-<k>"` | SillyTavern has no message ids (`import.ids_generated`); a branch file and its source give the shared messages the same ids |
| `is_user: true` | `role: "user"`, `speaker: "user"`, `persona.name` from `name` | |
| `is_system`, `extra.type` | `extra.type: "narrator"`: `role: "narrator"`, hidden when `is_system`; `is_system` with another `extra.type`: `role: "system"`, `hidden: true`; `is_system` with `extra.tool_invocations`: a tool reply, folded into the reply after it (below); `is_system` on any other message: its role, with `hidden: true` (`import.hidden_mapped`) | the flag means both "hidden from the prompt" and "SillyTavern's own note" |
| `name`, `original_avatar` | assistant: `speaker`, the member it names; members from `original_avatar` (group chats), else one member named after the replies | group rosters live in another file (`import.members_inferred`); `name` stays in native when it differs from the member's or persona's name. SillyTavern keeps one name per line: a group swipe regenerates the line's member, and a swipe forced to another member keeps the line's name. So the swipes of a line share its speaker, and a swipe has a `speaker` of its own only from its `mors` record (A.4) |
| `mes` | `content` of the active alternative | `mes` wins over a stale `swipes[swipe_id]`, which stays in native |
| `send_date` | `created` | ISO 8601 with an offset is kept as is; Unix milliseconds become UTC; ISO without an offset and the legacy forms are read as SillyTavern reads them, as UTC (`import.timestamp_assumed`); the original stays in native when it differs |
| `gen_started`, `gen_finished` | `gen.started`, `gen.finished` | as `send_date` |
| `swipes`, `swipe_id`, `swipe_info[i]` (`send_date`, `gen_started`, `gen_finished`, `extra`) | `swipes[i]` (`content`, `created`, `gen`, and the members from `extra`), `active` | an out-of-range `swipe_id` is clamped (`import.swipe_clamped`); the active swipe's data comes from the line's top level, of which SillyTavern keeps a copy in `swipe_info` |
| `extra.api`, `extra.model` | `gen.api`, `gen.model` | `api` names a kind of API, not an endpoint |
| `extra.token_count` | assistant: `gen.tokens.out` with `counted: "local"`; others: native | SillyTavern counts the stored text with a local tokenizer |
| `extra.reasoning`, `extra.reasoning_duration`, `extra.reasoning_signature` | `reasoning`: `text`, `duration_ms`, `signature` | an empty `reasoning` makes none, and the empty members stay in native; `reasoning_type` and `reasoning_display_text` stay in native |
| `extra.swipe_tool_calls` | `tool_calls`: one per invocation, `arguments` from `parameters`, `result`, `error`, and the segment's `text` as `text_before` of its first call | SillyTavern 1.20 keeps a reply's tool calls on the reply; its objects also stay in native |
| `extra.media`, `extra.image`, `extra.file`, `extra.files` | `attachments` for `https:` and `data:` addresses | files on the SillyTavern server are named by server paths and stay in native (`import.native_kept`) |
| the first messages, before the first user message, that are not generations | `greeting: true`, `greeting_index` = the swipe's index | SillyTavern makes the first message's swipes from the card's first message and alternate greetings |
| (every alternative) | `origin: "imported"` | SillyTavern records neither how an alternative came about nor which lore it saw (§6.3) |
| `mors`, `extra.mors` | the message and alternative members they hold | a MORS chat that went through SillyTavern (A.4) |
| `extra.display_text`, `extra.bias`, `extra.memory`, `extra.bookmark_link`, `extra.branches`, `extra.isSmallSys`, `extra.swipeable`, `extra.gen_id`, `title`, `force_avatar`, unknown members (extensions' per-message data) | native | the way back restores them |

**Tool replies before 1.20.** SillyTavern before 1.20 wrote a reply's tool calls as a line of their own: `is_system:
true`, `extra.isSmallSys`, and `extra.tool_invocations` with each call's result, saved after the model asked for the
tools (its text, if any, already saved as a message, an empty one deleted) and before the reply that was generated
with the results. The importer folds such a line, or a run of them, into the **assistant reply that follows**, the
reply the results were for:

- each invocation becomes a tool call (`id`, `name`, `arguments` from `parameters`, `result`, `error`), and the calls,
  in file order, go at the start of the `tool_calls` of every alternative of that reply, since each of its swipes was
  generated with them;
- the folded lines, as they were, go in the reply's message-level native as `tool_lines`, and the way back writes them
  before the reply's line, so SillyTavern → MORS → SillyTavern gives back every line;
- a folded line has no message of its own; the messages after it keep their ids by position (`st-<k>`);
- a tool reply that no assistant reply follows (the chat ends, or a user message comes next) stays where it is, as a
  hidden `system` message with its `tool_calls`.

The importer reports `import.tools_folded`. SillyTavern 1.20 and later keep the calls on the reply
(`extra.swipe_tool_calls`), which maps directly.

### A.2 MORS → SillyTavern

- The header becomes `chat_metadata` with `integrity` (the chat id), the author's note members, `world_info` (the
  name of the lorebook reference with scope `chat`), the card overrides, `tainted` once a user message exists, and
  `main_chat` from `fork.source_name`, else from `fork.chat` (an id, which SillyTavern reads as a file name). State
  rides as `chat_metadata.mors_state`, a `mors.state` document with its `log` (MORS State draft §12.4).
- Each message becomes a line. `hidden` and `system` become `is_system: true` (a hidden system message gets
  `extra.type: "comment"`); a `system` message that is not hidden becomes a narrator message (`extra.type:
  "narrator"`), the only kind of system message SillyTavern sends to the model; `narrator` keeps `extra.type:
  "narrator"`.
- Swipes become `swipes`, `swipe_id` and `swipe_info`, with the active swipe also at the top level, as SillyTavern
  keeps it. The line's `name` is the name of the speaker of the active alternative (§5.3), since SillyTavern shows one
  name per line.
- Tool calls become `extra.swipe_tool_calls`, SillyTavern 1.20's form, on any role; tool replies folded on import are
  written back from `tool_lines`, before their reply.
- `native["sillytavern@1.20.1"]` is restored on each level, so SillyTavern → MORS → SillyTavern gives back every member
  of every line.
- What SillyTavern has no field for rides in `mors` members (A.4), so MORS → SillyTavern → MORS gives back every
  MORS member: message and swipe ids, references, members, settings beyond the note and the card overrides, activation
  histories, attachments, generation data, `origin`, `edited`, `raw`, swipe speakers, `hidden_from`, the fork, and the
  commits of a chat without `state`. SillyTavern keeps these but does not use them (reported by the converter as
  `export.mors_carried`): its lore timers start over, files inside a bundle do not show, and a branch is found by file
  name.

### A.3 The import report

The converter reports the codes of §14.4 as conversion notes, each with the source places it concerns (`line 4
extra.media`). For a SillyTavern chat they are, typically: `import.ids_generated` (always), `import.native_kept`
(always: `integrity` aside, `chat_metadata` is SillyTavern's), `import.hidden_mapped`, `import.members_inferred`
(group chats), `import.ref_unresolved` (a chat lorebook, a persona lock), `import.timestamp_assumed` (old files),
`import.swipe_clamped`, `import.fork_by_name` (branches and checkpoints), `import.tools_folded` (tool replies before
1.20), and `import.connection_dropped`.

### A.4 Carrying MORS members through SillyTavern

SillyTavern keeps members it does not know: in `chat_metadata`, on a message line, and in `extra`, which it copies
along with each swipe (`swipe_info[i].extra`). A MORS chat exported to SillyTavern carries what SillyTavern has no
field for in a member `mors` on each level, as MORS State carries its records in `mors_state` (MORS State draft
§12.4):

| Where | Holds |
|---|---|
| `chat_metadata.mors` | members of the header, with `id` always: the chat it was written for |
| `mors` on a message line | members of the message: `id`, `role`, `speaker`, `persona`, `greeting`, `hidden`, `hidden_from`, and, for a message with swipes, its `extensions` and `native` |
| `extra.mors` of an alternative: the line's `extra` for a message without swipes and for the active swipe, `swipe_info[i].extra` for swipe `i` | members of the alternative, and `swipe`: the index of the swipe it was written for (0 for a message without swipes) |

- **What a record holds.** Only the members whose MORS value differs from what A.1 reads from the line without its
  records, each with its whole MORS value; `null` stands for a member that is absent in MORS (no member of these
  levels takes `null` as a value). A chat that came from SillyTavern and goes back unchanged needs no record, so
  SillyTavern → MORS → SillyTavern still gives back every line as it was. The state keeps riding in `mors_state`;
  commits and manual commits go in records only when the chat has no `state`. On the header, a record holds `id`
  whenever it holds anything, and a chat that did not come from SillyTavern keeps its `title` there, because
  SillyTavern renames a chat file it imports (`<character> - <date> imported`). A fork that names its source by
  `source_name` came from SillyTavern's own link and stays out of the record: given the source chat, an importer finds
  its point again (§14.2).
- **Reading.** An importer reads the lines as A.1 says, then replaces each member that a record holds with the
  record's value, or removes it for `null`, on the header, the message and the alternative. It applies an
  alternative's record only when its `swipe` is that alternative's index: a new swipe made in SillyTavern starts with
  a copy of the active swipe's `extra`, record included, which was written for another swipe. A branch or a
  checkpoint that SillyTavern makes gets a new `integrity` and a copy of its chat's metadata, record included: when
  the header's record names another chat than `integrity`, the importer applies only what a branch shares with its
  chat (`$schema`, `refs`, `members`, `settings`, `privacy`, `extensions`), and takes the branch's id, title, times
  and fork from the branch file. Members that are not members of their level are ignored.
- **What SillyTavern does with them.** Nothing: it neither reads nor updates the records. A message edited there keeps
  the records it had; a message added there has none (it gets an id from its place, with a suffix when a record
  already gave that id to another message); a chat renamed there comes back with its MORS title; and a branch made
  there copies the records of the messages it shares, so those keep their MORS ids, as §14.2 asks.

## Planned or deferred (informative)

Questions of the first draft that the editors left for a later version, each to be taken up when a second app needs
it:

1. **An ordered list of parts** (text, call, result, text) for replies that interleave text and tool calls, in Chat
   0.2 if a second app asks (C-Q7); until then `text_before` orders text and calls within one reply (§11.4).
2. **Edit history**: the texts of an alternative before its edits, defined when a second app keeps them (C-Q8); until
   then a host keeps them in `extensions` (§6.3).
3. **Lore settings as inputs**: bindings left out, budgets and per-entry switches become engine inputs in MORS Lore
   0.2 (C-Q10); in Chat 0.1 they are host hints (§8).
4. **The trace pool**: a trace that names a chat's texts by message id, swipe and hash instead of copying them, in the
   next Trace version (C-Q11).
5. **User members**: several users in one chat, each a member, when a multi-user app needs them (C-Q6).

## Open questions

- ~~**C-Q1. Group greetings and the state order.**~~ **Decided (2026-12-25): every opening greeting replays first.**
  The commits of all the greetings that open a chat, one per member that greets, replay in path order before the
  chat's start-state manual commits, not only the first message's (MORS State draft §8.1 step 3, changed to say so;
  §5.4 here).
- ~~**C-Q2. Speakers per swipe.**~~ **Decided (2026-12-25): a swipe may name its own speaker.** `speaker` stays on the
  message as the default; a swipe made by a group regenerate that picked another member carries that member in its
  own optional `speaker` (§5.3, §10.2). SillyTavern keeps one name per line, so the swipe speaker rides through it in
  the swipe's `mors` record (Annex A.4).
- **C-Q3. An id for character cards.** Open until MORS defines card ids. Until then a chat keeps the SHA-256 of the
  RFC 8785 form of the card version it was played with (§7.2) and the card's name; an edit to the card changes the
  hash, and a reader that finds no card with that hash may fall back to the name (§7.3). Where a card's id lives, and
  how a chat follows a card from one version to the next, wait for that definition.
- ~~**C-Q4. The fork point of imported branches.**~~ **Decided (2026-12-25): optional for imports.** An imported branch
  whose source app does not record the fork point names its source in `fork.source_name` and leaves `fork.message`
  out, with `import.fork_by_name` in the import report; given the source chat, the importer fills `fork.chat`,
  `fork.message` and `fork.swipe` (§14.2, Annex A.1).
- ~~**C-Q5. Per-member visibility.**~~ **Decided for 0.1 (2026-12-25), to be refined by MORS Agents:** a host MAY
  leave a message out of the prompt it builds for a member that the message is hidden from (§10.3).
- ~~**C-Q6. Several users.**~~ **Decided (2026-12-25): enough for 0.1.** User messages have the speaker `"user"` and a
  persona per message; user members wait for a multi-user app (§5.3, Planned or deferred).
- ~~**C-Q7. Interleaved tool calls.**~~ **Decided (2026-12-25): deferred.** An ordered list of parts waits for 0.2, if
  a second app asks (Planned or deferred).
- ~~**C-Q8. Edit history.**~~ **Decided (2026-12-25): deferred.** Previous texts stay in `extensions` until a second
  app keeps them (§6.3, Planned or deferred).
- ~~**C-Q9. Carrying MORS members through SillyTavern.**~~ **Decided (2026-12-25): yes.** A MORS chat exported to
  SillyTavern carries what SillyTavern has no field for in `mors` members, in `chat_metadata`, on each message line
  and in each swipe's `extra`, and an importer reads them back, so MORS → SillyTavern → MORS keeps every MORS member
  (Annex A.4).
- ~~**C-Q10. Settings as hints.**~~ **Decided (2026-12-25): inputs in MORS Lore 0.2.** Lore exclusions, budgets and
  per-entry switches stay hints in Chat 0.1 (§8, Planned or deferred).
- ~~**C-Q11. The trace pool.**~~ **Decided (2026-12-25): for the next Trace version** (§11.5, Planned or deferred).
- ~~**C-Q12. Media type and file names.**~~ **Decided (2026-12-25): the working names stay.** `.mors.jsonl`,
  `.mors-chat.zip`, `.mors-chat.json` and `application/jsonl`; no media type is registered in 0.1 (§3.3).
- ~~**C-Q13. `origin: "imported"`.**~~ **Decided (2026-12-25): yes.** Importers set `origin: "imported"` on every
  alternative they import, so a host knows it has no activation history (§6.3, §14.4); the SillyTavern importer does,
  and the way back to SillyTavern is unchanged.
- ~~**C-Q14. Tool replies as separate messages.**~~ **Decided (2026-12-25): fold.** SillyTavern's tool replies before
  1.20 fold into the `tool_calls` of the reply they belong to, the one after them, with the result on each call; the
  lines themselves stay in that reply's native for the way back (§11.4, Annex A.1).

## Changelog

- **2026-12-28, manual commits with a scope** (MORS State S-Q20). A manual commit records its `scope`, `message` or
  `swipe`; a message with swipes keeps its commits of scope `message` in its own `manual` (9.1, schema).
- **2026-12-25, second pass.** The editors' answers to the first draft's questions
  ([decision 0010](../../../decisions/0010-chat-module.md)). Every greeting that opens a chat replays before the
  start-state manual commits, as MORS State now says (C-Q1). A swipe may carry its own `speaker` (C-Q2). An imported
  branch may lack `fork.message` and name its source in `fork.source_name` (C-Q4). A host MAY leave a message out of
  the prompt of a member it is hidden from (C-Q5). A MORS chat exported to SillyTavern carries what SillyTavern lacks in
  `mors` members, and comes back whole (C-Q9, Annex A.4). Importers mark what they import `origin: "imported"`
  (C-Q13). SillyTavern's tool replies before 1.20 fold into their reply (C-Q14), reported as `import.tools_folded`.
  The working file names stay (C-Q12); several users, an ordered list of parts, edit history, lore settings as inputs
  and the trace pool move to "Planned or deferred" (C-Q6, C-Q7, C-Q8, C-Q10, C-Q11). C-Q3 stays open until MORS
  defines card ids.
- **2026-12-25, first draft.** Written from the editors' nineteen decisions of 2026-12-25
  ([decision 0010](../../../decisions/0010-chat-module.md)), after a survey of how thirteen apps and exports store
  chats.
