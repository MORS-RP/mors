# MORS Lore 0.1 — draft

Part of **MORS — Measurable Open Roleplay Standard**.

Status: **draft for discussion**, 2026-12-22. Errata from two independent reviews are applied; a full revision (0.2)
is pending.
Machine-readable schema: [`schemas/lore/0.1/schema.json`](../../../schemas/lore/0.1/schema.json).

Key words MUST, SHOULD, MAY are used as in RFC 2119.

---

## 1. Goals and non-goals

Goals:

1. **One file that every engine can read**, from keyword engines (SillyTavern, Risu, Chub, Wyvern, Agnai)
   to scripted ones (JanitorAI) and retrieval-only ones (Saucepan). Each reads as much as it supports.
2. **Defined behaviour, not just defined fields.** V2/V3 standardised the field names and left matching and
   insertion "up to the application". Lore 0.1 specifies the activation algorithm, so two conforming engines given the
   same chat, book and seed activate the same entries in the same order.
3. **Losses are explicit.** A consumer declares which profile it implements; anything above that profile is
   preserved but not executed, and the consumer can say so.
4. **Superset of Character Card V2/V3 lorebooks.** Every V2/V3 `character_book` converts to Lore without loss of
   behaviour that V2/V3 actually define.
5. **Conformance tests are part of the standard** (section 8).

Non-goals for 0.1:

- Story state (variables, rules, scripts). Reserved as a separate module (section 9). The only state 0.1 knows is
  the timed-effects bookkeeping in the Extended profile.
- Prompt assembly. Where a slot sits in the final prompt belongs to the future preset standard; 0.1 only names
  the slots (section 5).
- Executable code inside a lorebook.

## 2. Design decisions (and why)

| # | Decision | Reason |
|---|---|---|
| D1 | **Two layers: Lore and Activation.** An entry is lore (content and metadata); how it gets selected lives in a separate `activation` object. | Saucepan separates lore from rules, JanitorAI mixes them into code, and ST/V2 mix them into fields. Splitting the two lets a retrieval-only engine take the Lore layer and honestly ignore the rest. |
| D2 | **No control syntax inside `content`.** V3 `@@decorators` convert to structured fields on import. | If an engine doesn't know a decorator, `@@depth 4` ends up in the prompt verbatim. ST supports 2 of ~20 V3 decorators. |
| D3 | **`order` and `priority` are separate and have fixed directions.** `order`: lower is placed earlier. `priority`: higher survives budget cuts. | V2 already separates them, but with the opposite word sense ("lower priority value = discarded first"), and V3 lets budget fall back to `insertion_order` when `priority` is absent. ST has no priority and cuts by order. JanitorAI's own docs give opposite directions for "priority" in two articles. |
| D4 | **Probability is a number in [0, 1].** | ST uses 0–100, JAI Advanced uses 0–1 or "40%", and a real exporter passes 0.4 into ST's 0–100 field. |
| D5 | **Every entry has a stable string `id`.** | ST keys entries by uid in an object, V2 uses an array with an optional numeric id, and Risu ids are optional strings. References (`parent`, tags, conformance expectations) need stable ids. |
| D6 | **Explicit chaining (`emits` tags) alongside text recursion.** | JAI Advanced's tag triggers are deterministic and debuggable; ST-style recursion ("a key appears in another entry's text") is kept for compatibility. |
| D7 | **Matching is Unicode-aware and specified.** | JAI Advanced normalises text to `[a-z0-9 ]`, which silently drops Cyrillic and CJK. Whole-word matching is undefined for languages without spaces. |
| D8 | **Unknown data survives.** Vendor data goes to namespaced `extensions` (`"x-st"`, `"x-risu"`, …) and MUST be round-tripped. | Same rule as V2 `extensions`, which the ecosystem already follows. |
| D9 | **Conformance profiles instead of all-or-nothing.** | No engine implements everything (ST: 2 of ~20 V3 decorators; JAI: no depth/roles; Saucepan: no keys). |

## 3. File shape

