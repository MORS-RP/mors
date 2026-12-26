# MORS Lore 0.2 — draft

Part of **MORS — Measurable Open Roleplay Standard**.

Status: **first draft**, 2026-12-26. Not for implementation commitments yet. MORS Lore 0.2 is
[MORS Lore 0.1](../0.1/spec.md) revision 10 with two additions: it hosts [MORS State 0.1](../../state/0.1/spec.md)
for lorebooks, as State §15.2 describes and State §17.2 lists (declarations and captures in `book.state`, conditions
on books, groups and entries, entry effects, and `timing.max_activations`, which needs no State), and it takes what a
chat says about its lore (books left out, the budget, entries switched on or off) as inputs of the run, as decided
with the MORS Chat 0.1 draft (its question C-Q10). MORS Lore 0.1 stays as published, and a 0.1 book keeps its meaning
(3.3). The section numbers are those of 0.1; new subsections come at the end of their sections (3.3, 6.10–6.12), and
section 9 now points to MORS State. The changelog at the end lists every change.
Machine-readable schema: [`schemas/lore/0.2/schema.json`](../../../schemas/lore/0.2/schema.json), which reuses the
`$defs` of [`schemas/state/0.1/schema.json`](../../../schemas/state/0.1/schema.json) for what State declares.
Companion documents: [MORS State 0.1](../../state/0.1/spec.md) (the state a book declares, reads and writes; its
§15.2 describes this host), [MORS Logic 0.1](../../logic/0.1/spec.md) (the language of conditions, portable patterns
and `matches()`, the SplitMix64 mixing function), [MORS Preset 0.1](../../preset/0.1/spec.md) (places the slots,
defines name substitution, holds the snapshot an assembly starts from), [MORS Trace 0.2](../../trace/0.2/spec.md)
(records every decision this algorithm makes), and the [MORS Trace 0.3](../../trace/0.3/spec.md) draft (6.9).

Key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.

---

## 1. Goals and non-goals

Goals:

1. **One file that every engine can read**, from keyword engines (SillyTavern, Risu, Chub, Wyvern, Agnai, Marinara
   Engine, Lumiverse) to scripted ones (JanitorAI) and retrieval-only ones (Saucepan). Each reads as much as it
   supports.
2. **Defined behaviour, not just defined fields.** V2/V3 standardised the field names and left matching and
   insertion "up to the application". Lore specifies the activation algorithm, so two conforming engines given the
   same inputs (section 6) activate the same entries in the same order.
3. **Losses are explicit.** A consumer declares what it implements; anything beyond that is preserved but not
   executed, and the consumer says so. An entry is never activated by ignoring a condition the consumer can't
   evaluate (4.2).
4. **Superset of Character Card V2/V3 lorebooks.** Every V2/V3 `character_book` converts to Lore without loss of
   behaviour that V2/V3 actually define.
5. **Conformance tests are part of the standard** (section 8).

Non-goals for 0.2:

- Defining story state. A book declares, reads and writes state as [MORS State](../../state/0.1/spec.md) defines it
  (section 9); Lore says only when a book's conditions are read (6.11) and when its effects are staged (6.12). Timed
  effects and activation limits are derived from the chat's activation history (6.4), not stored.
- Prompt assembly. Where a slot sits in the final prompt is decided by the preset ([MORS
  Preset](../../preset/0.1/spec.md)); Lore only names the slots (section 5).
- Executable code inside a lorebook ([decision 0002](../../../decisions/0002-no-executable-code.md)).

## 2. Design decisions (and why)

| # | Decision | Reason |
|---|---|---|
| D1 | **Two layers: Lore and Activation.** An entry is lore (content and metadata); how it gets selected lives in a separate `activation` object. | Saucepan separates lore from rules, JanitorAI mixes them into code, and ST/V2 mix them into fields. Splitting the two lets a retrieval-only engine take the Lore layer and honestly ignore the rest. |
| D2 | **No control syntax inside `content`.** V3 `@@decorators` convert to structured fields on import. Lore text is data: the only processing is name substitution (Preset §6.4). | If an engine doesn't know a decorator, `@@depth 4` ends up in the prompt verbatim. ST supports 2 of ~20 V3 decorators. |
| D3 | **`order` and `priority` are separate and have fixed directions.** `order`: lower is placed earlier. `priority`: higher survives budget cuts. | V2 already separates them, but with the opposite word sense ("lower priority value = discarded first"), and V3 lets budget fall back to `insertion_order` when `priority` is absent. ST has no priority and cuts by order. JanitorAI's own docs give opposite directions for "priority" in two articles. |
| D4 | **Probability is a number in [0, 1].** | ST uses 0–100, JAI Advanced uses 0–1 or "40%", and a real exporter passes 0.4 into ST's 0–100 field. |
| D5 | **Every entry has a stable string `id`; identity across books is (binding, id).** | ST keys entries by uid in an object, V2 uses an array with an optional numeric id, and Risu ids are optional strings. Two books can both contain an entry `mill`. |
| D6 | **Explicit chaining (`emits` tags) alongside text recursion.** | JAI Advanced's tag triggers are deterministic and debuggable; ST-style recursion ("a key appears in another entry's text") is kept for compatibility. |
| D7 | **Matching is Unicode-aware and specified.** | JAI Advanced normalises text to `[a-z0-9 ]`, which silently drops Cyrillic and CJK. Whole-word matching is undefined for languages without spaces. |
| D8 | **Vendor data survives.** Vendor data goes to namespaced `extensions` (`"x-st"`, `"x-risu"`, …) and MUST be round-tripped; members this spec doesn't define are not allowed (3). | Same rule as V2 `extensions`, which the ecosystem already follows. |
| D9 | **Profiles describe what an engine implements;** an engine never activates an entry by skipping a condition it doesn't implement. | No engine implements everything (ST: 2 of ~20 V3 decorators; JAI: no depth/roles; Saucepan: no keys). A Keyword engine that ignored `probability: 0` would turn "never" into "always". |
| D10 | **`portable` rules are normative; engine behaviour is annexed** ([decision 0001](../../../decisions/0001-portable-and-native.md)). | Engines disagree on details (budget overflow, probability vs groups, word boundaries). The portable rules are tested; `native:<engine>@<version>` annexes describe an engine for comparison and migration. |
| D11 | **Retrieval is evidence, not a trigger.** | Similarity search is non-deterministic and engine-specific. Lore lets an entry accept retrieval evidence; conformance cases supply the evidence as input; live retrievers are evaluated in the benchmark. |
| D12 | **Randomness is addressed, not sequenced.** Each roll is a function of the seed and the roll's address (6.7). | Results then don't depend on the order in which books or candidates are visited. |
| D13 | **Conditions read state, never text.** `book.when`, a group's `when` and `activation.when` are MORS Logic expressions over the chat's state (MORS State), read once per run on the snapshot before the turn's writes; a falsy one stops an entry at eligibility, on every route (6.11). | Marinara Engine, Saucepan and Talemate gate lore on story state. Written as a condition rather than as `{{if}}` inside the content, the gate is a decision a trace shows, and the entry costs no budget when it is closed. Reading the snapshot, never staged writes or message text, keeps activation deterministic and text inert ([decision 0002](../../../decisions/0002-no-executable-code.md)). |
| D14 | **Effects are State operations, committed with the reply.** An admitted entry's `effects` are staged into the reply's lore part (6.12). | Lore that reveals a secret or counts a visit changes state as every other writer does: per swipe, replayed, undone with the reply (MORS State §7). |
| D15 | **Activation limits are derived, like timers.** `timing.max_activations` counts the entry in the path's activation history (6.4). | Marinara Engine's "Ephemeral" keeps a remaining count per chat. A count read from the history is right after swipes, deletions and forks, and needs no State. |
| D16 | **What a chat says about its lore is input.** Books left out, the budget and entries switched on or off for one chat are inputs of the run (6.10). | A chat that moves between apps keeps its lore settings, and a trace can show why an entry did not fire (decided with the MORS Chat 0.1 draft, C-Q10). |

## 3. File shape

```ts
type MorsLore = {
  $schema?: string;                // the URL of this schema, for editors; engines ignore it
  format: "mors.lore";             // MUST
  version: "0.2";                  // MUST (a 0.1 book keeps "0.1", 3.3)
  book: BookMeta;
  scan?: ScanSettings;             // book-level defaults (Keyword profile and up)
  joiner?: string;                 // text between two entries of this book in one slot; default "\n"
  groups?: GroupCondition[];       // conditions on groups (6.11); order has no meaning
  entries: Entry[];                // MUST; may be empty; order of the array has no meaning
  extensions?: Record<string, unknown>;
};

type BookMeta = {
  id?: string;                     // stable id, e.g. a URI or UUID
  name: string;
  description?: string;            // never sent to the model
  language?: string;               // BCP 47, default language of entries
  authors?: string[];
  license?: string;                // SPDX id or URL
  source?: string[];               // provenance chain, append-only (as in CCv3)
  revision?: string;               // opaque; changes whenever content changes (supports "live" books)
  namespace?: string;              // books with the same namespace share tags and groups (6.6); default: none
  tags?: string[];
  state?: BookState;               // MORS State declarations and captures (section 9)
  when?: Expr;                     // a condition on every entry of the book (6.11)
};

type BookState = {                 // MORS State 0.1 §15.2: every member is State's
  namespace?: Id;                  // the book's State key (State §4.1); REQUIRED when it declares variables
  level?: "S0" | "S1" | "S2" | { level: "S2"; window: number };   // the lowest state level it supports (State §8.2)
  state_version?: string;          // State §3.8
  variables?: Variable[];          // State §3.1
  captures?: Capture[];            // State §6.1
  uses?: Dependency[];             // State §4.2
  migrations?: Migration[];        // State §11.1
};

type GroupCondition = {            // a condition on the members of a group (6.11)
  name: string;                    // a group name, as in `activation.group.names` (compared after NFC, 6.6)
  when: Expr;
  extensions?: Record<string, unknown>;
};

type Expr = string;                // a MORS Logic expression (MORS Logic §3), not empty

type Entry = {
  // ---- Lore layer (Core) ----
  id: string;                      // MUST, unique within the book
  title?: string;                  // human label; MAY be used by retrieval engines; never inserted by itself
  content: string;                 // MUST; the only text inserted into the prompt
  parent?: string;                 // id of another entry => chapters/subchapters (organisation only)
  enabled?: boolean;               // default true; false => never activated, in any profile
  comment?: string;                // author notes, never sent to the model
  language?: string;               // overrides book.language; one language per entry
  tags?: string[];                 // organisation/search; NOT activation tags (see `emits`)

  // ---- Activation layer (Keyword / Extended) ----
  activation?: Activation;         // absent => selection is engine-defined (Core) or the entry is never a candidate
                                   //   (reported at match, `no_key_match`)
  placement?: Placement;           // absent => slot "after_character"
  order?: number;                  // default 100; lower is placed earlier within a slot
  priority?: number;               // default 0; higher survives budget cuts first
  effects?: Op[];                  // State operations staged when the entry is admitted (6.12); never lock or unlock

  extensions?: Record<string, unknown>;
};

type Activation = {
  mode: "always" | "triggered" | "manual";   // manual = only via an explicit user/agent action
  triggers?: Trigger[];            // OR: any matching trigger makes the entry a candidate
  secondary?: {                    // filter applied to keyword/regex candidates
    logic: "and_any" | "and_all" | "not_any" | "not_all";
    keys: KeyPattern[];
  };
  window?: { min_messages?: number; max_messages?: number };  // chat length gates (min_messages is ST "delay")
  greetings?: number[];            // only when the chat's selected greeting is one of these (0-based)
  retrieval?: boolean;             // the entry accepts retrieval evidence (6.3); default false
  probability?: number;            // [0,1], default 1  (Extended)
  group?: {                        // inclusion group: at most one winner per group name  (Extended)
    names: string[];
    weight?: number;               // default 100
    select?: "weight" | "order" | "score";   // default "weight"
  };
  emits?: string[];                // activation tags this entry fires when activated  (Extended)
  recursion?: {                    // text-based recursion  (Extended)
    triggerable_by_lore?: boolean; // default true
    can_trigger?: boolean;         // default true
  };
  timing?: {                       // in generations (6.4)  (Extended)
    sticky?: number;               // default 0
    cooldown?: number;             // default 0
    max_activations?: number;      // an integer >= 1; absent: no limit
  };
  scan?: Partial<ScanSettings>;    // per-entry override (not `budget`)
  budget_exempt?: boolean;         // default false
  when?: Expr;                     // a condition on this entry (6.11)
};

type Trigger =
  | { type: "keyword"; keys: KeyPattern[] }
  | { type: "regex"; pattern: string; flags?: string }    // 6.2; flags subset "imsu", each at most once; `u` always applies
  | { type: "tag"; tag: string };                        // fires when another activated entry emits it

type KeyPattern = string | {
  text: string;
  case_sensitive?: boolean;        // default false
  whole_words?: boolean;           // default: scan.whole_words
  prefix?: boolean;                // default false: the key also matches as the start of a longer word ("stem*")
};

type ScanSettings = {              // every member optional; absent members take their defaults
  depth?: number | "all";          // last N chat messages scanned; default 2
  include_names?: boolean;         // prefix each user and assistant message with "Name: "; default true
  sources?: Array<"chat" | "character" | "persona" | "scenario" | "lore">;  // default ["chat"]; "lore": no effect in 0.1
  whole_words?: boolean;           // default true
  max_recursion?: number | "unlimited";   // recursion passes after the first; default 3; 0 = off
  budget?: {
    tokens?: number;               // at most one of tokens / context_fraction
    context_fraction?: number;     // (0, 1], of the host's context size
    max_entries?: number;          // cap on admitted entries; budget_exempt ones don't count
  };
};

type Placement =
  | { slot: "before_character" | "after_character" | "before_examples" | "after_examples"
            | "before_scenario" | "after_scenario" | "author_note_top" | "author_note_bottom"
            | "prompt_top" | "prompt_bottom" | "before_chat" | "personality_append" | "scenario_append" }
  | { slot: "at_depth"; depth: number; role?: "system" | "user" | "assistant" }
  | { slot: "named"; name: string };   // a named outlet the preset places
```