```ts
type OpenLorebook = {
  format: "mors.lore";             // MUST
  version: "0.1";                  // MUST; minor bumps are backward compatible
  book: BookMeta;
  scan?: ScanSettings;             // book-level defaults (Keyword profile and up)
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
  tags?: string[];
};

type Entry = {
  // ---- Lore layer (Core profile) ----
  id: string;                      // MUST, unique within the book
  title?: string;                  // human label; MAY be used by retrieval engines; never inserted by itself
  content: string;                 // MUST; the only text inserted into the prompt
  parent?: string;                 // id of another entry => chapters/subchapters (organisation only)
  enabled?: boolean;               // default true; false => never activated, in any profile
  comment?: string;                // author notes, never sent to the model
  language?: string;               // overrides book.language
  tags?: string[];                 // organisation/search; NOT activation tags (see `emits`)

  // ---- Activation layer (Keyword / Extended profiles) ----
  activation?: Activation;         // absent => engine decides (retrieval) or treat as mode "triggered" with no triggers
  placement?: Placement;           // absent => slot "after_character"
  order?: number;                  // default 100; lower is placed earlier within a slot
  priority?: number;               // default 0; higher survives budget cuts first

  extensions?: Record<string, unknown>;
};

type Activation = {
  mode: "always" | "triggered" | "manual";   // manual = only via an explicit user/agent action
  triggers?: Trigger[];            // OR: any matching trigger makes the entry a candidate
  secondary?: {                    // optional filter applied after a trigger matched
    logic: "and_any" | "and_all" | "not_any" | "not_all";
    keys: KeyPattern[];
  };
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
  window?: { min_messages?: number; max_messages?: number };  // chat length gates
  timing?: { sticky?: number; cooldown?: number; delay?: number };  // in messages  (Extended, stateful)
  scan?: Partial<ScanSettings>;    // per-entry override
  budget_exempt?: boolean;         // default false
};

type Trigger =
  | { type: "keyword"; keys: KeyPattern[] }
  | { type: "regex"; pattern: string; flags?: string }    // ECMAScript syntax, flags subset "imsu"
  | { type: "tag"; tag: string }                         // fires when another activated entry emits it
  | { type: "semantic"; query?: string };                // engine-defined similarity; non-deterministic

type KeyPattern = string | {
  text: string;
  case_sensitive?: boolean;        // default false
  whole_words?: boolean;           // default: scan.whole_words
};

type ScanSettings = {
  depth: number;                   // last N chat messages scanned; default 4
  include_names: boolean;          // prefix each message with "Name: "; default true
  sources: Array<"chat" | "character" | "persona" | "scenario" | "lore">;  // default ["chat"]
  whole_words: boolean;            // default true
  max_recursion: number;           // recursion passes after the first; default 3; 0 = off
  budget?: { tokens?: number; context_fraction?: number };   // either; tokenizer is the consumer's
};

type Placement =
  | { slot: "before_character" | "after_character" | "before_examples" | "after_examples"
            | "before_scenario" | "after_scenario" }
  | { slot: "at_depth"; depth: number; role?: "system" | "user" | "assistant" }
  | { slot: "named"; name: string };   // a named outlet the preset places (ST "outlet")
```

## 4. Conformance profiles

A consumer MUST state its profile. A producer SHOULD write data in the lowest profile that expresses the intent.

| Profile | Must implement | Typical engine |
|---|---|---|
| **Core** | Read `entries[].{id,title,content,parent,enabled}`; preserve everything else on re-export. Selection is engine-defined (retrieval, "all", or manual). | Saucepan-style retrieval |
| **Keyword** | Core + `mode` always/triggered, `keyword` triggers, `secondary`, `window`, `scan` (depth, names, whole_words, case), `order`, `priority`, `budget`, slots `before_character`/`after_character`, and the algorithm in section 6. | V2 readers, Agnai. (Chub also needs secondary logic modes and probability, i.e. part of Extended.) |
| **Extended** | Keyword + `regex` and `tag` triggers, `emits`, recursion, `probability`, `group`, `timing`, all slots including `at_depth` with roles and `named`. | SillyTavern, Risu |

`semantic` triggers are allowed in any profile but are **excluded from conformance tests** (non-deterministic).
A consumer that doesn't support a placement slot MUST fall back to `after_character` and SHOULD report it.

## 5. Placement slots

Slots name positions relative to the character definition; the preset (future standard) decides where those sit.
Within one slot, entries are joined with `"\n"` in ascending `order`, ties broken by `id` (codepoint order).
`at_depth` with depth `d` inserts the content as a message `d` messages above the end of chat history
(0 = after the last message), with the given role (default `system`).

## 6. Activation algorithm (normative for Keyword and Extended)

Input: the book(s), the chat (messages with author names), character/persona text if `sources` asks for it, the
generation's message count, timed-effect state (Extended), and a random source. For conformance the random
source is the seeded PRNG defined in the test format (section 8).

1. **Scan buffer.** Take the last `depth` chat messages. If `include_names`, each is `"{name}: {text}"`.
   Join them with `"\n"`. Append the text of every other listed source, each on its own line.
2. **Normalisation.** Apply Unicode NFC to the buffer and the keys. For case-insensitive keys compare with
   Unicode default case folding. Whole-word match means the match is not adjacent to a character of category
   L, N or M (Unicode letters, numbers, marks). `whole_words` SHOULD be false for scripts without word separators
   (open question Q2).
3. **Candidates.** An entry is a candidate when `enabled` is true and:
   `mode == "always"`, or `mode == "triggered"` and at least one `keyword`/`regex` trigger matches the buffer.
   `manual` entries become candidates only by explicit request.
4. **Filters,** in this order; failing any one removes the candidate:
   `secondary` logic → `window` (message count within `[min_messages, max_messages]`) →
   `timing.delay` / `cooldown` (Extended).
   An entry that is currently **sticky** is a candidate regardless of steps 3–4 and skips probability.
5. **Probability** (Extended): roll once per candidate per generation; keep it if `roll < probability`.
   This happens **before** group selection, so a failed roll cannot win a group (open question Q1).
6. **Groups** (Extended): for every group name, keep exactly one of the surviving members.
   `score`: keep the members with the most matched keys and triggers, then apply `weight`.
   `order`: highest `order` wins. `weight`: weighted random by `weight`.
   An entry in several groups that wins one is removed from the others. Groups are resolved in group-name
   codepoint order.
7. **Chaining and recursion** (Extended): collect `emits` from the activated set and make every entry with a
   matching `tag` trigger a candidate. Append the content of activated entries whose `recursion.can_trigger` is
   true to a *lore buffer*; entries with `triggerable_by_lore` may match keywords there. Repeat steps 3–7 for new
   candidates only, at most `max_recursion` times. Entries already activated are never activated twice.
8. **Budget.** Sort the activated set by `budget_exempt` first, then `mode == "always"`, then `priority` descending,
   then `order` ascending, then `id`. Add entries in that sequence while the token cost fits the budget;
   `budget_exempt` entries always fit. Token counting uses the consumer's tokenizer, so budget cut-offs are only
   comparable within one tokenizer (open question Q6).
9. **Placement.** Group the surviving entries by slot, sort within each slot as in section 5.
10. **Timed effects** (Extended): after the generation is accepted, start `sticky` / `cooldown` for each newly
    activated entry. Durations count chat messages. Regenerating or deleting the last message rolls the state
    back to before that message.

Multiple books (character, persona, chat, global) are merged into one candidate pool before step 3. Ids are
namespaced by book (`{book.id or name}/{entry.id}`). Merge-order policy for ties is open (Q8).

## 7. Mapping from existing formats

| Lore 0.1 | V2/V3 | SillyTavern (native) | Risu | Agnai | JanitorAI | Wyvern | Saucepan |
|---|---|---|---|---|---|---|---|
| `id` | `id` (opt.) | `uid` | `id` (opt.) | — (index) | — | `entry_id` | chapter `id` |
| `title` | `name` | `comment` | `comment` | `name` | `name` | `comment` | chapter `title` |
| `content` | `content` (strip `@@`) | `content` | `content` | `entry` | `content` / `personality`+`scenario` | `content` | chapter `text` |
| `parent` | — | — | `folder` | — | — | — | subchapter |
| `enabled` | `enabled` | `!disable` | — | `enabled` | `enabled` | `enabled` | — |
| `mode` | `constant`→always | `constant` | `alwaysActive` | — | no keys→always | `constant` | (Core only) |
| keyword keys | `keys` | `key` | `key` (comma string) | `keywords` | `keys` / `keywords` | `keys` | — |
| regex | `use_regex` | `/…/` keys | `useRegex` | — | — | — | — |
| `secondary` | `selective`+`secondary_keys` (and_any) | `keysecondary`+`selectiveLogic` | `secondkey` | — | `requireAny/All/None`, `notAll` | `secondary_keys`+`key_logic` | — |
| `order` | `insertion_order` | `order` | `insertorder` | `weight` | list order | `insertion_order` | — |
| `priority` | `priority` | — | — | `priority` | `priority` 1..5 (Advanced) | — | — |
| `probability` | — | `probability`/100 | `activationPercent`/100 | — | `probability` (0–1 or "N%") | — | — |
| `group` | — | `group`, `groupWeight`, `groupOverride`, `useGroupScoring` | — | — | Inclusion group, Group Weight | — | — |
| `emits` / `tag` | — | — | — | — | `triggers` / `tag` (Advanced) | — | — |
| `window` | `@@activate_only_after` | — | — | — | `minMessages` / `maxMessages` | — | — |
| `timing` | `@@keep_/dont_activate_after_match` (partial) | `sticky`, `cooldown`, `delay` | — | — | — | `sticky`, `cooldown`, `delay` | — |
| `placement` | `position` / `@@depth`, `@@role`, `@@position` | `position` 0–7, `depth`, `role`, `outletName` | `@@` decorators | — | slot = personality or scenario | `position` | engine-decided |
| `scan.depth` | `scan_depth` / `@@scan_depth` | `scanDepth` | book `scanDepth` | — | `WINDOW_DEPTH` | — | — |
| `whole_words` | — | `matchWholeWords` | `fullWordMatching` | — | always (ASCII only) | `whole_words_only` | — |