Members not defined here are not allowed; vendor data goes in `extensions`. Absent members of `ScanSettings` take
their defaults; an entry's `activation.scan` overrides the book's member by member (never `budget`).

`Id`, `Variable`, `Capture`, `Dependency`, `Migration` and `Op` are MORS State's (State §3.1, §4.2, §5.1, §6.1,
§11.1), and the schema reuses State's `$defs` for them. `book.namespace` and `book.state.namespace` are unrelated:
the first lets books share tags and groups (6.6), the second is the key of the book's chat variables (State §4.1).
The members this version adds (`book.state`, `book.when`, `groups`, `activation.when`, `effects`) are the State host
(section 9), except `timing.max_activations`, which needs no State (6.4).

### 3.1 Static checks

Rules the schema can't express are static checks. A violation makes entries invalid and is reported as `lore.invalid`
with the check named:

- `duplicate_id`: two or more entries share an id; every entry that shares it is invalid.
- `regex_pattern`: a regex trigger's pattern doesn't compile or isn't allowed (6.2), or its flags repeat a letter;
  the entry is invalid. Flags that are not a string, or hold a letter outside `imsu`, fail the schema only, even when
  they also repeat a letter; the trigger's pattern is still checked (6.2).
- `zero_weights`: in a book without a namespace, a group whose `select` is `weight` (step 6) and whose members,
  valid or not, all have weight 0, a group of one member included: all its members are invalid. A member whose
  `weight` is not a number counts as the default 100. A group with no `select` (step 6: none of its members is valid
  apart from this check) is not checked. Groups of a namespace can span books, so a zero total there is left to the
  run-time rule of 6.7.
- `window_range`: `window.min_messages > max_messages`; the entry is invalid.
- `reserved_name`: a reserved member name (3.2).

This version adds two kinds of checks, for the State host (section 9):

- **Conditions** (6.11). A condition with a load error (MORS Logic §10: a parse error, a root, function, read or call
  the condition may not have, a wrong `activations()` argument) is reported as `logic.parse`, and the entries it
  covers are invalid: an entry's own `activation.when` makes that entry invalid; `book.when`, every entry of the book;
  a group's `when`, every member of the group in its scope (6.6). Such an entry is reported by the condition's
  `logic.parse` and gets no `lore.invalid` of its own for it; one `logic.parse` is reported per load error, as MORS
  Logic §10 counts them, with the id 6.8 gives.
- **State's static checks** (State §3.5), inside `book.state` and on entry effects, reported as `lore.invalid` with
  State's check name in `data.check` (`duplicate_variable`, `scope`, `constraint_type`, `constraint_range`,
  `fallback`, `writer`, `namespace`, `uses`, `migration`, `capture_var`, `bracket_target`, `capture_not_portable`,
  `regex_pattern` for a capture's pattern, `effect_var`), one finding for each declaration, dependency, migration,
  capture or operation that fails, as State reports them. What each one disables is State's: a declaration that fails
  is skipped, a capture is disabled whole, and an entry with an effect that fails `effect_var` has its effects
  disabled and is not invalid: it is still activated and placed. The only scope a book defines is `chat`, so any other
  `scope` fails `scope`. A finding about `book.state` carries the binding; an `effect_var` finding carries the entry's
  ref. State's lints are `state.lint`, with the binding (State §14).

`book.state`, `book.when` and `groups` lie outside `entries`: a book that fails the schema there is invalid as a whole
and is not bound, as below. Checks that need the other documents of the chat (a write target or a dependency of
another owner, a namespace two owners claim) are not static checks: they are State's bind diagnostics (State §4.5),
made by an engine with State when it binds the books.

`parent` is organisation only and never changes what activates, so a broken parent invalidates nothing: a `parent`
that names no entry (`unknown_parent`, reported for the entry that names it) or forms a cycle (`parent_cycle`,
reported for every entry on the cycle) is a `lore.lint` warning with the check named, and the engine ignores that
entry's `parent`.

A book that fails the schema outside `entries`, or holds a reserved name outside its entries (3.2), is invalid as a
whole (`lore.invalid`, check `schema` or `reserved_name`, or both) and is not bound: its entries are not checked and
take no part in the run, and a trace lists neither the book nor decisions for its entries. An entry that fails the
schema or a check of this section is invalid: the engine skips it, reports it, and uses the rest of the book. An
entry without a usable id (missing, not a string or empty) has no ref: each finding about it (`lore.invalid` or
`lore.lint`) carries the binding and `data.index`, the entry's position in `entries` counted from 0, and a trace
has no decision for it. An invalid entry is never activated. A validator reports one `lore.invalid` per invalid
entry and check, with the entry's ref (for an entry without a usable id, the binding and `data.index`).

### 3.2 Connection data