V3 decorators with no Lore field (`@@is_greeting`, `@@is_user_icon`, `@@disable_ui_prompt`, `@@instruct_depth`
and Risu-only ones) are preserved in `extensions["x-ccv3"].decorators` as strings.

### 7.1 Marinara Engine and Lumiverse

Both engines are SillyTavern-like keyword engines. The fields below are taken from their user guides (UI labels,
not JSON field names) and should be checked against their import/export code before writing converters.
Sources: Marinara [overview](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/overview.md),
[entries](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/entries.md),
[token budgets](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/token-budgets.md) and
[semantic search](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/lorebooks/semantic-search.md);
Lumiverse [Keywords & Activation](https://lumiverse.chat/guides/world-books/keywords-and-activation/),
[Positions & Depth](https://lumiverse.chat/guides/world-books/positions-and-depth/),
[Advanced Features](https://lumiverse.chat/guides/world-books/advanced-features/) and
[Creating Entries](https://lumiverse.chat/guides/world-books/creating-entries/).

| Lore 0.1 | Marinara Engine | Lumiverse | Difference from Lore 0.1 |
|---|---|---|---|
| `title` | entry Name | entry name | — |
| `content` | Content (prompt macros allowed) | content | Marinara expands macros beyond `{{char}}`/`{{user}}` (Q5) |
| `comment` | — (Description is read only by the Knowledge Router agent, never by the main model) | Comment | Marinara Description is an agent hint, not an author note; preserve it in `extensions` |
| `parent` | entry folders (nestable, each with an enable switch) | — | a disabled folder stops its entries; Lore `parent` is organisation only, so converters must set `enabled: false` on the children |
| `enabled` | Enabled; plus per-chat entry switches | enabled | per-chat overrides have no Lore field |
| `mode` | entry type Normal / Constant / Selective | constant | Selective = `triggered` + `secondary`; Constant still obeys timing and probability, as Lore `always` does |
| keyword keys | Primary Keys (chips) | primary keywords (comma list) | — |
| `whole_words` | Whole Words, default **off** | Match Whole Words, default **off**; global force switch | Lore default is `true` |
| `case_sensitive` | Case Sensitive, default off | Case Sensitive, default off; global force switch | — |
| regex | Regex toggle | Use Regex | — |
| `secondary` | Selective + AND Any / AND All / NOT Any / NOT All | AND / **OR** / NOT / NOT All | Lumiverse OR (primary or secondary) has no Lore equivalent; Lumiverse has no AND All |
| `order` | Order, default 100, lower earlier; also decides budget trimming | Order value, lower first within a position and depth | — |
| `priority` | — | Priority; Min Priority cut-off (constants exempt) | Marinara keeps Constant entries first, then entries matching the latest messages, then the rest by Order, skipping any that do not fit; Min Priority has no Lore field |
| `probability` | Probability %, default 100 | Probability % behind a Use Probability toggle | ×1/100; Lumiverse rolls before delay/cooldown checks (Lore checks them first) |
| `group` | Group: one entry per reply | Group, Group Weight, Group Override (applied after probability) | Marinara guide documents no weights or selection mode |
| `timing` | Sticky, Cooldown, Delay, **Ephemeral** (counts activations) | Sticky, Cooldown, Delay | Ephemeral is stored state with no Lore field (Q10). Lumiverse Delay means the keyword must appear for N consecutive turns, not Lore's minimum chat length |
| `placement` | Before character definitions (default) / After character definitions / @ Depth (default 4, role default System) / Outlet | Before / After Main Prompt, Before / After Author's Note, At Depth (with role), Before / After Example Messages | Marinara maps 1:1 to Lore `before_character` / `after_character` / `at_depth` / `named`. Per the Lumiverse Positions & Depth guide, its Author's Note positions have no Lore slot and it lists no named outlet; its position codes 0–6 match SillyTavern's `position` 0–6, so a converter can reuse that mapping |
| `scan.depth` | book Scan Depth, default **2**, 0 = whole chat | Global Scan Depth, default **unlimited**; per-entry override | Lore default 4; per-entry depth does not limit Lumiverse vector retrieval |
| `scan.max_recursion` | Recursive (default **off**), Max Depth 1–10, default 3 | Max Recursion Passes, default 3 | Marinara recursion is opt-in per book |
| `scan.budget` | Token Budget per book (default 2048) and per chat (default 8192); 0 = none | Max Token Budget, default unlimited; constants never dropped | Lore has one budget over the merged pool and can drop `always` entries; Marinara also has per-book caps |
| — | Entry Limit per book (1–1000, default 100) | Max Activated Entries (constants count but are never evicted) | Lore has no entry-count cap |
| `semantic` trigger | Vectors (per book), Vector Limit (default 10), No Vector per entry | vectorized entries | Marinara adds meaning matches alongside keywords; Lumiverse describes vector matching as used instead of exact keywords (Q3) |
| — | Decision activation: a Decision model judges a yes/no statement; **Require** filters an entry that already qualifies, **Trigger** is an extra activation route | — | no Lore equivalent; an LLM-judged condition (Q3, section 9) |
| — | — | `wi-exclude` regions skipped by scanning | no Lore equivalent |
| book scope | Global / Linked (character, persona) / per chat; lorebook sets | world books | Marinara: a book cannot be both global and linked |

## 8. Conformance tests

A test case is a JSON file:

```json
{
  "name": "secondary not_any blocks activation (book: Harbor Town, section 10)",
  "profile": "keyword",
  "books": [ "<the Harbor Town book from section 10, inlined>" ],
  "chat": [ { "name": "User", "role": "user", "text": "Tell me about the old mill near the windmill." } ],
  "context": { "character": "", "persona": "", "scenario": "", "message_count": 1 },
  "settings": { "budget": { "tokens": 100000 } },
  "seed": 42,
  "expected": {
    "activated": [],
    "by_slot": {}
  }
}
```

Randomness uses one PRNG named by the suite (proposal: SplitMix64 seeded with `seed`, one draw per decision,
decisions taken in the order the algorithm visits them). Budget tests use a reference tokenizer declared in the
suite, or character counts, so results don't depend on the engine's model.

This test format is also the first deterministic component of an agentic RP benchmark: it checks that the
harness gives the model the right lore, separately from what the model does with it.

## 9. Reserved: state module (0.2+)

Saucepan Playbooks (variables, rules before/after a reply, LLM-judged conditions, Lua) and JanitorAI scripts show
real demand for story state. Lore reserves `book.state` and `activation.when` (a condition over state variables)
and defines nothing in them. Design questions: declarative rules vs a sandboxed language, LLM-judged conditions
and their reproducibility, and rollback on regenerate.

## 10. Example

```json
{
  "format": "mors.lore",
  "version": "0.1",
  "book": { "name": "Harbor Town", "language": "en", "license": "CC-BY-4.0" },
  "scan": { "depth": 4, "include_names": true, "sources": ["chat"], "whole_words": true, "max_recursion": 2 },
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
      "order": 100, "priority": 5
    },
    {
      "id": "ghosts", "title": "Ghosts",
      "content": "Ghosts in Harbor Town can't cross running water.",
      "activation": { "mode": "triggered", "triggers": [ { "type": "tag", "tag": "ghost-lore" } ], "probability": 0.5 },
      "placement": { "slot": "at_depth", "depth": 2, "role": "system" }
    }
  ]
}
```

## 11. Open questions

- **Q1** Probability before or after group selection? (0.1 says before; ST/JAI docs recommend 100% inside groups
  to avoid "double randomness".)
- **Q2** Whole-word matching for scripts without word separators (CJK, Thai): turn it off automatically, or use
  segmentation (ICU)?
- **Q3** Is `semantic` a trigger type, or a separate selection stage that runs after keywords? How do we test it?
- **Q4** Slots depend on the not-yet-written preset standard. Is the slot list enough, or should Lore wait for it?
- **Q5** Which macros are allowed in `content`? Proposal: only `{{char}}` and `{{user}}`, everything else literal.
- **Q6** Budget needs a tokenizer. Keep tokens (non-portable) or switch to characters?
- **Q7** Live books (Saucepan updates attached books in place) vs frozen copies: is `book.revision` enough?
- **Q8** Merge policy across character/persona/chat/global books (ST has three strategies).
- **Q9** Multilingual entries: one entry with `content` per language, or separate entries?
- **Q10** Should `timing` move to the state module, leaving Extended stateless?