Connection data is forbidden in a lorebook as in MORS Preset §12: producers MUST NOT write it, and importers drop it
(`import.connection_dropped`). Validators check the reserved member names of Preset §12 at any depth except inside
`book.state`, a condition (`book.when`, a group's `when`, `activation.when`) and the `value` and `with` of an entry's
effects, where the names are the author's data; a reserved name is `lore.invalid` (check `reserved_name`). Inside an
entry it makes that entry invalid; anywhere else it makes the whole book invalid (3.1). It is reported as 3.1 says, once
for the entry or the book however many reserved names it holds; a reserved name that the schema also rejects fails both
checks. A book that is not bound (3.1) gets one `reserved_name` if it holds a reserved name anywhere, its entries
included, and its entries get no finding of their own.

### 3.3 Versions

A Lore 0.2 engine also reads 0.1 books, and one run may bind books of both versions. A 0.1 book means what MORS Lore
0.1 says: its `book.state` and `activation.when` are reserved, preserved and never interpreted (its `when` is not a
condition, and the entry is evaluated as if it were absent), and it has no `groups`, `book.when`, `effects` or
`max_activations`. A producer writes `"version": "0.2"` only for a book that uses a member this version adds; a book
that uses none SHOULD stay at 0.1, so that 0.1 engines keep reading it. A converter that turns a 0.2 book into a 0.1
book, or into another format, handles conditions, effects and `max_activations` as section 7 says for any condition
it can't express.

## 4. Profiles and claims

### 4.1 Profiles

A consumer MUST state its profile. A producer SHOULD write data in the lowest profile that expresses the intent.

| Profile | Must implement | Typical engine |
|---|---|---|
| **Core** | Read `entries[].{id,title,content,parent,enabled}`; preserve everything else on re-export. Selection is engine-defined (retrieval, "all", or manual); `retrieval` evidence (6.3) if it retrieves. The chat's books left out and its entry switches (6.10). | Saucepan-style retrieval |
| **Keyword** | Core + `mode` always/triggered/manual, `keyword` triggers (with `prefix`), `secondary`, `window`, `greetings`, `scan` (depth, names, sources, whole_words), per-key `case_sensitive`, `order`, `priority`, `budget` (tokens or fraction, `max_entries`, per book and merged, and the chat's budget, 6.10), slots `before_character` / `after_character`, and the algorithm in section 6 without the Extended steps. | V2 readers, Agnai |
| **Extended** | Keyword + `regex` and `tag` triggers, `emits`, recursion, `probability`, `group`, `timing` (`max_activations` included), all slots including `at_depth` with roles and `named`. | SillyTavern, Risu, Marinara Engine, Lumiverse, Chub |

A Core engine's own selection replaces `mode` and all triggers. 4.2 still applies to the other conditions: a Core
engine never selects an entry that uses a condition it doesn't evaluate, nor a `manual` entry without a request.

**State is not a profile.** Conditions (6.11), effects (6.12) and a book's captures are MORS State's (section 9), and
an engine implements them beside its profile, at a state level of State §8.2. A claim names it (4.3). A Keyword
engine with State evaluates conditions and stages effects; an Extended engine without State suppresses the entries
that use a condition (4.2). `timing.max_activations` needs no State: it is part of `timing`, in the Extended profile.

The first stable target is **Keyword** together with the diagnostic tooling (Trace); Extended stays experimental
until two independent implementations agree on its conformance cases.

### 4.2 Unsupported conditions

An engine that doesn't implement a condition an entry uses (`secondary`, `window`, `greetings`, `probability`,
`group`, `timing`, a regex or tag trigger, a slot) MUST NOT activate the entry as if the condition weren't there. It
suppresses the entry and reports `lore.unsupported` with the entry and the feature. An entry uses a condition when
the member is present with a value that can change the outcome: `secondary`; `window` with `min_messages` above 0 or
any `max_messages`; a non-empty `greetings`; `probability` below 1; `group`; `timing` with `sticky` or `cooldown`
above 0, or with `max_activations`; a `regex` or `tag` trigger; a slot the engine doesn't support. An empty
`greetings` list is the same as none.

**Without State.** An engine that does not implement MORS State treats a condition as one it does not implement. An
entry that a condition covers (its own `activation.when`, its book's `when`, or the `when` of a group it is a member of,
in the group's scope, 6.11) is suppressed and reported with `lore.unsupported`, feature `when`, once however many
conditions cover it. Effects are not followed, and they do not suppress their entry: each admitted entry whose `effects`
is not empty and that no static check disabled (`effect_var`, 3.1) is reported with `lore.unsupported`, feature
`effects`. A book's captures do not run: each bound book whose `book.state.captures` is not empty is reported once with
`lore.unsupported`, feature `captures`, with its binding id. A book whose State namespace an engine with State refuses
at bind (State §4.1, `state.namespace_conflict`) runs in the same way: its conditions are unsupported (a group's `when`
that it gives included), its effects are not followed and its captures do not run, and the write targets of its effects
and captures are not checked at bind (State §4.3), since it declares nothing that is used. A 0.1 book's reserved
`activation.when` is not a condition (3.3). Static checks do not depend on State (6.8): an entry whose condition has a
load error is invalid in an engine without State too.

Two exceptions keep books usable. First, an engine that doesn't support a slot other than `at_depth` and `named`
treats it as an unplaced ordinary slot (5.1): its entries go to `after_character` if it is placed, else to
`before_character` if it is placed, else are dropped, with `lore.unbound_anchor` and without `lore.unsupported` (the
entry is not suppressed); this covers the append and Author's Note slots too. While the host leaves its Author's
Note out, the Author's Note slots' entries are dropped as section 5 says, in every profile, with no fallback and no
diagnostic. Second, `emits` that an engine can't chain are not followed. An unsupported `at_depth` or `named`
placement suppresses the entry (`lore.unsupported`, feature `slot`). A `manual` entry needs no support: an engine
that accepts no requests never activates it (6, step 3).

### 4.3 Claims

Conformance is claimed separately for three things:

- **Interchange**: import, edit and export a book without losing data (every member, `extensions` included).
- **Evaluation**: given the same inputs, the same activation decisions (section 6, checked with section 8).
- **Delivery**: the admitted entries reach the slots, roles and depths the book asks for (with a preset, checked
  with Trace).

A claim names the version, the profile, State where the engine implements it (with its level, State §8.2), and the
policy, for example "MORS Lore 0.2 Evaluation: Keyword + State (S2), portable" or "MORS Lore 0.2 Evaluation:
Extended, portable".

## 5. Placement slots

Slots name positions in the prompt; the preset decides where they sit and places them (Preset §6.3). Within one
slot, entries are sorted by `order` ascending, then binding rank (6.5), then `id` (code point order), and joined:
between two entries the joiner of the later entry's book is used (default `"\n"`). `at_depth` entries are not
joined: each is its own message, placed as Preset §5.4 says. An entry whose content is empty goes through every step
like any other (it costs what the cost function gives for empty text and counts toward `max_entries`); it is not
joined into its slot's text, and an `at_depth` entry with empty content gives no message. If it is placed, its result
is `fired_empty`; if its slot or outlet is dropped (5.1), or the Author's Note is left out, it stops at placement
like any other entry.

`at_depth` with depth `d` inserts the content as a message `d` messages above the end of chat history
(0 = after the last message), with the given role (default `system`). `personality_append` and `scenario_append`
append the slot's text to the card's personality or scenario field (Preset §6.3 gives the separator). Author's Note
slots are delivered with the host's Author's Note, only while it is in the prompt (Preset §6.3); while it is left
out, their entries are dropped with no diagnostic, and their decisions are `placement` stops, reason `unbound_slot`.
They still count as admitted for the activation history (6.4).

### 5.1 Unplaced slots

An ordinary slot (any slot except `at_depth`, `named`, the append slots and the Author's Note slots) that the preset
doesn't place falls back to `after_character` if it is placed, else to `before_character` if it is placed, else its
entries are dropped (Preset §6.3). Entries that fall back keep their own order and are appended after the entries of
the slot they fall into; when several slots fall back, they are appended in the order of the Preset `LoreAnchor`
list, then `personality_append`, then `scenario_append` (the order in which section 3 lists the slots).

**A `named` outlet the preset doesn't place is never moved**: its entries are dropped, because an author who keeps
text behind an outlet means it to appear only where the outlet is placed. Outlet names compare by code points as
written, without NFC (Preset §5).

Each unplaced slot or outlet that has admitted entries (an entry with empty content counts, 5) is reported once with
`lore.unbound_anchor` (`fallback`: the slot used, or `null`). A trace reports dropped entries at placement with
`unbound_outlet` (outlets) or `unbound_slot` (slots).

The append slots and the Author's Note slots never fall back and are never reported unbound: they are delivered with
the card field or with the Author's Note (5, Preset §6.3). The append slots are never unplaced: their text becomes
part of the card field, wherever the preset uses it. `at_depth` entries are never unplaced either: depth insertions
go wherever the host keeps them (Preset §5.4). A consumer that doesn't support a slot at all is a different case
(4.2).

## 6. Activation algorithm (portable policy; normative for Keyword and Extended)

**Input:**

- the bound books (6.5), less the books the chat leaves out (6.10);
- the chat inputs (6.10): the books left out, the chat's budget and its entry switches;
- the chat: the messages of the current path that the prompt's history would carry (Preset §6.2, §8.2), before any
  trimming (lore runs before the budget of Preset §8.3), with author names and roles. Hidden messages are left out
  and the greeting is included; for regenerate, swipe and continue, the target and everything after it are left
  out. The **message count** is the number of these messages; how many of them are user and assistant messages is
  read by conditions (6.11);
- the texts of any extra scan sources (step 1), the selected greeting, and requests for `manual` entries, if any;
- the activation history of the path (6.4), and retrieval evidence if any (6.3);
- the seed (6.7), the cost function, the run's merged budget and the host's context size (step 8);
- the slots and outlets the host's prompt places (Preset §6.3; all of them when there is no preset), and whether the
  host's Author's Note is in the prompt (5);
- with MORS State (section 9): the snapshot the conditions read and the bound owners' declarations (6.11), the
  host's `global` store, and the engine's state level.

**Output:** for every entry a decision (MORS Trace 0.2 records it, 6.9), the admitted entries grouped by slot, the
generation's activation history (6.4), and, with MORS State, the generation's lore part (6.12).

**Terms.** Passes are numbered from 0: the direct scan is pass 0 (step 7). An entry is **activated** when it passes
steps 3–6 in some pass; the activated entries of a run are its **selected set**. An activated entry that passes the
budget (step 8) is **admitted**. Wherever this section orders by `id`, binding id or name, it compares code points,
as section 5 does.

1. **Scan buffer.** Each entry uses its effective scan settings (3). If `sources` lists `chat`, take the last
   `depth` chat messages (`"all"`: the whole chat; 0: none), oldest first, each text as stored (not trimmed). If
   `include_names`, each user and assistant message is `"{name}: {text}"`, with the name as in Preset §6.2; system
   messages get no prefix. Then come the other listed sources, one part each, in this order: `character`,
   `persona`, `scenario`. The buffer is these parts (each chat message is one part) joined with `"\n"`; with no
   parts it is empty. `character` is the card description, then the personality, joined with `"\n"`; `scenario` is
   the card scenario; `persona` is the persona description; each after name substitution (Preset §6.4) and before
   any append-slot entries of this run. `lore` in `sources` is accepted and has no effect in 0.1: text recursion
   reads the lore buffer whatever `sources` says (step 7).
2. **Matching** (6.1, 6.2): keyword keys and regex triggers against the buffer.
3. **Candidates.** An entry is **eligible** when it is valid (3.1), enabled (as the chat switches it, 6.10), not
   suppressed (4.2), below its `max_activations` (6.4), and no condition that covers it is falsy (6.11). An eligible
   entry is a candidate when: `mode` is `always`; or `mode` is `triggered` and a `keyword` or `regex` trigger matches;
   or it has `retrieval: true` and the evidence lists it (6.3). A `manual` entry becomes a candidate only by explicit
   request, never through triggers or evidence; a requested entry skips steps 4–6. An eligible entry that is
   **sticky** (6.4) is a candidate whether or not it matched, and skips steps 4–6. Eligibility is checked for every
   entry, on every route: an entry stopped by `max_activations` or by a condition is not a candidate, whether it
   matched, is `always`, sticky, requested or in the evidence.
4. **Filters,** in this order; failing one removes the candidate:
   - `secondary`: `and_any`: at least one secondary key matches; `and_all`: every secondary key matches; `not_any`:
     no secondary key matches; `not_all`: at least one secondary key does not match. Secondary keys are matched like
     keyword keys (6.1) against the same buffer. `secondary` removes a candidate only when every route that made it
     a candidate in this pass was a keyword or regex match; `always`, tag, evidence, sticky and requested candidates
     skip it.
   - `window`: the message count is within `[min_messages, max_messages]`.
   - `greetings`: the chat's selected greeting is listed. Greeting 0 is the card's first message; 1 and up are its
     alternate greetings in order. If the chat has no selected greeting, an entry with `greetings` fails the filter.
     An empty list is the same as none.
   - cooldown (6.4).
5. **Probability** (Extended): keep the candidate if `roll("prob") < probability` (6.7). No roll is made when
   `probability` is 0 (the candidate stops with `chance`) or 1 (it is kept). This happens **before** group
   selection, so a failed roll can't win a group.
6. **Groups** (Extended): for every group (6.6), keep at most one member (sticky members aside, below). A group's
   members are the entries of its scope (6.6) whose `activation.group.names` lists its name (compared after NFC,
   6.6), valid or not; they are considered in (binding rank, id) order. All members of a group SHOULD have the same
   `select`; if they don't, the group uses the `select` of its first member in (binding rank, id) order that is valid
   apart from the check `zero_weights` (3.1), whether or not that member is a candidate. A group with no such member
   has no `select`: none of its members can run, and it gives no `group_select`. Validators, and engines when they
   load the books (6.8), warn (`lore.lint`, check `group_select`) for each member they can see whose `select` differs
   from that of a group it belongs to, with that member's ref, once per entry however many of its groups it differs
   from (6.8).
   - `weight`: a weighted choice among the surviving members (6.7).
   - `order`: the member with the highest `order` wins (unlike placement, where lower comes first); a tie goes to the
     first in (binding rank, id) order.
   - `score`: an entry's score is the number of distinct primary keys that matched, plus one per matched regex
     trigger and one per fired tag trigger, in the pass where it became a candidate. Secondary keys don't count, and
     entries that became candidates by another route score 0. Among the members with the highest score, a weighted
     choice decides (6.7), drawn only when more than one is tied.

   Groups are resolved in name order (code points) within each scope, a namespace or a book without one; groups of
   different scopes share no members. An entry that loses a group stops (`group_lost`) and is taken out of every
   group not yet resolved; an entry that wins a group is taken out of the groups not yet resolved too, so it never
   loses another. Sticky entries (6.4) are not subject to group selection: a group with sticky members keeps all of
   them, and its other candidates stop with `group_lost`; Trace `group.winner` is the first sticky member in
   (binding rank, id) order. Apart from sticky members, a group has at most one activated member per run: in a later
   pass, a group that already has one takes no new member, its new candidates stop with `group_lost`, and the
   earlier member is the winner.
7. **Chaining and recursion** (Extended). In a pass p ≥ 1, two routes make new candidates of entries that have not
   been candidates yet:
   - **tags**: an entry with a `tag` trigger that matches an `emits` of an activated entry becomes a candidate in
     the pass after the one in which that entry was activated;
   - **text recursion**: an entry whose `recursion.triggerable_by_lore` is true also matches its keys and regex
     triggers against the *lore buffer*, appended to its buffer as one more part (step 1), whatever its
     `scan.sources` say. A key or pattern matches **in the lore buffer** when it matches the entry's buffer with the
     lore buffer appended but not without it; a match across the `"\n"` that joins them counts. The lore buffer of
     pass p is the content, after name substitution, of the entries activated in passes before p whose
     `recursion.can_trigger` is true, in (pass, binding rank, id) order, joined with `"\n"`.

   An entry whose `recursion.triggerable_by_lore` is false is matched against the lore buffer the same way, only to
   tell whether it stops with `exclude_recursion` (6.9); that match never makes it a candidate.
   `recursion.triggerable_by_lore` and `recursion.can_trigger` govern only text matching against the lore buffer;
   tag triggers and `emits` are not affected. Each pass repeats steps 3–6 for the new candidates. Each entry goes
   through steps 4–6 at most once per run, in the first pass in which it becomes a candidate; an entry removed at
   steps 4–6 is not reconsidered. An entry that has not been a candidate may become one in a later pass, and no
   entry activates twice.

   An entry may become a candidate in pass p ≥ 1 only if p is at most its effective `max_recursion` (the entry's,
   else the book's, else 3; `"unlimited"` has no bound); otherwise it stops at match with `recursion_limit`, `pass`
   p, whether or not pass p runs. Tag chaining and text recursion share these passes: with `max_recursion: 0`,
   neither tags nor lore text wake further entries. After a pass that activated at least one entry, another pass
   runs if some entry could be woken in it, whether or not the lore buffer changed: a `triggered` entry that has not
   been a candidate, is eligible (step 3), has a `tag` trigger, or a keyword or regex trigger while
   its `recursion.triggerable_by_lore` is true, and whose effective `max_recursion` allows the pass. That pass
   counts even when it activates nothing. A Keyword engine runs only pass 0.
8. **Budget.** Sort the selected set: `budget_exempt` first, then `mode == "always"`, then `priority` descending,
   then `order` ascending, then binding rank, then `id`. First walk each book's entries, in this order, against that
   book's own `budget` (tokens or fraction, and `max_entries`); then walk the entries that passed their book's
   budget, in the same order, against the merged budget of the run. An entry is cut at most once.
   - An entry's cost is the cost of its content after name substitution, without joiners, under the run's cost
     function (section 8). A `context_fraction` budget is that fraction of the host's context size, in the cost
     function's units: the product computed as an IEEE-754 double, rounded down (so 0.29 of 100 is 28).
   - An entry fits when its cost is at most what is left and admitting it keeps the count of admitted non-exempt
     entries at most `max_entries`; otherwise it is **skipped** (`budget_cut`) and the walk continues. Trace
     `cost.left` is what is left of the budget that cut it (its limit minus the cost already charged), absent when
     that budget has no limit in cost units.
   - `budget_exempt` entries are admitted without a check; their cost is subtracted from what is left (which may
     become negative), and they don't count toward `max_entries`.
   - `tokens: 0` and `max_entries: 0` admit no entry except `budget_exempt` ones. To set no limit, leave the member
     out.

   Entries woken in step 7 stay activated even when the entry that woke them is cut here. The run's merged budget is
   the host's, with the members the chat sets (6.10).

   With MORS State, the admitted entries' effects are staged into the generation's lore part (6.12).
9. **Placement.** Group the admitted entries by slot and sort as in section 5; apply 5.1 for unplaced slots.

A trace records, for each entry, the step at which it stopped and why (6.9).

### 6.1 Normalisation and keys

Apply Unicode NFC to the buffer and the keys. Case-insensitive keys compare under Unicode default case folding (the
full mappings, CaseFolding.txt statuses C and F, without the Turkic T mappings), followed by NFC, applied to both the
buffer and the key. Keys and regex patterns get no name substitution (Preset §6.4): `{{char}}` in a key is matched
as written.

A match is a **whole word** when neither neighbour of the match is a word character: Unicode categories L, N, M or
Pc (so `_` joins words). For a case-insensitive key, the boundary rule reads neighbours in the folded text. A
neighbour from a script written without spaces never blocks a match, so `whole_words: true` still works in mixed
text; a neighbour belongs to such a script when its Script_Extensions contains Han, Hiragana, Katakana, Thai, Lao,
Khmer or Myanmar. The whole-word rule applies to every key, including keys that contain spaces or letters of scripts
written without spaces. A key with `prefix: true` needs a word boundary only at its start. A key matches when any of
its occurrences satisfies the boundary rule.

Character properties are those of the Unicode version the engine implements, 15.1 or later; conformance cases use
only characters whose properties are the same in all those versions.

### 6.2 Regex triggers

Regex triggers use the rules of MORS Logic `matches()`, by reference (MORS Logic §7): ECMAScript syntax evaluated
with flag `u`, a portable pattern, no lookaround, no backreferences, no number above 1,000 in a braced quantifier,
and no chain of nested braced quantifiers whose counts multiply to more than 1,000 (MORS Logic §7). Flags are a
subset of `imsu`, each at most once; `u` always applies. Whether a pattern follows these rules does not depend on its
flags: it is checked under `u` alone, as MORS Logic `matches()` checks it. A pattern outside these rules, or a
repeated flag (flags that fail the schema don't), fails the static check `regex_pattern` (3.1): its entry is invalid
and never activated, and the trigger is kept on re-export.

Regex triggers run on the NFC buffer, with the pattern as written; `i` uses ECMAScript's case-insensitive matching
under `u`, which can differ from the folding of keys (6.1). A regex trigger matches when the pattern finds a match
in the buffer, as `matches()` does; an empty match counts. A regex trigger whose pattern and flags follow these rules
(flags that fail the schema don't) and whose pattern finds a match in the empty string (run on `""` with its flags;
`u` always applies) is a `lore.lint` warning, check `empty_match`; the entry stays valid. Only `""` is tried. The
check reads only `pattern` and `flags`, so it applies whether or not the trigger, another trigger or the entry fails
the schema or another check, and an entry gets one `empty_match` however many of its triggers match `""` (6.8).

Allowed patterns can be matched in linear time by an automaton-based matcher. An engine that uses a backtracking
matcher MUST run each regex trigger under a time budget (as Preset §10.4); a trigger that runs over it doesn't
match and is reported with `lore.regex_timeout` (warning) on the entry, naming the trigger. Conformance cases never
rely on a timeout.

### 6.3 Retrieval evidence

Retrieval (embeddings, rerankers) is not a trigger. A run MAY supply **evidence**: a list of `(binding, entry,
score?)` that the engine's retriever proposed for this generation. Entries with `retrieval: true` that appear in
the evidence become candidates (step 3) and go through steps 4–9 like any other candidate. Conformance cases supply
evidence as input; how good a retriever is belongs to the benchmark, not to conformance. Evidence that names no
bound entry, an entry without `retrieval: true`, or a `manual` entry is ignored. `score` is informative. Evidence
applies to pass 0.

### 6.4 Timed effects

`timing` is derived from the **activation history of the current path**. The activation history of a generation is
the set of entries admitted at step 8, including those later dropped at placement (5.1) or with the Author's Note
(5). A generation counts when its reply is accepted and becomes an assistant message on the path; its history is
recorded with that message. An accepted `continue` replaces the history of the message it extends. Greetings,
messages people typed, impersonations, `quiet` and failed generations, and stopped replies, kept or not, record no
history and don't count; a kept stopped `continue` leaves the target's history as it was (Preset §9.3). Hidden
messages keep their history.

An entry admitted by a generation stays **sticky** for the next `sticky` generations; after that it is in
**cooldown** for `cooldown` generations, during which step 4 removes it. Precisely: number the generations of the
path 0, 1, …. A generation **fires** an entry when the entry is in its history and was not sticky at that
generation. For the current generation g and the entry's latest fire a, the entry is sticky when
1 ≤ g − a ≤ `sticky`, and in cooldown when `sticky` < g − a ≤ `sticky` + `cooldown`. The entry's current `timing`
values apply. Because the history is read from the path, swipes, regenerations, deletions and forks give the right
timers by construction, and nothing is stored outside the chat.

**Activation limits.** An entry's **activation count** is the number of generations on the path whose activation
history holds it; the generation under way is not counted. A generation in which the entry was sticky counts like
any other that admitted it. An entry with `timing.max_activations` N whose activation count is N or more is not
eligible (step 3): it stops at eligibility with reason `max_activations`, on every route, sticky included. The count
is read from the path, as the timers are, so it needs no State, and the host function `activations()` (6.11) gives
the same number to a condition: `when: "activations('omen') < 3"` and `max_activations: 3` stop the entry `omen` in
the same generations, with different reasons.

### 6.5 Bindings and merging

A run binds one or more books, each with a **binding id**, a **kind** and a **rank**. A binding's kind is `chat`,
`persona`, `character` or `global` (Trace scope `card` is `character`). Ranks are integers; a lower rank comes first.
Without explicit ranks, books are ranked by kind in that order (the usual insertion order), then in the order bound.
When only some books have an explicit rank, each book without one takes as its rank its position in that usual order
among all bound books, counted from 0; explicit ranks stay as given. With a chat book and a global book without ranks
and a persona book of rank `0`, the chat book ranks `0` (first in the usual order) and the global book `2`.
Binding ids are unique within a run; books of equal rank are ordered by binding id (code point order). A binding the
chat leaves out (6.10) is not bound. All bound books form one candidate pool. Entry identity is `(binding id, entry
id)`: two books may both contain `mill`. Ties in budget and placement are broken by rank (sections 5 and 6).

### 6.6 Tags and groups across books

`emits`, `tag` triggers and group names are local to their book, unless books declare the same `book.namespace`, in
which case they share one space. Two books both called "Town" therefore never chain or compete by accident. Tag
names, group names and namespaces compare by code points after NFC; they are case-sensitive.

### 6.7 Randomness

Every random decision has an **address** (`␀` is U+0000, the whole string UTF-8):

- a probability roll: `"prob" ␀ binding ␀ entry ␀ pass`;
- a weighted choice in a group of a namespace: `"group" ␀ namespace ␀ name ␀ pass`;
- a weighted choice in a group of a book without a namespace: `"lgroup" ␀ binding ␀ name ␀ pass`.

`pass` is the pass number (step 7), written in decimal ASCII digits without sign or leading zeros; Trace `pass` uses
the same numbering. A group's name and namespace are written after NFC (6.6). The seed is the generation's 64-bit
seed (Preset §7.7). In JSON it is a decimal string up to 2^64−1, or `0x` with up to 16 hex digits.

Let `h` be the 64-bit FNV-1a hash of the address: start from the offset basis `0xcbf29ce484222325` and, for each
byte, set `h = (h ⊕ byte) × 0x100000001b3`. The roll is `u = (x >> 11) / 2^53` with
`x = mix64((seed ⊕ h) + 0x9E3779B97F4A7C15)`, where `mix64` is the SplitMix64 mixing function (MORS Logic §9):
`z = (z ⊕ (z >> 30)) × 0xBF58476D1CE4E5B9`, then `z = (z ⊕ (z >> 27)) × 0x94D049BB133111EB`, then
`z ⊕ (z >> 31)`. All arithmetic wraps at 64 bits.
[`tests/lore/roll-vectors.json`](../../../tests/lore/roll-vectors.json) gives worked values.

A weighted choice is drawn only among two or more members; a sole survivor wins without a draw. Weights are summed
as IEEE-754 doubles in member order, (binding rank, id), and the first member whose running sum is greater than
`u × total` wins. If the survivors' total weight is 0, no value is drawn, and the first survivor in (binding rank,
id) order wins. Rolls don't depend on the order in which candidates are visited, and a roll for one entry never
shifts another's.

### 6.8 Diagnostics

| Code | Level | When | `data` |
|---|---|---|---|
| `lore.invalid` | error | a schema violation or a static check (3.1, 3.2) | `check`: `schema`, `duplicate_id`, `regex_pattern`, `zero_weights`, `window_range`, `reserved_name`, and State's checks (3.1); `index` for an entry without a usable id (3.1) |
| `lore.lint` | warning | a finding that leaves the entry valid (3.1, 6.2, step 6) | `check`: `unknown_parent`, `parent_cycle`, `group_select`, `empty_match`; `index` for an entry without a usable id (3.1) |
| `lore.unsupported` | warning | 4.2 | `feature`: `secondary`, `window`, `greetings`, `probability`, `group`, `timing`, `regex`, `tag`, `slot`, `when`, `effects`, `captures` |
| `logic.parse` | error | a condition's load error (3.1, 6.11); the entries it covers are invalid | (MORS Logic §10) |
| `logic.type` | warning | a run-time problem in a condition (6.11; MORS Logic §10) | (MORS Logic §10) |
| `logic.limit` | error | a condition exceeds a limit of MORS Logic §10; the condition is falsy (6.11) | `limit` |
| `lore.unbound_anchor` | warning | 5.1; also an unsupported slot (4.2) | `slot` (a slot name, or `named:<outlet>`), `fallback` (the slot used, or `null` when dropped) |
| `lore.regex_timeout` | warning | 6.2 | `trigger` (the 0-based index of the trigger in the entry), with the entry's `ref` |
| `import.connection_dropped` | info | 3.2 | — |

`lore.invalid` is reported once per invalid entry and check, with the entry's ref; a finding about the whole book
carries the binding and is reported once per book and check. `lore.lint` is reported the same way, by validators and
by an engine when it loads the books. A lint is reported whether or not the entry is invalid for another reason.
Static checks and lints don't depend on the profile: a Keyword engine reports `regex_pattern` and `empty_match` for
regex triggers it never matches (4.2). `lore.unsupported` is reported once per run for each suppressed entry
(decision `unsupported_condition`, 6.9) and each feature it uses that the engine doesn't implement; an invalid or
disabled entry is not suppressed. `lore.unbound_anchor` is reported once per run for each unplaced slot or outlet
that has admitted entries (an entry with empty content counts; 5.1, Preset §6.3). Conformance compares the members
listed here and no others. `lore.unsupported` with feature `when` is reported once per run for each suppressed entry
that a condition covers, `effects` once per run for each admitted entry whose `effects` is not empty and that no static
check disabled, and `captures` once per run
for each bound book with captures, carrying its binding id (4.2).

The ids of the new codes: a condition's `logic.parse`, `logic.type` and `logic.limit` carry the entry's ref for an
`activation.when`, and the binding id for `book.when` and for a group's `when`; their `path` is the member that holds
the condition (`/book/when`, `/groups/<i>/when`, `/entries/<i>/activation/when`), with the position inside it that MORS
Logic §10 gives. A `lore.invalid` for one of State's checks carries the binding, or the entry's ref for `effect_var`
(3.1), and no normative `path`, as every `lore.invalid`; a validator may still point at the member. With MORS State, an
engine also reports State's codes (State §14) with the ids and paths State §14 gives them: `state.lint` and a book's
`state.level` with the binding id; `state.effect_error`, and the `state.locked` and `state.unsupported` of an entry's
effects, with the entry's ref; the bind diagnostics (`state.namespace_conflict`, `state.missing_dependency`,
`state.denied`, `state.migrate` of kind `version`) with a namespace key; a book capture's `capture.error`,
`state.locked` and `state.unsupported` with the binding id. Static checks and lints don't depend on the profile, nor on
whether the engine implements State: an engine without State still reports a condition's load errors and State's static
checks in `book.state`. Entries of the Author's Note slots that are dropped because the note is left out are not
reported (5), and the append slots and the Author's Note slots are never reported unbound because of the preset (5.1);
an engine that doesn't support them at all handles them as 4.2 says.

### 6.9 Decisions in a trace

A trace (MORS Trace 0.2) records every entry's decision. Under the portable policy, the steps map onto Trace stages
and reasons as follows:

| Step | Stops when | Stage, reason |
|---|---|---|
| 3 | invalid (3.1) | eligibility, `invalid` |
| 3 | disabled | eligibility, `disabled` |
| 3 | suppressed (4.2) | eligibility, `unsupported_condition` |
| 3 | its activation count has reached `max_activations` (6.4) | eligibility, `max_activations` |
| 3 | a condition that covers it is falsy (6.11) | eligibility, `state_condition` |
| 3 | `manual`, not requested | eligibility, `manual_not_requested` |
| 3 | no route matched (an entry without `activation` included) | match, `no_key_match` |
| 4 | `secondary` | match, `secondary_logic` |
| 4 | `window` | eligibility, `window` |
| 4 | `greetings` | eligibility, `greeting` |
| 4 | cooldown | eligibility, `cooldown` |
| 5 | roll | selection, `chance` |
| 6 | group | selection, `group_lost` |
| 7 | woken beyond `max_recursion` | match, `recursion_limit` |
| 7 | key only in the lore buffer, `triggerable_by_lore` false | match, `exclude_recursion` |
| 8 | budget | admission, `budget_cut` |
| 9 | unplaced (5.1), or the Author's Note left out (5) | placement, `unbound_outlet` (outlets) / `unbound_slot` (slots) |

When several step 3 rows apply, the first in the table wins: an invalid entry is reported `invalid` whether or not it is
enabled, a disabled entry `disabled` whether or not the engine would suppress it, a suppressed `manual` entry
`unsupported_condition`, an entry at its `max_activations` `max_activations` whatever its conditions (which are then not
evaluated for it, 6.11), and an entry stopped by a condition `state_condition` whether or not it is a `manual` entry
without a request or its keys matched. `max_activations` and `state_condition` are reasons of this version; MORS Trace
0.3 does not list them yet (11). An entry is reported at the step that removed it, in the pass where it became a
candidate; an eligible entry that never became one is reported at match. For an entry that fails `regex_pattern`,
`regex_errors` lists the pattern of each failing trigger as written (without its flags), in trigger order, each pattern
once; a trigger fails when its pattern breaks the rules of 6.2 or its flags repeat a letter (flags that fail the schema
don't). The portable policy reports both bounds of `window` with `window`; `delay` is for native policies. An admitted
entry with empty content has the result `fired_empty` when it is placed, and so has a placed entry whose text is `""`
after the preset's name substitution and prompt transforms (Preset §6.3, MORS Trace 0.3 §2.4; no conformance format
observes this yet); an entry whose slot or outlet is dropped stops at placement, whatever its content (5, 5.1).

- `pass`: on `recursion_limit`, the pass in which a route would make it a candidate (step 7), whether or not that
  pass runs; on `exclude_recursion`, the first pass that ran in which a key or pattern of the entry matched in the
  lore buffer (step 7); on `no_key_match`, 0.
- `via`: `constant` (an `always` entry), `sticky`, `manual` (a request), `semantic` (evidence), `tag`, or
  `recursion` (a key or pattern matched in the lore buffer). A keyword or regex match in the scan buffer is
  `secondary` when the entry has a `secondary` filter and passed it, else `key` or `regex`.
- `matched_keys` lists the `text` of each matched primary key as written, in book order (trigger, then key), each
  once; keys count in the pass that `pass` names (Trace §2); a matched regex trigger adds its pattern. Tag,
  `always`, sticky, evidence and requested candidates list none.
- `group.name` is the group's name after NFC (6.6); its scope follows from the entry's binding (local group) or its
  book's namespace (shared group).
- `budget.used` is the total cost of the entries admitted at step 8, exempt ones included, whether or not a merged
  budget is set (`budget.limit` is the merged budget's limit in cost units, a `context_fraction` budget as
  computed in step 8, and `null` when there is no merged budget or it has no limit in cost units).

`recursion_limit` is for an entry that a route would make a candidate in a pass beyond its `max_recursion`. An entry
whose `recursion.triggerable_by_lore` is false is never woken through the lore buffer: when a key of it matches only
there, in a pass that ran, and no tag wakes it, it stops with `exclude_recursion` whatever its `max_recursion`; when
that happens only in a pass that did not run, it stays at `no_key_match`.

### 6.10 Chat inputs

```ts
type ChatLoreInputs = {
  exclude?: string[];                                   // binding ids left out of this chat
  budget?: { tokens?: number; max_entries?: number };   // integers >= 0: the chat's merged budget
  entries?: { [ref: string]: { enabled: boolean } };    // "<binding>/<entry>": switched on or off in this chat
};
```

What a chat says about its lore is an input of every run in that chat, in the shape of MORS Chat 0.1
`settings.lore`, which a host passes to the run as the chat stores it. Each member is optional; an absent member
changes nothing.

- **`exclude`**: each listed binding is left out of the chat. It is not bound for the run (6.5): its entries take no
  part, have no decisions and give no findings, as for a book that is not bound (3.1). With MORS State it is not one of
  the chat's documents either (State §2, "Bind"): while it is left out, its namespace is unreadable, its effects and
  captures do not run, and the operations recorded on its namespace wait for it (State §4.4). A binding id that names
  no bound book is ignored. A host that wants a book's state without its text in the prompt keeps the book and
  switches its entries off.
- **`budget`**: the chat's merged budget. `tokens` replaces the limit in cost units of the host's merged budget (its
  `tokens` or its `context_fraction`), and `max_entries` replaces its `max_entries`; a member left out keeps the
  host's. The books' own budgets do not change. `tokens: 0` and `max_entries: 0` admit only `budget_exempt` entries
  (step 8).
- **`entries`**: each key is an entry ref, `"<binding>/<entry>"`, split at the first `/` (binding ids never contain
  `/`). In this chat the entry's `enabled` is the switch's `enabled` instead of its own: an entry switched off is
  disabled in every profile (step 3, decision `disabled`), and an entry switched on is enabled. A switch changes
  nothing else: an invalid entry switched on is still invalid. A key that names no entry of a bound book is ignored,
  since a chat outlives edits to its books.

The inputs belong to the chat, not to the books: a book never holds them, and one book bound in two chats is read
under each chat's inputs. MORS Trace 0.3 does not record them yet (11).

### 6.11 Conditions

With MORS State, three members hold **conditions**, MORS Logic expressions (MORS Logic §3; no tags):

- `book.when` covers every entry of its book;
- the `when` of an item of a book's top-level `groups` covers every member of the group with that `name` in its
  scope (6.6; names compare after NFC): the group's members in that book, or, for a book with a `book.namespace`, its
  members in every book of the namespace. Each item that names a group of its scope covers all its members, so when
  several items name one group (in several books of a namespace, or twice in one book), all must hold. An item that
  names no group of its scope covers nothing;
- `activation.when` covers its entry.

**Eligibility.** At step 3, an entry that is valid, enabled, not suppressed and below its `max_activations` is not
eligible when a condition that covers it is falsy (MORS Logic §5): it stops at eligibility with reason
`state_condition`, on every route (6.9). Its conditions are taken in this order, and the first that is falsy stops
it: its book's `when`; then, for each group the entry is a member of, in name order (code points, after NFC), the
`when` of each item that names the group, books in binding order (rank, then binding id) and each book's items in
list order; then its own `activation.when`. A condition is evaluated the first time an entry needs its value, at most
once per run, and its value is kept for the rest of the run: a condition that no entry needs is not evaluated, and
none is evaluated for an entry that an earlier row of 6.9, or an earlier condition, stops.

**What a condition reads.** The snapshot that the assembly starts from (MORS Preset §8.1 step 2; for a continue,
its §8.2), before any write of the turn: never the effects staged in this generation (6.12), its template writes or
picks, nor message text. Its roots (MORS Logic §4, §11):

| Root | Contents |
|---|---|
| `chat` | the preset's namespace (State §4.2), when the book lists `chat` in `book.state.uses` |
| `state` | `state.<key>.<name>`: the book's own namespace and the namespaces it lists in `book.state.uses` (State §4.2) |
| `global` | the host's cross-chat store, read-only (MORS Preset §7.3) |
| `history` | `history.count`, the message count of the run's input (6); `history.user_count` and `history.assistant_count`, how many of those messages are user and assistant messages |

A read of any other root, a read of `history` other than one of these three members written literally, and a read
that State §4.2 refuses (a namespace the book neither owns nor lists in `uses`, a literal variable outside a
dependency's `variables`, the whole `state` root) are load errors (`logic.parse`). A read of a namespace that no bound
owner holds, or of a variable that its owner does not declare (a declaration that a static check skipped included,
3.1), gives `null` (State §4.2).

The functions are MORS Logic's built-in functions (MORS Logic §6) except the random ones (`random`, `weighted`,
`randint`, `roll`, `pick`), whose call is a load error; State's host functions `state_label`, `state_rank`,
`state_instructions`, `state_locked` and `state_unlocked_keys` (State §3.7); and one host function of Lore's:

| Function | Result |
|---|---|
| `activations(entry)` | the activation count (6.4) of the entry with the id `entry` in the condition's own book: the number of generations on the path whose activation history holds it, the generation under way not counted |

The argument of `activations()` must be a string literal that is the id of an entry of the same book; any other
argument, or another number of arguments, is a load error. The entry it names may be disabled or invalid: its count
is read from the history all the same.

**As a MORS Logic host** (MORS Logic §11): the roots are those above, none of them writable; the kinds are the three
conditions and a book capture's `when` (below), each one expression; the host functions are those above; there is no
pick store and no seed, since no random function is allowed; the evaluation scope, over which the limits of MORS Logic
§10 are counted, is one run; the item of a condition is what it covers, so a load error makes the covered entries
invalid (3.1), a run-time problem gives the value MORS Logic §10 gives with `logic.type`, and a condition that exceeds
a limit reports `logic.limit` and is falsy; the ids are those of 6.8.

**A book capture's `when`** (State §6.1, §15.2) reads the same roots, `activations()` excepted, on the state that
State §6.4 names; there, `history` counts the messages of the path up to the message the capture runs on, that message
included.

Without State, conditions are not evaluated, and the entries they cover are suppressed (4.2).

### 6.12 Effects

With MORS State, an entry's `effects` are operations in State's resolved form (State §5.1), never `lock` or
`unlock`, with JSON values as written: no template and no captured text. Each writes a variable of the book's own
namespace, or of a namespace that the book lists in `book.state.uses` and whose declaration admits the book's writer,
`lore:<key>`, or `lore` for a book without a namespace (State §4.3).

When an entry is **admitted** (step 8: the set that the activation history records, 6.4, so an entry later dropped at
placement or with the Author's Note included), its effects are staged into the generation's **lore part** (State
§7.1):

1. the admitted entries in binding order (rank, then binding id), then by entry id (code points);
2. each entry's effects in listed order, applied (State §5.2) by the book's writer to the snapshot as the effects
   staged before them left it, each conformed with the message's base, which is the snapshot (State §5.4);
3. all or nothing per entry: when one of its effects fails, none of them is staged, and the engine reports
   `state.effect_error` (warning, with the entry's ref, `data.op` and `data.reason`, at `/entries/<i>/effects/<j>`,
   State §14); an effect that a lock skips (State §5.2 step 2) has not failed and is staged, with `state.locked`;
4. each entry that staged at least one operation is one item of the lore part, `{ref: {binding, entry}, ops}`, with
   its operations as written (State §7.2); an entry that staged none has no item.

Effects disabled by a static check (`effect_var`, 3.1) or at bind (`state.denied`, `state.missing_dependency`; State
§4.3) are not staged, and their entry has no item. An effect on a namespace that no bound owner holds is staged and has
no effect (State §4.4).

Staged effects are visible to the assembly's templates after lore activation (MORS Preset: block content), never to
the conditions of the same generation (6.11) nor to block `when`. The lore part is committed with the reply, before
its template part, and discarded with a failed, stopped, `quiet` or `impersonate` generation (State §7.1, §7.2); a
continue replaces the target's lore part (State §7.3). At S0, effects are ignored with `state.unsupported`, once per
entry (State §8.2). Without State, effects are not followed (4.2).

## 7. Mapping from existing formats

| Lore | V2/V3 | SillyTavern (native) | Risu | Agnai | JanitorAI | Wyvern | Saucepan |
|---|---|---|---|---|---|---|---|
| `id` | `id` (opt.) | `uid` | `id` (opt.) | `id` (opt., kept from V2, unused; entries are used by index) | — | `entry_id` | chapter `id` |
| `title` | `name` | `comment` | `comment` | `name` | Entry Name | `name` | chapter `title` |
| `content` | `content` (strip `@@`) | `content` | `content` | `entry` | Content | `content` | chapter `text` |
| `parent` | — | — | `folder` | — | — | — | subchapters: a flat list of chapters with `level` 0–2, no parent reference |
| `enabled` | `enabled` | `!disable` | — (see below) | `enabled` | Active | `enabled` | — (a chapter's starting switch and its "flip when" condition become `activation.when`, 7.2) |
| `mode` | `constant`→always | `constant` | `alwaysActive` | — | not documented | `constant` | (Core only) |
| keyword keys | `keys` | `key` | `key` (comma string) | `keywords` | Keys | `keys` | — |
| regex (portable subset, 6.2) | `use_regex` | `/…/` keys | `useRegex` | — | — | Regex patterns (a separate list; any match activates the entry) | — |
| `secondary` | `selective`+`secondary_keys` (and_any; V3: ignored when `use_regex` is true); V3 `@@additional_keys` (and_any), `@@exclude_keys` (not_any) | `keysecondary`+`selectiveLogic` | `secondkey` with `selective` (and_any); `@@additional_keys` (and_any), `@@exclude_keys` (not_any), `@@exclude_keys_all` (see below) | — | Secondary Keys: AND ANY / AND ALL / NOT ANY / NOT ALL | `secondary_keys`+`key_logic` | — |
| `order` | `insertion_order` | `order` | `insertorder` | `weight` | Order | `priority` (lower first within a placement) | — |
| `priority` | `priority` | — | `@@priority` | `priority` | Priority | `priority` (the token budget keeps the highest) | — |
| `probability` | — | `probability`/100 when `useProbability` (default on) | `@@probability` N/100 (older `activationPercent` is moved into it) | — | Probability 0–100 (/100) | `activation_chance` 0–100 (/100) | — |
| `group` | — | `group`, `groupWeight`, `groupOverride`, `useGroupScoring` | — | — | Group Label(s) (comma-separated), Group Weight, Use insertion order, Prioritize by number of matched keys | — | — |
| `emits` / `tag` | — | — | — | — | not documented | — | — |
| `window` | `@@activate_only_after` (counts assistant messages); `@@activate_only_every` has no Lore field | `delay` → `min_messages` | `@@activate_only_after` → `min_messages` (counts every message, the first included); `@@activate_only_every` has no Lore field | — | Min Messages | `delay` → `min_messages` | — |
| `greetings` | `@@is_greeting` | — | `@@is_greeting` | — | — | — | — |
| `prefix` keys | — | — | — | `*` / `?` wildcards (→ `prefix`, or a regex trigger) | not documented | — | — |
| `retrieval` | — | vector matching | — | — | — | — | chapters (embeddings only) |
| `timing` | `@@keep_/dont_activate_after_match` (partial) | `sticky`, `cooldown` | `@@keep_/dont_activate_after_match` (partial) | — | — | `sticky`, `cooldown` | — |
| `placement` | `position` / `@@depth`, `@@role`, `@@position` | `position` 0–7 (incl. Author's Note top/bottom), `depth`, `role`, `outletName` | `@@` decorators | — | not documented | `position`: `before_char`, `after_char`, `in_chat` (depth from `insertion_order`) | engine-decided |
| `joiner` | — | `"\n"` | — | `"\n"` | not documented | — | — |
| `scan.depth` | `scan_depth` / `@@scan_depth` | `scanDepth` | `scanDepth` in the character's lore settings (else the global setting); `@@scan_depth` | — | Depth | book Scan Depth; `scan_depth_override` | — |
| `whole_words` | — | `matchWholeWords` | `fullWordMatching` (per character, default off); `@@match_full_word` / `@@match_partial_word` (see below) | always (JavaScript `\b`, ASCII word characters) | not documented | `whole_words_only` | — |
| `case_sensitive` (on each key) | `case_sensitive` | `caseSensitive` | — (always case-insensitive) | — (always case-insensitive) | Case Sensitive | `case_sensitive` | |
| `recursion.can_trigger: false` | — | `preventRecursion` | `@@unrecursive` (recursion is on by default; `@@recursive` turns it on for one entry) | | | | |
| `recursion.triggerable_by_lore: false` | — | `excludeRecursion` | `@@no_recursive_search` | | | | |
| `budget_exempt` | — | `ignoreBudget` | | | | | |
| `scan.sources` | — | `matchCharacterDescription`, `matchCharacterPersonality`, `matchPersonaDescription`, `matchScenario` (`matchCharacterDepthPrompt` and `matchCreatorNotes` have no Lore source) | | | | `scan_persona` (persona) | |

V3 decorators with no Lore field (`@@disable_ui_prompt`, `@@instruct_depth` and Risu-only ones)
are preserved in `extensions["x-ccv3"].decorators` as strings. A decorator that restricts when the entry activates and
has no Lore field (`@@is_user_icon`, `@@activate_only_every`, Risu's `@@exclude_keys_all`) is preserved the same way,
and the entry falls under the rule below: it is written disabled, or left out, and reported. In the last five rows,
empty cells are not yet checked. Engine-specific value codes (positions, secondary logic, roles) are listed in Annex A.

Risu has no `enabled` field, and its character-card import does not read `enabled`, so a V2/V3 entry with
`enabled: false` is active in Risu; a converter writing for Risu leaves disabled entries out. Risu's
`@@exclude_keys_all` blocks an entry only when every listed key appears in every scanned message, so `not_all` has no
exact Risu equivalent. In Risu's full-word mode the text is split on spaces only (`dragon,` does not match `dragon`,
and a key containing a space never matches); without it, spaces are removed from key and text before matching.
Agnai matches keys as whole words with JavaScript `\b`, which counts only ASCII letters, digits and `_` as word
characters, so a key written in another script matches only next to one of those characters.

The JanitorAI column describes Lorebook scripts. The Advanced Lorebook script, which JanitorAI's help keeps as a
legacy option, is a script rather than an entry format: its entries use `keywords`, `requireAny/All/None`, `notAll`,
`priority` 1–5, `probability` (0–1 or "N%"), `triggers` / `tag`, `minMessages` / `maxMessages` and `stem*` prefixes;
it scans a `WINDOW_DEPTH` window with whole-word matching on ASCII text and appends each entry's text to
`personality` and `scenario` (`personality_append` / `scenario_append`) after `"\n\n"`.

Wyvern's `priority` both orders entries within a placement (lower first) and decides what the token budget keeps
(higher first). Its `insertion_order` applies only to `in_chat` entries; Wyvern's guides describe it as the depth in
the chat.

A converter that can't express an entry's condition in the target format MUST NOT write the entry so that it
activates more often: it writes the entry disabled, or leaves it out, and reports the entry and the condition. A lost
feature that can only make the entry activate less often (an extra trigger, `emits`) is reported.

### 7.1 Marinara Engine and Lumiverse

Both engines are SillyTavern-like keyword engines. The fields below come from their user guides (UI labels, with JSON
field names where they help) and were checked against their code in December 2026 (Marinara Engine 2.5.4, Lumiverse
1.2.5); where a guide and the code differ, the table follows the code. Sources: Marinara
[overview](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/overview.md),
[entries](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/entries.md), [token
budgets](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/token-budgets.md) and [semantic
search](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/semantic-search.md); Lumiverse [Keywords
& Activation](https://lumiverse.chat/guides/world-books/keywords-and-activation/), [Positions &
Depth](https://lumiverse.chat/guides/world-books/positions-and-depth/), [Advanced
Features](https://lumiverse.chat/guides/world-books/advanced-features/) and [Creating
Entries](https://lumiverse.chat/guides/world-books/creating-entries/).

| Lore | Marinara Engine | Lumiverse | Difference from Lore |
|---|---|---|---|
| `title` | entry Name | — (no name field; see `comment`) | Lumiverse labels an entry with its `comment` |
| `content` | Content (prompt macros allowed) | content | Marinara expands macros beyond `{{char}}`/`{{user}}` (Q5) |
| `comment` | — (Description is read only by the Knowledge Router agent, never by the main model) | Comment / Label (`comment`), which also labels the entry | Marinara Description is an agent hint, not an author note; preserve it in `extensions`. Lumiverse has one field for name and note |
| `parent` | entry folders (nestable, each with an enable switch) | entry `folder` (a name) and `tags` | a disabled Marinara folder stops its entries; Lore `parent` is organisation only, so converters must set `enabled: false` on the children. Lumiverse folders are names, not entries, and only organise; tags have no Lore field |
| `enabled` | Enabled; plus per-chat entry switches | enabled | Marinara's per-chat switches are the chat's entry switches (6.10) |
| `mode` | entry type Normal / Constant / Selective | constant | Selective = `triggered` + `secondary`; Marinara's Constant still obeys timing and probability, as Lore `always` does; Lumiverse constants skip probability, delay, sticky and cooldown |
| keyword keys | Primary Keys (chips) | primary keywords (comma list) | — |
| `whole_words` | Whole Words, default **off** | Match Whole Words, default **off**; global force switch; only ASCII letters, digits and `_` count as word characters | Lore default is `true`, with Unicode word boundaries; a Lumiverse whole-word key that starts or ends with any other character (Cyrillic, CJK) matches only next to an ASCII letter, digit or `_` |
| `case_sensitive` | Case Sensitive, default off | Case Sensitive, default off; global force switch | — |
| regex | Regex toggle | Use Regex | — |
| `secondary` | Selective + AND Any / AND All / NOT Any / NOT All | AND All Keys / NOT None / OR Any Key / NOT All (`selective_logic` 0–3); a primary key is always required | Lumiverse codes 0–3 are `and_all`, `not_any`, `and_any`, `not_all`; SillyTavern's `selectiveLogic` codes differ, so converters translate them |
| `order` | Order, default 100, lower earlier; also decides budget trimming | Order value; entries are placed by Priority (higher first), then Order value (lower first) | Lore `order` alone sets the placement order; Lumiverse sorts by priority first |
| `priority` | — | Priority; Min Priority cut-off (constants exempt) | Marinara keeps Constant entries first, then entries matching the latest messages, then the rest by Order, skipping any that do not fit; Min Priority has no Lore field |
| `probability` | Probability %, default 100 | Probability % behind a Use Probability toggle (on by default) | ×1/100 |
| `group` | Group: one entry per reply | Group, Group Weight, Group Override (applied after probability) | Marinara's guide documents no weights; its code draws by `groupWeight` (default 100) and takes the lowest Order when all weights are 0 |
| `timing` | Sticky, Cooldown, Delay, **Ephemeral** (counts activations) | Sticky, Cooldown, Delay | Ephemeral counts activations: `timing.max_activations` (7.2). SillyTavern-style delay is `window.min_messages`. Marinara Delay is close to it: the guide describes a gate on chat length, while the code counts down once per generation from the entry's first scan in the chat. Lumiverse Delay (the keyword present for N consecutive turns) has no Lore field |
| `placement` | Before character definitions (default) / After character definitions / @ Depth (default 4, role default System) / Outlet (codes 0, 1, 2, 7) | Before / After Main Prompt, Before / After Author's Note, At Depth (with role), Before / After Example Messages, At Marker, Outlet Only (codes 0–8) | Marinara maps 1:1 to Lore `before_character` / `after_character` / `at_depth` / `named`; its code 2 is @ Depth, not SillyTavern's 2, and its SillyTavern import maps 2–4 to @ Depth and 5–6 to After character definitions. Lumiverse codes 0–6 match SillyTavern's `position` 0–6 (the Author's Note positions map to `author_note_top` / `author_note_bottom`); 7 is At Marker (no direct Lore slot) and 8 is Outlet Only (Lore `named`, name in `outlet_name`), while SillyTavern's outlet is 7, so converters translate 7 ↔ 8. Any activated Lumiverse entry with an `outlet_name` also feeds `{{outlet::name}}`. The Lumiverse editor offers 0–4, 7 and 8; 5 and 6 still work |
| `scan.depth` | book Scan Depth, default **2**, 0 = whole chat; per-entry Scan Depth (empty = the book's, 0 = whole chat) | Global Scan Depth, default **unlimited**; per-entry override | Lore default 2; per-entry depth does not limit Lumiverse vector retrieval |
| `scan.max_recursion` | Recursive (default **off**), Max Depth 1–10, default 3; per-entry Recursion (default **off**) | Max Recursion Passes, default 3 | Marinara recursion needs Recursive on the book and Recursion on the entry; an entry with Recursion off (`preventRecursion: true`) is `recursion.can_trigger: false` |
| `scan.budget` | Token Budget per book (default 2048) and per chat (default 8192); 0 = none | Max Token Budget, default unlimited; constants never dropped | Lore has per-book and merged budgets (6, step 8), and Marinara's per-chat budget is the chat's budget (6.10); `always` entries can be dropped unless `budget_exempt`, which converters set for engines that never drop constants |
| `budget.max_entries` | Entry Limit per book (1–1000, default 100) | Max Activated Entries (constants count but are never evicted) | per book and merged; `budget_exempt` entries don't count |
| `retrieval` | Vectors (per book), Vector Limit (default 10), No Vector per entry | vectorized entries | retrieval is evidence (6.3), supplied as input in conformance cases |
| `activation.when` | Decision activation: a Decision model judges a yes/no statement; **Require** filters an entry that already qualifies, **Trigger** is an extra activation route | — | Require: an agent writes a verdict variable (State §3.6) that `activation.when` reads; Trigger has no equivalent, since a condition never adds a route (7.2) |
| — | — | `wi-exclude` regions skipped by scanning | no Lore equivalent |
| book scope | Global / Linked (character, persona) / per chat; lorebook sets | world books | Marinara: a book cannot be both global and linked; a book left out of one chat is the chat's `exclude` (6.10) |

### 7.2 Conditions, effects and limits

State-gated lore in other engines, and what it becomes (informative; compiled from the research behind MORS State,
December 2026; corrections welcome from maintainers). A condition the target can't express
falls under the rule of section 7: the entry is written disabled, or left out, and reported. Effects the target
can't follow only keep state from changing, and are reported.

| Existing practice | Lore 0.2 |
|---|---|
| Marinara Engine `activationConditions` (`[{field, operator, value}]`, operators `equals`, `not_equals`, `contains`, `not_contains`, `gt`, `lt`), read against its game state | `activation.when` over the declared variables that hold those fields (`==`, `!=`, `contains()`, `not contains()`, `>`, `<`), joined with `and`; Marinara lets the conditions pass when there is no game state, while a condition that reads `null` is falsy, so a converter writes `chat.x == null or …` where it must keep that |
| Marinara Engine `schedule` (`activeTimes`, `activeDates`, `activeLocations`) | `activation.when` over the variables that hold the time, date and location (`chat.location in ['docks', 'quay']`) |
| Marinara Engine "Ephemeral" N (the entry switches itself off after N activations) | `timing.max_activations: N`; with State, also `when: "activations('<id>') < N"` |
| Marinara Engine per-chat entry switches and per-chat token budget | the chat's `entries` and `budget` (6.10) |
| Saucepan: a lorebook's starting on/off switch and its "flip when" condition | `book.when`: the condition for a book that starts off, `not (…)` for one that starts on |
| Saucepan: a chapter's starting switch and "flip when" condition | the chapter's entry's `activation.when`, in the same form. MORS State §17.2 also names a group's `when`, which fits chapters that already form one inclusion group; a group also lets only one member win, so it does not fit a switch shared by chapters that may all fire (11) |
| Talemate pin conditions (AND/OR groups over game state) | `activation.when` with `and`, `or` and parentheses |
| Content wrapped in `{{if}}` on a variable (SillyTavern, Risu, Lumiverse) | `activation.when`, so the gate is a decision and the closed entry costs no budget |
| Lore that writes state when it fires (Vertep's revealed secrets, a counter of visits) | `effects` (6.12) |
| Character, persona and tag filters (SillyTavern), tag gates and `nameBlock` (JanitorAI) | no field: they read the card and the persona, not state; kept in `extensions` and handled by the rule of section 7 |

## 8. Conformance tests

Conformance cases use the `mors.lore.case` format, described with the other fixture formats in
[`tests/FORMAT.md`](../../../tests/FORMAT.md). A case holds every input of one generation and the expected
decisions:

- `policy` (portable unless stated); `books`: bindings `{binding, rank, kind, book}` (the book inline or by path);
- `chat` (the path before the generation, with the activation history, 6.4), `greeting`, `message_count`, and
  `sources` (character, persona and scenario text, given as scanned);
- `evidence`: retrieval evidence (6.3), if any;
- `seed` (as in Preset §7.7), `cost`, `budget` (the run's merged budget) and `context` (the host's context size);
- what the host prompt places (`placed`, `author_note`) and the names for substitution (`names`);
- `lore`: the chat inputs (6.10);
- with MORS State: `engine` (the engine's state level; a case without it is run by an engine without State),
  `preset` (the State members of the chat's preset), `state` (the snapshot the conditions read) and `global`;
- `expect`: the entries per slot in order, the slot texts, the decision of any listed entry in MORS Trace 0.2
  vocabulary with the reasons of 6.9, the entries that must have no decision, the addressed rolls, the pass count,
  the budget used (Trace `budget.used`), diagnostics, and, with MORS State, the lore part (6.12) and the state it
  leaves for the assembly's templates.

Comparison rules are in `tests/FORMAT.md`. Cost functions: `{"kind": "codepoints/4"}` costs ⌈n ÷ 4⌉, where n is the
number of code points of the entry's content after name substitution, as written (not normalised); `fixed` costs
are listed for every entry (`tests/FORMAT.md`). The cases for this version are in `tests/lore/cases-0.2/`; the cases
in `tests/lore/cases/` hold for 0.1 books, which keep their meaning (3.3).

Cases never depend on a model's tokenizer or on a live retriever. This format is also the first deterministic
component of the agentic RP benchmark: it checks that the harness gives the model the right lore, separately from
what the model does with it.

## 9. State (MORS State 0.1)

MORS Lore 0.2 is the host of [MORS State 0.1](../../state/0.1/spec.md) for lorebooks. State §15.2 describes this
host, and State's rules apply as written there. This section only says where each part that State §15 asks a host to
define sits in this document:

1. **Declarations**: `book.state` (3), with State's members. The book's key is `book.state.namespace` (State §4.1);
   a book that names a namespace but declares no variables owns none. `book.state.level` names the lowest state level
   the book supports, as State §8.2 writes it; an engine below it runs the book and reports `state.level`.
2. **Writers**: entry effects, staged into the generation's lore part (6.12); the book's captures, which write as
   `lore:<key>` (`lore` for a book without a namespace) and join the capture order after the preset's, books in owner
   order (State §6.6, §15.2).
3. **Reads**: the three conditions, and a book capture's `when` (6.11).
4. **Capture sources**: `reply`, `user` and `greeting`, on the messages and texts that the host of replies gives them
   (State §6.4, §15.1 item 4).
5. **Messages**: lore runs once per generation (6); a continue replaces the target's lore part (6.12, State §7.3).
6. **Diagnostics**: State's static checks are `lore.invalid` with State's check names, and a condition's load error
   is `logic.parse` (3.1); the ids are those of 6.8 and State §14.

An engine without State runs a 0.2 book as 4.2 says. Saucepan Playbooks, JanitorAI scripts and Marinara Engine's
Decision activation show the demand that State answers; a judged condition is an agent's verdict, a variable that
conditions read (State §3.6). Character, persona and tag filters (SillyTavern), and JanitorAI tag gates and
`nameBlock`, read the card and the persona, not state: they still have no field, and converters keep them in
`extensions` (7, 7.2).

## 10. Example

```json
{
  "format": "mors.lore",
  "version": "0.2",
  "book": {
    "name": "Harbor Town", "language": "en", "license": "CC-BY-4.0",
    "state": {
      "namespace": "harbor",
      "level": "S2",
      "uses": [ { "namespace": "chat", "variables": ["hour"] } ],
      "variables": [
        { "name": "mill_visits", "type": "number", "default": 0, "min": 0, "integer": true },
        { "name": "ghost_seen", "type": "bool", "default": false }
      ]
    }
  },
  "scan": { "depth": 4, "include_names": true, "sources": ["chat"], "whole_words": true, "max_recursion": 2 },
  "groups": [ { "name": "night", "when": "chat.hour >= 21 or chat.hour < 5" } ],
  "entries": [
    { "id": "places", "title": "Places", "content": "" },
    {
      "id": "mill", "parent": "places", "title": "The Old Mill",
      "content": "The old mill burned down ten winters ago; locals say the miller's ghost still grinds at night.",
      "activation": {
        "mode": "triggered",
        "triggers": [ { "type": "keyword", "keys": ["mill", "miller"] } ],
        "secondary": { "logic": "not_any", "keys": ["windmill"] },
        "emits": ["ghost-lore"]
      },
      "order": 100, "priority": 5,
      "effects": [ { "op": "add", "var": "state.harbor.mill_visits", "value": 1 } ]
    },
    {
      "id": "ghosts", "title": "Ghosts",
      "content": "Ghosts in Harbor Town can't cross running water.",
      "activation": {
        "mode": "triggered", "triggers": [ { "type": "tag", "tag": "ghost-lore" } ],
        "group": { "names": ["night"] },
        "timing": { "max_activations": 3 }
      },
      "placement": { "slot": "at_depth", "depth": 2, "role": "system" },
      "effects": [ { "op": "set", "var": "state.harbor.ghost_seen", "value": true } ]
    }
  ]
}
```

At 22 o'clock (`chat.hour` 22 in the snapshot), the chat "Tell me about the old mill." activates `mill` (key
`mill`); once admitted, it stages an `add` to `state.harbor.mill_visits` in the reply's lore part. `ghosts` is woken
in pass 1 by the tag `ghost-lore`: the condition of the group `night` holds at that hour, and the entry has been
admitted fewer than three times on the path, so it is a candidate and wins its group of one. At noon `ghosts` stops
at eligibility (`state_condition`) whatever the chat says; after three admissions it stops with `max_activations`. An
engine without State suppresses `ghosts` (`lore.unsupported`, feature `when`), and delivers `mill` without its effect
(feature `effects`). With "the old mill near the windmill", `mill` is removed by its secondary filter (`windmill`
present), so nothing activates and nothing is staged.

## 11. Open questions

Decided in MORS Lore 0.1 (revisions 1 to 9): see [its section 11](../0.1/spec.md#11-open-questions). Every decision
there holds in 0.2.

- **Q11** Should `max_entries` count `budget_exempt` entries? (0.1 and 0.2: no.)
- **Q12** Native annexes for engines other than SillyTavern: who writes and maintains them?
- **Q13** A regex form of `KeyPattern`, usable in `secondary` as well as in triggers? (0.1 and 0.2: no; a converter
  reports the loss, section 7.)

Raised by this draft:

- ~~**L2-Q1. A group as a switch.**~~ **Decided (2026-12-26): each entry's own condition.** A group is also an
  inclusion group, of which at most one member is activated (step 6), so a switch shared by chapters that may all fire
  can't be a group: a chapter's switch maps to its entries' `activation.when` (7.2). A later version may still let a
  group hold a condition without selection (a set, or `select: "all"`) if authors ask for one.
- **L2-Q2. Trace.** *Partly decided (2026-12-26):* MORS Trace 0.3 now lists `max_activations` and `state_condition`
  among its eligibility reasons. It still records neither the reads of conditions nor the lore part (State §17.3 item
  6 proposes both), and has no place for the chat inputs (6.10): those wait for a later Trace revision.
- **L2-Q3. Checks without State.** 0.2 asks an engine without State to find a condition's load errors and State's
  static checks (6.8), so that the same entries are invalid in every engine, as Lore 0.1 does for profiles. That asks
  a Keyword engine to parse MORS Logic and State declarations. The other way, an engine without State would suppress
  every entry with a condition and leave the checks to validators.
- **L2-Q4. Two namespaces.** `book.namespace` (Lore: shared tags and groups, 6.6) and `book.state.namespace` (State:
  the key of the book's variables) share a word and nothing else (3). Should a later version rename one of them?
- **L2-Q5. A book left out.** 0.2 leaves a book out of the chat entirely (6.10): no lore and no state. Should a chat
  also be able to leave out a book's entries only, keeping its state and captures? Switching every entry off does
  that today, one entry at a time.
- **L2-Q6. Schema failures in `book.state`.** A malformed declaration fails the schema outside `entries`, so the
  whole book is not bound (3.1), while a declaration that fails one of State's static checks is only skipped. Should
  a schema failure inside `book.state` skip that declaration only?
- **L2-Q7. `effects` without State.** 0.2 reports `lore.unsupported` (`effects`) for each admitted entry with effects
  (4.2). Once per book at load would be quieter and say as much.
- **L2-Q8. Paths of `lore.invalid`.** Lore 0.1 gives `lore.invalid` no normative `path`, and 0.2 keeps that for
  State's checks (6.8), while State §14 gives its own codes one. Should `lore.invalid` carry a `path` (the member
  that breaks the rule, `/book/state/variables/2/enum`), so that every static finding of a book points somewhere?

## Annex A. `native:sillytavern` notes (informative)

Known differences between SillyTavern's World Info and the portable rules. A row is *pinned* when a native snapshot
shows it. The snapshots so far come from SillyBunny 3021edcae, a SillyTavern fork (`native:sillybunny@3021edcae`,
`tests/lore/native/sillybunny/`). A pin from a fork shows that build's behaviour; a `native:sillytavern@<version>`
snapshot confirms it for SillyTavern itself. Other rows come from reading the engine's source and are still to be
pinned. A row moves to a note of its own only when a fork is shown to differ from SillyTavern itself.

| Topic | Portable (Lore) | SillyTavern | Pinned by |
|---|---|---|---|
| Probability vs groups | roll before groups | groups are resolved first, then the winner rolls; a winner that fails its roll leaves the group without a member in that pass | — |
| Budget overflow | skip and continue | the walk stops at the first entry that does not fit; entries marked to ignore the budget are still admitted after it | `sillybunny-wi-budget-01` |
| Budget order | `budget_exempt`, `always`, `priority`, `order` ascending | entries are walked by `order` descending (no priority field); sticky entries first; entries marked to ignore the budget keep their place in the walk, and their text counts against the entries after them | direction: `sillybunny-wi-budget-01` |
| Word boundaries | Unicode L/N/M/Pc; no-space scripts never block | only an ASCII word character (`[A-Za-z0-9_]`) next to the match blocks it, so `мир` matches inside `мирный`; a key containing whitespace matches anywhere | `мир`: `sillybunny-wi-keys-01` |
| Case and normalisation | NFC; Unicode default case folding | lower-casing, no normalisation (`straße` ≠ `STRASSE`) | — |
| Regex keys | ECMAScript with `u`, portable rules (MORS Logic §7); otherwise a static error | JavaScript regular expressions with the key's own flags; no portability check | — |
| Recursion limit | `max_recursion` N = passes after the direct scan; 0 = off | a step limit counting the direct scan (N steps = Lore N − 1); 0 = no limit; recursion off is a separate setting; converters map N → N − 1, 0 → `"unlimited"`, off → 0 | — |
| Recursion and budget | the budget once, after the last pass; the lore buffer holds every activated entry that may trigger, admitted or not | the budget in each pass; the text of every entry that passed its roll in a pass, admitted or not, feeds the next pass (unless the entry prevents recursion); an overflow ends ordinary recursion, but remaining `delayUntilRecursion` levels still run | — |
| Groups across books | local unless books share a namespace | group names are shared by all books | — |
| Entries in several groups | a winner is taken out of the groups not yet resolved, so it never loses another; name order within each scope (step 6) | the order groups are met; a loser of any group leaves all; a group can end empty | — |
| Group losers in later passes | not examined again (step 7) | can become candidates again in a later pass, unless an entry admitted in an earlier pass has exactly that `group` value (a winner with `group: "a, b"` does not close group `a`) | — |
| Zero total weight in a group | no value is drawn; the first survivor in (binding rank, id) order wins (6.7) | a value is still drawn, and the first member in scan order wins (`order` descending: chat books, then persona books, then the others as the insertion strategy merges them); the entry editor keeps weights at 1 or more, so only imported books reach this | — |
| Timers | `sticky`, `cooldown` in generations, derived from the path (6.4) | `sticky`, `cooldown`, `delay` in chat messages; sticky and cooldown state stored in chat metadata | — |
| Name prefix in the scan buffer | `"Name: "` | `"Name: "` when names are included (the default); a `\x01` marker starts every message and every extra block (scan sources, injected text, recursion text), with or without names | — |
| Min Activations | — | scans back past the depth until enough entries activate | — |
| Ties in insertion | `order`, rank, `id` | equal `order`: reverse activation order (later passes first; within a pass, the later entry first) | `sillybunny-wi-keys-01`, `sillybunny-wi-recursion-01` (one book) |

Value codes, for converters: `position` 0–7 is `before_character`, `after_character`, `author_note_top`,
`author_note_bottom`, `at_depth`, `before_examples`, `after_examples`, `named` (with `outletName`); `selectiveLogic`
0–3 is `and_any`, `not_all`, `not_any`, `and_all`; `role` 0–2 is `system`, `user`, `assistant`.

## Changelog

- **2026-12-26, round 6.** Based on MORS Lore 0.1 revision 10: books without a rank among books with one take their
  position in the usual order (6.5). MORS Trace 0.3 now has the reasons `max_activations` and `state_condition`
  (L2-Q2, partly decided).
- **2026-12-26, first draft.** MORS Lore 0.1 revision 9, with what MORS State 0.1 §17.2 asks of Lore 0.2 (the host
  that State §15.2 describes) and the chat inputs decided with the MORS Chat 0.1 draft (C-Q10):
  - `version: "0.2"`; 0.1 books are still read, with their 0.1 meaning (3.3);
  - `book.state` (State's declarations and captures, `level` with the window form) replaces the reserved member;
    `book.when`, a top-level `groups` list (`name`, `when`), `activation.when` as a condition, and entry `effects`
    (3);
  - `timing.max_activations`, a limit read from the activation history that needs no State, with the eligibility
    stop `max_activations` (6.4, 6.9);
  - conditions read the snapshot once per run, through the roots `chat`, `state`, `global` and three `history`
    counts, with State's host functions and `activations()`; a falsy one stops an entry at eligibility with
    `state_condition`, on every route (step 3, 6.9, 6.11);
  - effects are staged into the generation's lore part, all or nothing per entry (6.12);
  - chat inputs: the books a chat leaves out, its budget and its entry switches (6.10);
  - `when`, `effects` and `captures` are features of `lore.unsupported`, and an engine without State runs a 0.2 book
    as 4.2 says; State is not a profile, and a claim names it (4.1, 4.3);
  - static checks for conditions and State's checks inside `book.state` (3.1); no reserved-name check inside
    `book.state`, conditions or effect values (3.2); the codes and ids of 6.8;
  - mappings of Marinara Engine's activation conditions, schedule, "Ephemeral" count, per-chat switches and budget,
    and Saucepan's switches (7, 7.1, 7.2);
  - section 9 points to MORS State; section 11 keeps Q11 to Q13 and asks L2-Q1 to L2-Q7.
