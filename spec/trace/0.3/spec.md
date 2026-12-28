# MORS Trace 0.3 — draft

Status: **draft**, 2026-12-24, changed in place with MORS Preset 0.1 revision 15 (2026-12-25: commits record their
capture part per capture) and with MORS Preset 0.1 revision 16 (2026-12-26), the host revision that adopts
[MORS State 0.1](../../state/0.1/spec.md): states with every owner's namespace and the locks, commits with every part
of State, and events for user messages, greetings, deletions, rebuilds and imports (Annex B). Changed in place again
on 2026-12-26 with MORS Preset 0.1 revision 17: MORS Lore 0.2's eligibility reasons `max_activations` and
`state_condition`, `display` as the text after the engine's sanitising, `role` only on anchors whose placement chooses
one, and a key of at least 32 bytes for digests; and again for MORS State's locks on key paths (lock paths in
`locked`, `data.lock` on `state.locked`), and on 2026-12-28 for MORS State's manual commit scope and re-reading on
edit (`scope` on `manual` events; `captures` and `commit` on `edit` events; `state.name`). It supersedes
[MORS Trace 0.2](../0.2/spec.md) revision 6; a 0.2 document reads as a 0.3 document once its `version` changes, with
the exceptions Annex B lists.
Part of **MORS — Measurable Open Roleplay Standard**. A trace describes how one generation was built: which lore
reached the model ([MORS Lore](../../lore/0.1/spec.md)), how the preset assembled the prompt and how the engine
committed the reply ([MORS Preset](../../preset/0.1/spec.md)), how chat state changed (MORS State), and what agents
did (MORS Agents, reserved here).
Schema: [`schemas/trace/0.3/schema.json`](../../../schemas/trace/0.3/schema.json) (`version: "0.3"`).
Worked examples (validated):

- [`examples/trace/lantern-turn.json`](../../../examples/trace/lantern-turn.json): a turn with an assembly and a
  commit, built from the Lantern case;
- [`examples/trace/lantern-turn.redacted.json`](../../../examples/trace/lantern-turn.redacted.json): the same turn
  as a bug report, without text;
- [`examples/trace/harbor-town.json`](../../../examples/trace/harbor-town.json): the Trace 0.2 lore example, which
  validates as 0.3 once `version` changes (`tools/validate.py` checks it so); it predates the 0.3 rules on where
  diagnostics go and what a `message` may quote (§2.8).

0.2 answered one question for every lore entry: did it reach the model, and if not, where did it stop? 0.3 asks the
same of the **whole turn**: what reached the model and why, and what the engine did with the reply. A trace is the
shared output of three things:

1. **Diagnostics and bug reports.** "Show me why the mill entry vanished on turn 14." "Why didn't the mood update?"
2. **Conformance.** Two engines given the same files, inputs and recorded model replies produce traces that agree
   (§6).
3. **The harness benchmark.** Deliveries and message origins say which facts reached which place in the request,
   before any model runs.

0.3 is a strict extension of 0.2 in its schema: every 0.2 member keeps its place, and a 0.2 document becomes a
schema-valid 0.3 document by changing `version` (unless it writes a zero-padded seed, an empty `message_id`, or a
`run.settings` member that §3.4 names with another type, which 0.3 rejects). Two meanings widen (`fired_empty`,
`includes_text`), and a few rules are new; Annex B lists them.

Key words MUST, MUST NOT, SHOULD and MAY as in RFC 2119.

---

## 1. Stage model

### 1.1 One turn

A turn is one generation. It passes through up to three stages. Each stage is a part of the turn:

```
inputs ─▶ lore ─▶ assembly ─▶ (model) ─▶ commit
          Lore §6  Preset §8      R       Preset §9, §10
```

- **Lore** (`entries`, `deliveries`, §1.2): did each entry reach the request, and if not, where and why did it stop?
- **Assembly** (`assembly`, §1.3): how the preset built the canonical message list, and where each message came from.
- **Prompt** (`prompt`, §2.5): for an engine that does not run a MORS preset, the message list it built and where each
  message came from, in place of the assembly.
- **Commit** (`commit`, §1.4): what the engine did with the reply: captures, the commit, the stored and display text.

Actions that are not generations (sending a user message, creating a greeting swipe, reprocessing, manual commits,
edits, deletions, rebuilds, imports) are **events** (§1.5). Agent runs belong to MORS Agents (§1.6).

**Whatever the engine cannot decide deterministically is an input.** The trace records it, and a replaying engine
takes it from the trace. A replaying engine applies the recorded timeouts: it skips a transform where the trace
records a timeout skip, and fails the captures where it records a capture timeout. Inputs include the model's reply
`R` and its status, the answers to agents' model calls, recorded timeouts and transport failures, the clock, whether
the host ran agents, and the user's actions (stop, swipe choice, hiding, reprocess, manual commits, edits, deletions,
rebuilds, imports). Given the same files, the same inputs
and the same recorded replies, two conforming engines under the same lore policy and the same settings (§3.4) MUST
produce the same decisions (§6). This is the replay rule of MORS Agents, applied to the whole turn.

Everything in a trace except the model's outputs is the harness. Holding the model's outputs fixed compares
harnesses; holding the harness fixed and varying the model compares models.

### 1.2 Lore stages

Every entry moves through five stages. It is **delivered** if it passes all of them, or it stops at the first one
that rejects it.

```
eligibility ─▶ match ─▶ selection ─▶ admission ─▶ placement ─▶ delivered
 (may it run?)  (did it   (did it win   (did it fit   (did the request
                trigger?)  the roll and  the budget?)  really carry it?)
                           its group?)
```

| Stage | Reasons it can stop here |
|---|---|
| `eligibility` | `disabled`, `invalid`, `delay`, `cooldown`, `window`, `generation_type`, `character_filter`, `greeting`, `manual_not_requested`, `unsupported_condition`, `routed`, `max_activations`, `state_condition` |
| `match` | `no_key_match`, `secondary_logic`, `regex_error`, `exclude_recursion`, `recursion_limit` |
| `selection` | `chance`, `group_lost` |
| `admission` | `budget_cut` (tried, did not fit), `budget_overflowed` (not tried: the policy stops after the first overflow) |
| `placement` | `unbound_outlet`, `unbound_slot`, `disallowed_role`, `dropped` |

- `max_activations`, `state_condition` (MORS Lore 0.2 §6.4, §6.11): the entry has been activated as many times on
  the path as its `timing.max_activations` allows, or a condition that covers it (its book's, a group's or its own)
  is falsy. A MORS Lore 0.1 book never stops with either.
- `invalid`: the schema or a static check made the entry invalid (MORS Lore §3.1), so it never runs. If it failed
  the `regex_pattern` check, `regex_errors` lists the failing patterns. `regex_error` (match) is for a policy
  that finds a broken pattern only when it evaluates it.
- `routed`: the producer delivers the entry through another channel (for example a memory system or an agent) and
  takes it out of the lore run.
- `dropped`: the entry was placed, but its text did not survive request assembly (for example a macro swallowed the
  outlet). Placed elsewhere than requested is **not** a stop (`placement.status: "remapped"`): a remapped role, or a
  slot that fell back (MORS Lore §5.1, §4.2). An entry with empty text keeps `status: "empty"` wherever it was
  placed (§2.4).
- `unbound_slot` also covers the entries of the Author's Note slots while the host leaves its Author's Note out
  (MORS Lore §5). They were never placed, so the reason is not `dropped`. Their `placement` has `requested` at their
  own slot and `status: "unbound"`.
- A blank outlet name is a `placement` stop, `unbound_outlet`, with `requested.anchor: "other"`.

**Policy-optional values.** A policy MAY never produce `invalid`, `delay`, `window`, `generation_type`,
`character_filter`, `greeting`, `manual_not_requested`, `unsupported_condition`, `routed`, `regex_error`,
`budget_overflowed`, `disallowed_role`, or the vias `regex`, `tag`, `semantic`, `manual`. The producer lists the
ones it does produce in `producer.capabilities` (`reason.<name>`, `via.<name>`). A conformance suite only tests
capabilities the producer claims. Under the `portable` policy, `invalid`, `window`, `greeting`,
`manual_not_requested` and `unsupported_condition` are not optional: every portable engine runs the steps that
produce them (MORS Lore §4.1, §6.9), and a producer that suppresses an entry (MORS Lore §4.2) reports it at
eligibility with `unsupported_condition`. The vias `regex`, `tag`, `semantic` and `manual` stay optional there.
The `portable` policy never produces `delay`, `regex_error` or `budget_overflowed`: it reports both bounds of
`window` with `window`, makes an entry with a broken pattern `invalid`, and skips an entry that does not fit and
continues.

An entry that passed match carries `via`: `constant`, `key`, `secondary`, `regex`, `tag`, `recursion`, `sticky`,
`semantic` or `manual`. A regex key match SHOULD be reported as `regex`; a producer that cannot tell MAY report
`key` and does not claim `via.regex`. A keyword or regex match is `secondary` when the entry has a `secondary` filter
(which it passed), else `key` or `regex`. An entry that became a candidate through retrieval evidence (MORS Lore
§6.3) is `semantic`.

`result` is one of:

- `delivered`: its text reached the request; `placement.delivery` MUST point at a delivery record;
- `fired_empty`: it passed every stage, but its text is empty where it was placed: its content is empty (a router
  that only wakes others), or a prompt transform of the preset emptied it (§2.4);
- `stopped`: with `stopped_at` and `reason`.

**Timers.** The policy says which decisions start timers (sticky, cooldown). Under the `portable` policy, a
generation's activation history is the set of entries it admitted: every entry that passed admission, including
entries then stopped at placement; a budget stop starts no timer (MORS Lore §6.4). A native policy starts timers as
its engine does: for `native:sillytavern` and the builds that MORS Lore Annex A covers, placement stops start timers
too, and budget stops don't. Timer counts are in the policy's unit: **generations** under the `portable` policy
(MORS Lore §6.4), **chat messages** under policies whose engine counts messages, such as `native:sillytavern`.

Stages are a reporting model, not an algorithm. A policy MAY evaluate in another order. It MUST report each entry at
the stage where its fate was decided.

**The portable policy.** Each step of MORS Lore §6 reports its stops at the stage and reason that the table of
[Lore §6.9](../../lore/0.1/spec.md#69-decisions-in-a-trace) gives. An entry is reported at the step that removed it, in
the pass where it became a candidate; an eligible entry that never became one is reported at match.

### 1.3 Assembly

The assembly stage follows Preset §8.1. It records the effective options, the state snapshot, every block with
whether it ran and why, every message of the canonical list with its origin, the reads, writes, random draws and
picks, the staged state, the budget removals and the prompt transforms (Preset §15).

| Block | Reasons |
|---|---|
| did not run (`ran: false`) | `invalid`, `generation_type`, `toggle_off`, `when_false` (Preset §5.1, §7.8) |
| ran (`ran: true`) | `null`, or one of `limit`, `trimmed`, `source_empty`, `empty`, `override_applied`, `override_blocked` (Preset §5.2, §5.3, §7.8, §8.3) |

A block has one reason. When several apply, it records the first in the order of its row: Preset §5.1 for the first
row, Preset §5.2 for the second.

### 1.4 Commit

The commit stage follows Preset §9 and §10. Its `status` is one of:

- `committed`: the reply was accepted. Captures ran, the commit is attached to the reply (Preset §9.5), and the
  stored and display text exist.
- `kept_stopped`: a stopped reply that the host keeps (Preset §9.3). It is stored after `stored` transforms, with no
  captures and no commit.
- `discarded`, with `reason`: `failed` (the generation failed), `stopped` (a stopped reply the host does not keep),
  `quiet` or `impersonate` (Preset §9.3). Nothing is committed and nothing is stored.

When several reasons apply, `reason` is `quiet` or `impersonate` (the generation's type) rather than `failed` or
`stopped`.

`R` is recorded on every status: it is the model's output, an input of the trace (§1.1).

### 1.5 Events

Actions that are not generations are events, in one list for the document (§2.7): `reprocess` and `manual`
(Preset §9.7, with before and after values), `edit` (an edit of a stored message, with the `stored` transforms with
`on_edit` that it re-ran, Preset §10.1), `send` (a user message as it was stored, with its captures, its commit and the
`stored` transforms that ran on it), `greeting` (a greeting swipe made, with its captures and its commit), `delete`
(with the folds it made and the messages it rolled back), `rebuild` and `import` (MORS State §9.4, §12.3),
`agent_run` (reserved, §2.11), and the optional `select_swipe`, `hide` and `fork`. A shared `seq` orders turns and
events (§3.2).

### 1.6 Agents

Agent runs, agent state and agent outputs are reserved for MORS Agents (§2.11). That module defines their shape,
and the two modules are published together. The rules of this spec that bind agents already are §1.1 (inputs),
§3.3 (modes), §3.7 (narrator content) and §6 (comparison).

## 2. File shape

```ts
type Trace = {
  $schema?: string;   // the URL of this schema, for editors; engines ignore it
  format: "mors.trace"; version: "0.3";
  producer: Producer;
  run: Run;
  turns: Turn[];                         // one per generation (3.2)
  events?: Event[];                      // actions that are not generations (2.7)
  extensions?: object;
};

type Producer = {
  name: string; version?: string;
  policy?: "portable" | `native:${string}`;  // the lore policy, e.g. "native:sillytavern@1.20.1";
                                             // REQUIRED when lore is claimed (2.1)
  deviations?: string[];                     // stable ids of documented deviations from that engine
  capabilities?: string[];                   // "reason.window", "via.regex", ...
  implements?: {                             // what the engine implements (2.1)
    lore?: { profile: "core" | "keyword" | "extended" };
    preset?: { profiles: Array<"core" | "logic" | "state" | "transforms">;
               state?: "S0" | "S1" | "S2"; library_only?: boolean; transforms?: "portable" | "native" };
    state?: { level: "S0" | "S1" | "S2"; window?: number;     // MORS State 0.1 (2.1)
              library_only?: boolean;
              hosts: Array<"preset" | "lore.conditions" | "lore.effects" | "lore.captures"> };
    agents?: object;                         // reserved (2.11)
  };
  records?: RecordKind[];                    // what this trace contains (2.1); absent: ["lore"]
};
type RecordKind = "lore" | "assembly" | "assembly.reads" | "assembly.transforms" | "assembly.units"
                | "commit" | "commit.reads" | "commit.transforms" | "events" | "prompt"
                | "agents" | `agents.${string}`;   // reserved (2.11)

type Run = {
  mode: "recorded" | "replayed" | "preview";
  seed?: string;                       // u64 decimal (3.3); REQUIRED unless mode is "recorded"
  source?: { engine: string; version?: string; format?: string };  // where the chat came from
  books: Book[];
  cost: { method: "tokenizer" | "chars" | "fixed"; tokenizer?: string; scale?: number };   // 3.8
  settings?: object;                   // effective settings, by name (3.4)
  includes_text?: boolean;             // default false; covers every text (3.7)
  includes_titles?: boolean;           // default true
  includes_keys?: boolean;             // default true (3.7)
  filter?: { refs: Ref[] };            // lore accounting narrowed to these entries (3.5)
  diagnostics?: Diagnostic[];          // load and import findings
  preset?: { id: string; preset_version?: string; digest: string };   // the preset the assembly ran
  owners?: Owner[];                    // the bound owners of MORS State, in owner order (2.2)
  inputs?: { [name: string]: string }; // digests of the other input files (3.4)
  start_state?: State;                 // the state before the first message (3.6); REQUIRED with assembly
  replayable?: boolean;                // default false (3.7)
  redaction?: { method: "length" | "hmac-sha256"; key_id?: string };  // 3.7
  narrator?: "marked" | "omitted";     // default "marked" (3.7)
  summarise_above?: number;            // 3.6
  agents?: object[];                   // reserved (2.11)
  info?: object;
};

type Book = { binding: string; name: Text; scope: "card"|"persona"|"chat"|"global"|"session"|"other";
              revision?: string; digest?: string;        // "<algorithm>:<hex>" over the book's JCS form
              entries?: number;                          // absent: accounted per turn (3.5)
              settings?: object;                         // per-book effective settings; the names of
                                                         // MORS Lore's ScanSettings are compared (6.4)
              shadowed_by?: string };                    // binding read in its place; such a book has no decisions
type Owner = { key: string;                              // its namespace; "chat" for the preset (State §4.1)
               kind: "preset" | "lore" | "agent"; id: Text;
               binding?: string;                         // a lorebook's binding id; REQUIRED for kind "lore"
               state_version?: string;                   // absent: ""
               digest?: string };                        // "<algorithm>:<hex>", like Book.digest

type Turn = {
  index: number; message_id?: string; chat_length: number;
  mode?: "recorded" | "replayed" | "preview";            // overrides run.mode for this turn
  status?: "ok" | "unavailable";                         // default "ok"
  generation: "normal"|"continue"|"swipe"|"regenerate"|"impersonate"|"quiet"|"preview";
  greeting_index?: number; seed?: string; recomputed?: boolean;
  passes?: number; cost_scale?: number; message_count?: number;
  budget?: { limit: number | null; used: number; overflowed: boolean };    // the lore budget (2.4)
  entries?: Decision[]; deliveries?: Delivery[];         // kind "lore"
  diagnostics?: Diagnostic[];
  id?: string; seq?: number;                             // 2.3, 3.2
  target?: string | null;                                // the message replaced or extended (2.3)
  requested_target?: string | null;                      // the target the host named (2.3)
  reply?: { message_id: string; swipe?: number; number?: number } | null;   // what it produced
  preset?: { id: string; preset_version?: string; digest: string };   // when it differs from run.preset (2.3)
  gen?: { group: boolean; speaker: Text };               // Preset §7.3
  clock?: { instant: string; zone: string } | null;      // Preset §7.3
  model?: { id: string | null; context: number | null; prefill: boolean;
            system_role: boolean; reasoning: boolean };  // Preset §7.3
  selections?: { [option: string]: unknown };            // stored option selections, raw; REQUIRED with assembly
  assembly?: Assembly;                                   // kind "assembly" (2.5)
  prompt?: { messages: MessageRecord[]; diagnostics: Diagnostic[]; info?: object };   // kind "prompt" (2.5)
  commit?: CommitStage;                                  // kind "commit" (2.6)
  agents?: object;                                       // reserved (2.11)
  info?: object;
};

type Decision = {
  ref: Ref; title?: string;
  result: "delivered" | "fired_empty" | "stopped";
  stopped_at?: Stage; reason?: Reason;    // required when stopped, forbidden otherwise
  via?: Via;                              // present iff the entry passed match
  woken_by?: Ref[];                       // via recursion or tag: the accepted entries whose text/emits woke it
  matched_keys?: Text[]; pass?: number;   // present iff the entry reached match
  roll?: { value: number; needed: number };            // only when a value was drawn
  group?: { name: Text; winner?: Ref };
  cost?: { units: number; left?: number };
  timers?: { sticky_left?: number; cooldown_left?: number; delay_left?: number };   // in the policy's unit (1.2)
  placement?: { requested: Anchor; status: "bound"|"unbound"|"remapped"|"disallowed"|"dropped"|"empty";
                delivery?: number; deliveries?: number[] };
  regex_errors?: Text[];                  // failing patterns as written, never compiler messages
  text?: string;                          // only with run.includes_text
  policy_notes?: { policy: string; rule: string; would: Result; detail?: string }[];
  info?: object;
};

type Anchor = { anchor: "before_character"|"after_character"|"before_examples"|"after_examples"
                       |"before_scenario"|"after_scenario"|"author_note_top"|"author_note_bottom"
                       |"at_depth"|"named"|"personality_append"|"scenario_append"
                       |"prompt_top"|"prompt_bottom"|"before_chat"|"other";
                depth?: number; role?: Role; outlet?: string; label?: string };

type Delivery = { index: number; at: Anchor; in?: "message" | "prefill"; message?: number;
                  entries: Ref[]; units: number; info?: object };
type Ref = { binding: string; entry: string };

// ---- Assembly (Preset §15, first paragraph). Names and item shapes are those of mors.preset.case.
type Assembly = {
  options: { [id: string]: unknown };
  snapshot: State;
  blocks: BlockRecord[];
  messages: MessageRecord[];
  reads?: ReadRecord[];                  // kind "assembly.reads"
  writes: WriteRecord[];
  draws: DrawRecord[];
  picks: PickRecord[];
  staged: State;
  removed: Removal[];
  transforms?: TransformRecord[];        // kind "assembly.transforms"
  unmatched?: Unmatched[];               // kind "assembly.transforms"
  when_false?: WhenFalse[];              // kind "assembly.transforms"
  budget?: { limit: number | null; used: number; overflowed: boolean };   // kind "assembly.units"
  diagnostics: Diagnostic[];
  info?: object;
};

type BlockRecord = {
  id: Id; ran: boolean;
  reason: null | "invalid" | "generation_type" | "toggle_off" | "when_false"     // did not run
        | "limit" | "trimmed" | "source_empty" | "empty"
        | "override_applied" | "override_blocked";                               // ran
  phase?: "early" | "normal" | "late";                                          // these four: iff ran
  placement?: { position: "sequence" } | { position: "depth"; depth: number; order: number };
  messages?: number[];
  units?: number;                                                                // kind "assembly.units"
  info?: object;
};

type MessageRecord = { index: number; role: Role; content: Text; origin: Origin;
                       visibility?: "narrator"; units?: number; info?: object };
type Origin =
  | { block: Id; lore?: Ref[] }                           // a block's message; lore: entries it carries
  | { examples: Id; dialogue: number; message: number }   // an example message
  | { examples: Id; dialogue: number; separator: true }   // the separator before a dialogue
  | { history: string; swipe?: number }                   // a chat message
  | { depth_prompt: true }                                // the card's depth prompt
  | { lore: Ref }                                         // an at_depth entry, its own message
  | { continue: string }                                  // a continue's partial text
  | { native: string; lore?: Ref[] }                      // kind "prompt": the producer's own source label
  | { channel: string; [member: string]: unknown };       // reserved (2.11)

type ReadRecord =                        // path: an access chain from any root of Preset §7.3 (2.5)
  | { block: Id; unit: "when" | "content"; path: string; keys?: Text[]; value: unknown; pos: Pos;
      count?: number; visibility?: "narrator"; info?: object }
  | { block: Id; unit: "content"; pick: string; value: unknown; pos: Pos; count?: number; info?: object }  // held pick
  | { capture: Id; binding?: string; unit: "when"; path: string; keys?: Text[]; value: unknown; pos: Pos;
      count?: number; visibility?: "narrator"; info?: object }   // binding: a lorebook's capture
  | { transform: Id; effect: "prompt" | "stored" | "display"; on: Target;
      unit: "when" | "find" | "replace"; path: string; keys?: Text[]; value: unknown; pos: Pos;
      count?: number; visibility?: "narrator"; info?: object };   // keys: with includes_text false (3.7)
type WriteRecord = { block: Id; target: string;          // turn.<name>, chat.<name> or state.<key>.<name>, then .<key>
                     value: unknown; staged: boolean; pos: Pos;
                     visibility?: "narrator"; info?: object };
type DrawRecord = { index: number; fn: "random" | "weighted" | "randint" | "roll" | "pick";
                    block: Id; u: number; result: unknown; pos: Pos; info?: object };
type PickRecord = { block: Id; key: string; value: unknown; pos: Pos; info?: object };
type Removal = { kind: "history"; from: string; to: string; count: number; units?: number; info?: object }
             | { kind: "examples"; index: number; units?: number; info?: object };
type TransformRecord = { transform: Id; effect: "prompt" | "stored" | "display";
                         input: "assistant" | "user" | "reasoning" | "lore"; on: Target;
                         result: "matched" | "skipped";
                         matches?: number;                                   // with "matched"
                         reason?: "timeout" | "error" | "limit";             // with "skipped"
                         info?: object };
type WhenFalse = { transform: Id; effect: "prompt" | "stored" | "display";
                   on: Target[];                                             // where its `when` was false
                   info?: object };
type Unmatched = { transform: Id; effect: "prompt" | "stored" | "display"; info?: object };  // ran, never matched (2.5)
type Target = { message: string; swipe?: number } | { lore: Ref } | { reply: true };

// ---- Commit (Preset §15, second paragraph)
type CommitStage = {
  status: "committed" | "kept_stopped" | "discarded";
  reason?: "failed" | "stopped" | "quiet" | "impersonate";    // iff discarded
  R: Text | null;                                             // without the prefill; null: nothing came back
  captures: CaptureRecord[];
  stripped: Range[];
  commit: Commit | null;
  state_after: State;
  stored: Text | null; display: Text | null;
  reasoning: { R: Text; stored: Text | null; display: Text | null } | null;   // the reply's reasoning part (2.6)
  reads?: ReadRecord[];                                       // kind "commit.reads"
  transforms?: TransformRecord[]; unmatched?: Unmatched[];    // kind "commit.transforms"
  when_false?: WhenFalse[];                                   // kind "commit.transforms"
  diagnostics: Diagnostic[];
  info?: object;
};
type CaptureRecord = { id: Id; binding?: string;             // binding: a lorebook's capture (2.6)
                       ran: boolean; no_match: boolean; matches: Text[]; ranges: Range[]; ops: Op[];
                       info?: object };
type Commit = {                                               // the parts of MORS State §7.1; absent = empty (2.6)
  seeds?: Op[];                                               // a greeting swipe: the card's seeds for it
  lore?: LorePart[];                                          // an assistant message: admitted entries' effects
  template?: Op[]; picks?: { [key: string]: unknown };        // an assistant message; written on every reply
  captures?: CommitCapture[];                                 // one per capture that applied; written on every reply
  capture_errors?: CaptureError[];                            // one per capture that failed; absent when none
  fallbacks?: Op[];                                           // a greeting swipe or an assistant message
  agents?: AgentPart[];                                       // an assistant message (MORS Agents)
  info?: object };
type CommitCapture = { capture: Id; binding?: string; ops: Op[] };   // State §7.1 `CaptureRecord`
type CaptureError = { capture: Id; binding?: string; match?: number; op?: number; reason: string };
type LorePart = { ref: Ref; ops: Op[] };                      // ops never empty
type AgentPart = { agent: string; phase?: string; ops: Op[] };
type ManualCommit = { ops: Op[]; picks?: { [key: string]: unknown } };   // picks: a fold's only
type Op = { op: "set"|"push"|"remove"|"append"|"add"|"unset"|"pop"|"shift"|"merge"|"patch"
               |"replace"|"upsert"|"delete"|"lock"|"unlock";   // lock, unlock: manual commits only
            var: string;                                      // a path, State §5.1: chat.cast["Aqua"].outfit
            keys?: Text[];                                    // with includes_text false (3.7)
            value?: unknown; with?: unknown; key?: string };  // resolved (State §5.1)
type Range = [number, number];                                // [start, end), UTF-16 code units

// ---- Events (2.7)
type Event = { seq: number } & (
  | { kind: "reprocess"; message_id: string; swipe?: number; text?: Text; captures: CaptureRecord[];
      before: Commit | null; after: Commit | null; reads?: ReadRecord[]; diagnostics: Diagnostic[]; info?: object }
  | { kind: "manual"; message_id: string | null; swipe?: number; ops: Op[]; scope?: "message" | "swipe";
      before: { [path: string]: unknown }; after: { [path: string]: unknown };   // keyed by path (2.7)
      diagnostics: Diagnostic[]; info?: object }
  | { kind: "edit"; message_id: string; swipe?: number; before: Text; edited: Text; stored: Text;
      captures?: CaptureRecord[]; commit?: { before: Commit | null; after: Commit | null };   // together, or neither
      reads?: ReadRecord[]; transforms?: TransformRecord[]; unmatched?: Unmatched[]; when_false?: WhenFalse[];
      diagnostics: Diagnostic[]; info?: object }
  | { kind: "send"; message_id: string; sent: Text; stored: Text;
      captures?: CaptureRecord[]; commit?: Commit;            // together, or neither
      reads?: ReadRecord[]; transforms?: TransformRecord[]; unmatched?: Unmatched[]; when_false?: WhenFalse[];
      diagnostics: Diagnostic[]; info?: object }
  | { kind: "greeting"; message_id: string; swipe?: number; card_greeting?: number; text: Text;
      captures: CaptureRecord[]; commit: Commit; stored: Text; reads?: ReadRecord[];
      diagnostics: Diagnostic[]; info?: object }
  | { kind: "rebuild"; seeds: { before: Op[]; after: Op[] }; start_state: State;
      messages: { message_id: string; swipe?: number; captures: CaptureRecord[];
                  before: Commit | null; after: Commit | null; info?: object }[];
      diagnostics: Diagnostic[]; info?: object }
  | { kind: "import"; result: "log" | "head" | "refused";
      position?: { messages: number; last?: { id?: string; swipe?: number; sha256?: string } };
      digest?: string; start_state?: State;                   // both REQUIRED with log and head; no start_state
                                                              // when refused
      diagnostics: Diagnostic[]; info?: object }
  | { kind: "agent_run"; run: object }                        // reserved (2.11)
  | { kind: "select_swipe"; message_id: string; swipe: number; info?: object }
  | { kind: "hide"; message_id: string; swipe?: number; hidden: boolean; info?: object }
  | { kind: "delete"; message_id: string; ids?: string[];
      folds?: { deleted: string[]; message_id: string | null; swipe?: number; first?: boolean;
                commit: ManualCommit; info?: object }[];
      rolled_back?: string[]; moved?: { from: string; to: string | null }[];
      diagnostics?: Diagnostic[]; info?: object }
  | { kind: "fork"; message_id: string; info?: object } );

// ---- Shared
type State = { chat: { [name: string]: unknown }; picks: { [key: string]: unknown };
               namespaces?: { [key: string]: { [name: string]: unknown } };   // the other owners' (3.6)
               locked?: string[];                             // locked variables, as paths (3.6)
               agents?: object; reserved?: object };          // agents, reserved: 2.11
type Text = string | { $redacted: { length: number; digest?: string } };   // 3.7
type Pos = { line: number; col: number; offset: number };     // Preset §14
type Diagnostic = { code: string; severity: "info" | "warning" | "error"; ref?: Ref; message?: string;
                    data?: object; id?: string; path?: string; pos?: Pos; agent?: string };
type Id = string;                                             // a preset id (Preset §3)
type Role = "system" | "user" | "assistant";
```

### 2.1 Producer and claims

- **`policy`, `deviations`, `capabilities`** describe the lore part, as in 0.2 (§1.2). `policy` is REQUIRED when the
  trace claims `lore` (also when `records` is absent) and MAY be absent otherwise.
- **`implements`** says what the producer's engine implements: the MORS Lore profile of the producer's Evaluation claim
  (Lore §4.1, §4.3), under `policy`; the MORS Preset profiles, state level, "library only" and transforms profile
  (Preset §13, §9.6); and the claim of MORS State 0.1 (State §8.2): `level`, `window` (only with `level` `S2`: the N
  of "S2 within window N"), `library_only` ("S2, library only") and `hosts`, the host parts it implements: `preset`
  (State §15.1) and the parts of a MORS Lore 0.2 host, `lore.conditions`, `lore.effects` and `lore.captures` (State
  §15.2). "MORS State 0.1: S2 within window 20; Preset host" is `{"level": "S2", "window": 20, "hosts": ["preset"]}`.
  With both, `preset.state` equals `state.level` and `preset.library_only` equals `state.library_only`. `agents` is
  reserved (§2.11). A claim tells a reader what a missing record means: an engine that implements State but writes no
  commit stage chose not to record it.
- **`records`** lists the record kinds this trace contains. Absent, it is `["lore"]`: what every 0.2 trace contains. On
  every turn with `status: "ok"`, a claimed kind's members are present (§3.1). The parts (the lore members, `assembly`,
  `prompt`, `commit`, the members of the kinds with a dot, `events`) belong to their kind alone. The turn members
  `seed`, `target`, `reply`, `gen`, `clock`, `model` and `selections` are required by the kinds that name them and
  allowed without them: `seed` is a 0.2 member that lore traces write too. `requested_target` and `preset` are optional
  (§2.3). A turn that records an `assembly` MUST carry the six members that the `assembly` row names, `selections`
  included (§2.3).

| Kind | Members present on every turn with `status: "ok"` |
|---|---|
| `lore` | `entries`, `deliveries`, `budget` |
| `assembly` | `seed`, `target`, `gen`, `clock`, `model`, `selections`, and `assembly` with every member except those of the three kinds below |
| `assembly.reads` | `assembly.reads` |
| `assembly.transforms` | `assembly.transforms`, `assembly.unmatched`, `assembly.when_false` |
| `assembly.units` | `assembly.budget`; `units` on every message, on every block that ran and on every removal |
| `commit` | `reply`, and `commit` with every member except those of the two kinds below; not on preview turns (mode or `generation` `preview`) |
| `commit.reads` | `commit.reads`; `reads` on every `reprocess`, `edit`, `send` and `greeting` event |
| `commit.transforms` | `commit.transforms`, `commit.unmatched`, `commit.when_false`; `transforms`, `unmatched` and `when_false` on every `edit` and `send` event |
| `events` | the document's `events` |
| `prompt` | `prompt`: the canonical message list of an engine that does not run a MORS preset (§2.5); not with `assembly` |
| `agents`, `agents.<name>` | defined by MORS Agents (§2.11) |

A kind with a dot needs the kind before the dot: `assembly.reads` needs `assembly`. `commit` and its kinds need
`assembly`: the commit stage records a MORS preset's captures and state, which an engine that records a `prompt` does
not run. A turn that records an assembly names its preset in `turn.preset` or `run.preset` (§2.3), and `run.start_state`
is present when `assembly` is claimed (§3.6). `prompt` and `assembly` are never claimed together. A recorded session
that switches between a MORS preset and an engine's own preset is two documents, split at the switch; `turn.preset`
(§2.3) covers a change from one MORS preset to another.

### 2.2 Run

The 0.2 members keep their meaning: `mode`, `seed`, `source`, `books`, `cost` (§3.8), `settings` (§3.4),
`includes_text` (now covering every text, §3.7), `includes_titles`, `filter` and `diagnostics`. New members:

- **`preset`**: the preset the assembly ran: its `id` and `preset_version` as the file gives them, and `digest`, as
  `<algorithm>:<hex>` over the file's RFC 8785 form (like `Book.digest`). A turn that ran another preset says so in
  `turn.preset` (§2.3).
- **`owners`**: the bound owners of MORS State (State §4.1), in owner order: the preset (key `chat`), then the
  lorebooks that declare chat variables in binding order, then the agents that do. Each is `{key, kind, id}`, as a
  `mors.state` document lists its owners (State §12.1), with `state_version` (absent: `""`), for a lorebook its
  `binding` id (MORS Lore §6.5), which lore parts, capture records and capture errors name (§2.6), and optionally a
  `digest` like `Book.digest`. `id` is the preset's `id`, the book's `book.id` (else its name), or the agent's key. A
  document refused at bind (`state.namespace_conflict`) and a document that declares no variables are not owners, and
  are not listed. A producer of MORS Preset 0.1 revision 16 SHOULD write `owners` when it records an assembly;
  absent, the owners are not recorded. The keys of `owners` other than `chat` are the keys of a state's `namespaces`
  (§3.6).
- **`inputs`**: digests of the other input files, by name, each as `<algorithm>:<hex>`: over the input's RFC 8785 form
  when it is JSON (for a card file, the card data it embeds), else over the file's bytes. The names are `card`,
  `persona`, `chat` (the chat path with its commits, as the host keeps it), `start` (the chat start's record, MORS State
  `StartCommit`: its base, seeds and start-state manual commits, when the host keeps it apart from the chat), `lore`,
  `global`, and, when the host passes them to the assembly, `author_note`, `memory`, `channels` and `group` (a value
  passed as `null` is digested as `null`). In a conformance case, each is the digest of the case member (Annex A). A
  digest identifies a file for a reader who has it; two hosts that keep one chat differently give different `chat`
  digests. Producers MAY add names. A reader that has the files checks them; the trace does not carry them (§3.4).
- **`start_state`**, **`summarise_above`**: §3.6. **`includes_keys`**, **`replayable`**, **`redaction`**,
  **`narrator`**: §3.7.
- **`agents`**: reserved (§2.11).

### 2.3 Turn

The 0.2 members keep their meaning: `index` (the position on the active path of the message being generated: the
target's position when there is a target, else the position after the last message of the history, also for
`impersonate` and `quiet`, whose output may never take it), `message_id`, `chat_length` (the number of messages in
the history the generation reads, Preset §8.2), `mode`, `status`, `generation`, `greeting_index`, `seed`,
`recomputed`, `passes`, `cost_scale` and `message_count`. `budget`, `entries` and `deliveries` are the lore part
(§2.4). `message_count` is a 0.2 member that neither version defines: a producer MAY write the number of messages it
sent after provider adaptation. It is informative (§6.1); with an assembly, the canonical list is `messages`. New
members:

- **`id`**: a label for the turn, unique in the document, chosen by the producer. It is not compared (§6.1).
- **`seq`**: the recording order, shared with events (§3.2).
- **`target`**: the id of the message this generation replaces or extends (Preset §8.2); `null` when it replaces or
  extends none: `normal`, `impersonate` and `quiet`, and a `regenerate`, `swipe` or `continue` with no assistant
  message to replace or extend (Preset §8.2: it assembles like `normal`).
- **`requested_target`**: the id of the message the host named as the target, `null` when it named none. `target` is
  the engine's resolution of it (Preset §8.2). Absent: not recorded; a producer that knows the request SHOULD write
  it.
- **`reply`**: the message this generation produced: its `message_id`; `swipe`, the 0-based index of the swipe, written
  when the message has more than one swipe after the generation (a host that gives every swipe its own id writes none,
  §2.9); `number` is reserved for MORS Agents (§2.11), which defines the count; until then a producer writes none.
  `null` when the generation produced no message (`discarded`). For a continue with a target whose commit stage is not
  `discarded`, `message_id` is the target; a continue without a target produces a new message, as `normal` does. When
  the 0.2 `message_id` is present too, it equals `reply.message_id`.
- **`seed`**: the generation seed (§3.3).
- **`preset`**: the preset this turn's assembly ran, in the shape of `run.preset`, when it differs from `run.preset` (a
  recorded session that changed presets). A turn's preset is `turn.preset`, else `run.preset`.
- **`gen`**, **`clock`**, **`model`**: the `gen`, `time` and `model` roots as templates read them (Preset §7.3), with
  defaults written. `gen.type` is `generation`. `clock` is the declared clock, `{instant, zone}` as in the conformance
  cases (an RFC 3339 instant with an offset and an IANA zone), or `null` when there is none. `model.id` is an input
  here: templates can read it.
- **`selections`**: the stored option selections the host passed, raw: an invalid selection is written as stored,
  and `{}` means the host passed none. The effective values are `assembly.options`. `selections` is REQUIRED on
  every turn that records an `assembly` (§2.1): it is an input (§6.1), and without it a comparison cannot tell
  "inputs differ" from "the engines disagree" when two traces' `options` differ. The engine always knows it: it
  applies the selections itself (Preset §8.1 step 1).
- **`generation`** keeps the 0.2 list. `preview` there is a turn mode that 0.2 let into the list; it stays for
  compatibility. A producer SHOULD write the type the preview simulates, with `mode: "preview"`; a turn that records an
  assembly MUST, since its templates read `gen.type`.

### 2.4 Lore part

`entries` (one `Decision` per entry), `deliveries` and `budget` are the lore part, unchanged from 0.2. They are
present on a turn with `status: "ok"` when `lore` is claimed (§2.1). The field rules:

- **`via`, `pass`, `matched_keys`.** `via` is absent on eligibility and match stops, present otherwise. `pass` and
  `matched_keys` are present iff the entry reached the match stage: on match stops, on stops at a later stage, and on
  `delivered` and `fired_empty` entries. An eligibility stop carries neither, even one that MORS Lore decides after
  matching (`window`, `greeting`, `cooldown`; Lore §6 step 4). Passes are numbered from 0, the direct scan, as MORS
  Lore §6 numbers them. `matched_keys` lists the `text` of each matched primary key as written, in book order
  (trigger, then key), each once; a matched regex trigger adds its pattern. Secondary keys are not listed, and tag,
  `always`, sticky, evidence and requested candidates list none. Keys are those matched in the pass that `pass`
  names; on `exclude_recursion` and `recursion_limit` they are the keys that match in that pass's lore buffer as
  MORS Lore §6 step 7 defines it (a match across the join counts; on `recursion_limit` that pass may not have run),
  and on `no_key_match` there are none.
- **`passes`** counts the scan passes that ran (1 = direct scan only, a pass that woke nothing included). Every
  `pass` is below `passes`, except on `recursion_limit`, whose `pass` is the pass that would have run. On
  `exclude_recursion`, `pass` is the first pass that ran in which a key or pattern of the entry matched in the lore
  buffer as MORS Lore §6 step 7 defines it. On `no_key_match`, `pass` is 0. For any other stop, `pass` is the pass
  in which the stop was decided: under the `portable` policy the pass in which the entry became a candidate; under
  a policy that judges an entry again in later passes, the last pass that judged it.
- **`woken_by`** names the entries selected in an earlier pass whose text (recursion) or `emits` (tag) matched; they
  may still be cut at admission. This is the creator's first question about recursion. Producers SHOULD fill it.
- **`roll`** is the entry's probability roll (MORS Lore §6 step 5); a group's weighted choice is not recorded on its
  members' decisions (a conformance case asserts it with `rolls`, `tests/FORMAT.md`). It is present only when a value
  was drawn: probability 0 and 1 draw nothing, and a `chance` stop MAY have no `roll`. `value` is truncated toward
  zero to 10 decimals; the pass rule is decided on the unrounded value. The truncation stays for compatibility with
  0.2; a preset draw's `u` is the full double (§2.5).
- **`group`** names the group whose resolution removed the entry, so only a `group_lost` stop has it; an entry is
  removed once, so there is one such group, and a winner has none. Under the `portable` policy, `name` is the group's
  name after NFC (MORS Lore §6.6), and its scope follows from the entry's binding (a local group) or its book's
  namespace (a shared group); under a native policy, `name` is the group as the engine names it. `winner` is the
  member that won that resolution; if several members were kept together (sticky), it is the first in the policy's
  order. It need not have been delivered.
- **`cost`** is required on admission stops; on the other decisions that reached admission it MUST be present under
  the `portable` policy and SHOULD be under other policies. A decision that did not reach admission has no `cost`.
  `left` is present on every admission stop whose budget has a limit in cost units, and only there: for
  `budget_cut`, the room of the budget that cut the entry (its book's or the merged one) when it was tried, which is
  its limit minus the cost already charged to it, budget-exempt entries included (absent when that budget has no
  limit in cost units); for `budget_overflowed`, the room of the budget that overflowed when its turn came, counting
  ignore-budget text accepted after the overflow. `left` can be negative: budget-exempt entries are charged without
  a check.
- **`budget`** is the lore budget. The context budget of the assembly is `assembly.budget` (§2.5). `budget.used` is
  the total cost of the admitted entries, budget-exempt ones included, whether or not the run has a merged budget;
  `limit` is the merged budget's limit in cost units (a fraction of the context as computed), `null` when the run
  has no merged budget or one that sets only an entry count.
- **`timers`** count in the policy's unit (§1.2). `delay_left` belongs to native policies and counts messages.
  Under the `portable` policy, with the current generation g and the entry's latest fire a (MORS Lore §6.4), a
  sticky entry's `sticky_left` is `sticky` − (g − a), and a `cooldown` stop's `cooldown_left` is
  `sticky` + `cooldown` − (g − a): the generations after this one in which it stays sticky, or in cooldown.
- **`regex_errors`** is present only on a `regex_error` stop and on an `invalid` stop when the entry failed the
  `regex_pattern` check (MORS Lore §3.1). It lists failing patterns as written (without flags), in the entry's
  trigger order, each once, never compiler messages. A key written as `/pattern/flags` (a native policy's form) is
  listed as the text between its delimiters as written, before any unescaping. On a `regex_error` stop it lists the
  broken patterns the policy evaluated.
- **`placement`.** `status` is `bound` for an entry placed where it asked; `remapped` for one placed elsewhere
  (§1.2: a remapped role, or a slot that fell back); `unbound` on an `unbound_outlet` or `unbound_slot` stop;
  `disallowed` on a `disallowed_role` stop; `dropped` on a `dropped` stop; and `empty` for a `fired_empty`
  entry, wherever it was placed. `requested` is the placement the entry's book asks for, with its defaults
  written: `at_depth` with its `depth` and its `role` (`system` when the book gives none), `named` with its
  `outlet`, any other slot by name alone.
- **Entries with empty text.** An entry is `fired_empty`, with `placement.status: "empty"` and no delivery, when its
  text is `""` where it is placed. That holds for an entry whose content is empty (MORS Lore §5) and for one that a
  prompt transform of the preset empties: Preset §6.3 leaves such an entry out "as MORS Lore §5 leaves out an entry with
  empty content". MORS Lore decides an entry's fate before the preset transforms its text, so `via`, `pass` and `cost`
  stay those of the lore run, and the entry still counts for `lore.unbound_anchor`. When `assembly.transforms` is
  recorded, the transform that emptied the entry has a record there with `on: {"lore": <ref>}` (§2.5). An entry that the
  lore engine does not place (Preset §6.3 drops it: its slot or outlet is unbound) is not transformed and keeps its
  placement stop. Whitespace is text: an entry left with only whitespace is not `fired_empty`. It is delivered when the
  text of its slot reaches a message, and stops at placement with `dropped` when that text is lost: a `lore` block whose
  source is only whitespace is `source_empty` (Preset §6.1), and an append slot or an Author's Note part that is empty
  after trimming adds nothing (Preset §6.3). An `at_depth` entry of whitespace is its own message and is delivered
  (Preset §6.2).
- **Author's note anchors** in `at` carry `depth` and `role` (the note's place in the chat); in `requested` they
  carry neither. `role` appears only where the placement chooses a role, on `at_depth` and on these anchors: a lore
  entry at `before_character`, `after_character` or another plain anchor has no `role`, whatever the role of the
  message its text ends up in.
- **`Delivery.units`** is the cost of the bucket's joined text as the request carries it (after name substitution
  and a preset's prompt transforms, Preset §6.3), separators included, wrappers (format strings, example headers, the
  note's own text) excluded. There is no sum rule between `budget.used` and the deliveries.
- **`Delivery.message`** indexes the producer's own message list before provider adaptation. It is informative and
  never compared; the comparable link between lore and the prompt is the message origin (§2.5). `in: "prefill"`
  marks text placed into the assistant prefill (then `message` is absent). Deliveries are ordered by `message`, then
  by where their text sits in it.
- **One entry, several places.** Under the `portable` policy an `at_depth` delivery holds one entry, since each
  `at_depth` entry is its own message (MORS Lore §5); a native policy groups them as its engine does. If a bucket is
  placed more than once (an outlet referenced twice), `placement.deliveries` lists all, and `placement.delivery` is the
  first.
- **Text.** `Decision.text` keeps its 0.2 rule: it is present only with `run.includes_text`, and never redacted,
  except that it is absent for narrator content under `narrator: "omitted"`.

### 2.5 Assembly

The assembly's member names and item shapes are those of the `mors.preset.case` `expect` members
([`tests/FORMAT.md`](../../../tests/FORMAT.md)): a case's `expect.blocks` is `turn.assembly.blocks`, and so on
(Annex A). This spec adds only what Preset §15 asks for beyond the case shapes: `index` on messages, `pos`, `phase`,
`placement`, the message indexes of blocks, `origin` and `visibility` on the case's own members, `info`, and the members
that no case has: `reads`, `transforms`, `unmatched`, `when_false`, `budget` and `units`.

- **`options`**: the effective value of every option, block toggles included (Preset §4.1, §4.3, §4.4).
- **`snapshot`**: the state the assembly actually started from (Preset §8.1 step 2, §8.2; §3.6 here), every
  owner's namespace and the locks included. For `regenerate`, `swipe` and `continue` it is the target's baseline as
  Preset §8.2 defines it.
- **`blocks`**: every block of the preset once, in document order, invalid ones included (a block that repeats an
  earlier block's source too, Preset §5).
  `reason` is always present, `null` when the block has none (§1.3). A block that did not run has no `phase`,
  `placement`, `messages` or `units`. A block that ran has:
  - `phase`: its `evaluate` value (default `normal`);
  - `placement`: its placement with a placement switch resolved from the options and defaults written
    (`{"position": "sequence"}`, or `{"position": "depth", "depth": d, "order": o}` with `order` 100 by default). The
    role is on its messages;
  - `messages`: the indexes of the messages it contributed, ascending; `[]` when it contributed none (`empty`,
    `source_empty`, `limit`, `trimmed`). The history block lists the chat messages it laid out, and the examples
    block its example messages and separators; depth insertions of other origins are listed by no block.
  - `units` (kind `assembly.units`): the total of the units of the messages it contributed to the final list; `0`
    when it contributed none.
- **`messages`**: the canonical message list (Preset §8.1 steps 6–8): `index` (its 0-based position), `role`,
  `content` and `origin`. The trailing assistant messages are the prefill (Preset §8.1); on a continue the last of them
  is the partial text (origin `{continue}`); no flag marks them. `origin` is one of:
  - `{block}`: a message of a sequence block, a depth block or a wrapper. `lore` lists the entries joined into the
    block's source text, in text order. It does so when the source carries lore (a `lore` source, an `author_note`
    source with slot entries, or a `card.personality` or `card.scenario` source with append-slot entries, Preset
    §6.3) and the message is built from that source: the block has no `content`, or its `content` reads `source`.
    Entries that fell back to another slot (Preset §6.3) are listed by the block that places that slot. A message
    whose content is `""`, and one that an override replaced without `{{original}}` (Preset §5.3), list none. Entries
    that a template reaches through the `card` root are not listed. A block that overrides with a card field (Preset
    §5.3) keeps its own id as the origin.
  - `{examples, dialogue, message}`: an example message: the examples block's id, the dialogue's 0-based index in the
    card's examples as the examples source receives them (Preset §6.2; for a host that keeps them as one text, after
    its split, Preset Annex B), and the message's 0-based index in that dialogue. `{examples, dialogue, separator:
    true}`: the separator that precedes the dialogue (Preset §6.2). A wrapper over examples, or an override on the
    examples block, gives one message with origin `{block}`.
  - `{history, swipe?}`: a chat message, by its id; `swipe` is the active swipe's index, written when the message has
    more than one swipe. The origin names the message even when a prompt transform changed its text; the transform
    record says how.
  - `{depth_prompt: true}`: the card's depth prompt (Preset §6.2).
  - `{lore}`: an `at_depth` lore entry, which is its own message (Preset §6.2, MORS Lore §5).
  - `{continue}`: the target's partial text, which ends a continue's list (Preset §8.2); its value is the target's id.
  - `{channel, …}`: reserved for MORS Agents (§2.11).

  Origins are decisions and are compared: Preset 0.1 makes the layout normative.
- **`reads`** (kind `assembly.reads`): every read of the assembly, except the reads of prompt transforms on chat
  messages that the budget removed (see "Transform records"). A read is the evaluation of an access chain that starts at
  a root of Preset §7.3, whichever root it is: `opt`, `turn`, `chat`, `state`, `global`, `char`, `user`, `card`,
  `persona`, `gen`, `model`, `history`, `time`, `group` or `source`. Preset §7.8 says which roots each expression may
  read; a `state` read is `state.<key>.<name>…` (MORS State §4.2). What a read is, and how its `path`, `value`, `pos`
  and identity are formed, is MORS Logic §4; this section adds what a trace records of them: blocks and units, the order
  across blocks and transforms, summarising, redaction, `keys`, and the exclusions of substitutions and of option
  `when`.
  - `path` is the chain as evaluated: the root name, then member names after `.`, and computed members in brackets
    with their evaluated key: a number as MORS Logic §8 writes it (`opt.muses[0]`, as the MORS Logic table writes it),
    a string as its JSON string (`chat.inventory["lamp"]`). A bare root is its name (`char`). `value` is the value the
    whole chain gave. `pos` points at the first character of the root name. With `includes_text: false`, a computed
    member whose key is a string is written `[?]` in `path`, and the read carries `keys`: those keys in path order,
    each a text (§3.7). Numeric keys stay. Identical reads (below) have the same `keys` too.
  - Reads of the input roots (`char`, `user`, `card`, `persona`, `gen`, `model`, `history`, `time`, `group`,
    `source`) are recorded to explain the turn: a block whose `when` is `history.count < 3` has a read that says why
    it did not run. They are not inputs themselves: their values come from the turn's inputs (`gen`, `clock`,
    `model`, §2.3) and from the input files (§3.4). A read is a decision, whatever its root: which chains an engine
    evaluated, in which order, and what they gave. It is compared like the other reads (§6.1, §6.3).
  - Values follow the value rules whatever their root: a long value, such as a `history.last_user` text or a wrapper's
    `source`, is summarised above `run.summarise_above` (§3.6), and with `includes_text: false` every string in a value
    is a redaction object (§3.7).
  - Loop variables and `loop` are not roots, and the option values that `choice_label` and `choice_text` look up are
    not access chains: neither is a read. In a transform's `replace`, `{{match}}` and the name tokens of Preset
    §10.3 (`{{char}}` and `{{user}}` without inner whitespace) are substitutions, not reads; `{{ char }}` there is an
    output tag and a read. Option `when` reads are not listed: their results are `options`.
  - A branch, loop body or operand that is not evaluated reads nothing: an `or` whose left side is truthy does not
    read its right side.
  - A block's `when` is listed only for a block that is valid and whose generation type and toggle let it run
    (§1.3).
  - Identical reads are listed once, at the first, with `count`, the number of times; `count` is absent when it would
    be 1. Two reads are identical when they have the same block, capture or transform, `unit`, `effect` and `on` (for
    a transform), `path` or `pick` key and `pos`, and the same value before summarising and redaction. A loop that
    reads one position many times gives one record per distinct value.
  - A **pick that the pick map answers** (Preset §7.7: no draw) is a read of the block's `content` with `pick` (the
    key) instead of `path`, and `value` the held value. It is listed neither in `picks` nor in `draws`.
  - Order: first the `when` reads of blocks, in document order (Preset §8.1 step 4); then the `content` reads in
    evaluation order (step 5: the `early`, `normal` and `late` passes, document order within each, each template left
    to right); then the reads of prompt transforms, by target as in transform records (below), and for each target by
    transform in document order: its `when`, then its `find` tags, then its `replace` tags (Preset §10.2). The order is
    a recording order: it does not claim when the engine evaluated each read, except within one unit, where reads are
    listed in the order they complete. A read inside a computed key comes before the chain that uses it (`opt.i`
    before `opt.muses[1]`).
- **`writes`**: every `#set` that took effect, in evaluation order: `block`, `target` (as written, key segments
  included: `turn.<name>`, `chat.<name>` or `state.<key>.<name>`), `value` (the value the block computed, as the
  template part records it, State §7.2), `staged` (true for a write of `chat` or `state`, Preset §9.3) and `pos` (the
  first character of the target). A write that fails is not listed: one that a type problem skips (MORS Logic §2), one
  that conforming refuses (Preset §9.2), and one refused with `state.denied` (Preset §9.3). A write that a lock skips
  is a write of the assembly and is listed (Preset §9.3), and so is one to a namespace that no bound owner holds. The
  writes and picks of a block that exceeds a limit are undone (Preset §7.8) and not listed; its reads and draws stay
  listed (the MORS Logic table's `limit.rollback` row shows the kept draw).
- **`draws`**: every random draw, in evaluation order: `index` (0, 1, 2…, Preset §7.7), `fn`, `block`, `u` (the full
  double), `result` (the function's result) and `pos` (the start of the call, where MORS Logic §10 places a call's
  diagnostics). `roll` gives one record per die, whose `result` is that die. A `pick` that draws gives a record with
  `fn: "pick"`. Degenerate calls draw nothing (MORS Logic §9) and give no record.
- **`picks`**: the picks the assembly staged (Preset §7.7, §9.3): `block`, `key`, `value` and `pos` (the start of the
  call). An engine at S0 or without the State profile stages nothing, so its `picks` is `[]`.
- **`staged`**: `{chat, picks}`, with `namespaces`: for each variable the assembly wrote, in `chat` for the preset's
  and under `namespaces`, by key, for another owner's, its value after its last write, as staged (conformed, Preset
  §9.3; for a write into a key path, the variable's whole value; for a write that a lock skipped, the value it kept);
  and every staged pick. A write to a namespace that no bound owner holds stages nothing there. `staged` holds
  neither the lore part (the effects of admitted entries, recorded in the commit's `lore` part, §2.6) nor the rest of
  the working state, and has no `locked`. It is recorded also when Preset §9.3 discards it.
- **`removed`**: the budget removals, in removal order (Preset §8.3). The history messages that the budget removes are
  always the oldest ones the history block laid out, so they are one item, `{"kind": "history", "from", "to", "count"}`:
  the ids of the first and the last removed message, and how many were removed (`count` counts the messages removed; a
  hidden message between `from` and `to` is not one, Preset §6.2). Each removed example dialogue is one item,
  `{"kind": "examples", "index"}`, by its 0-based index in the card's examples, as for origins (a preset has at most
  one valid examples block, Preset §5). These are the item shapes of `mors.preset.case`. `units` is the cost of what the
  item removed (kind `assembly.units`). A removed message is not in `messages`.
- **`transforms`**, **`unmatched`**, **`when_false`** (kind `assembly.transforms`): the records of prompt-effect
  transforms (below).
- **`budget`** (kind `assembly.units`): the context budget of Preset §8.3: `limit`, the host's limit in cost units
  (`null` when there is none); it equals `run.settings.context_limit`; `used`, the cost of the final list; `overflowed`,
  true when the list was still too long and `budget.overflow` was reported.
- **`diagnostics`**: the assembly's run-time diagnostics (§2.8).

**Native prompts** (kind `prompt`). An engine that does not run a MORS preset records the list it built in
`turn.prompt.messages`. `prompt.messages` is that list before provider adaptation, the one `Delivery.message` indexes
(§2.4). It uses the origins `{history}`, `{lore}`, `{depth_prompt}` and `{continue}` where they apply, and
`{native, lore?}` for any other source. `native` is the producer's own label for that source: an id when the producer
fixes it, else a text (§3.7). `lore` lists the entries the message carries, as for `{block}`. `lore_origin` applies. On
a continue, the `{continue}` message need not be the last: a host may add its own instruction after it. `native` is
informative; the rest compares as `messages` does (§6.3). A `prompt` and an `assembly` are different kinds, so a
comparison does not compare them (§6.2); each answers on its own which entries reached which message.

**Transform records.** The assembly, the commit stage, and `edit` and `send` events record transforms the same way:

- A record is written for each transform, target and effect where the transform is valid and passed the filters of
  Preset §10.2 (input, effect, depth, `enabled`, `on_edit`), its `when` (if any) was truthy, and it then either
  **matched** or was **skipped**. `result: "matched"` has `matches`, the number of matches it replaced (one without the
  `g` flag). A record is written when the pattern matched, whether or not the replacement changed the text.
  `result: "skipped"` has `reason`: `timeout` (Preset §10.4), `error` (`transform.error`, Preset §10.3) or `limit` (its
  tags exceeded a limit, Preset §7.8, or its output exceeded the engine's size limit, Preset §10.4). These three reasons
  are recorded per target. A transform whose `find` does nothing for a target (Preset §10.3) has no record there, like
  one whose pattern does not match. In the assembly, the targets are the lore entries and the chat messages that are in
  `messages`: a chat message that the budget removed (Preset §8.3 runs after the prompt transforms) gives no record, no
  read and no `when_false` target, except a skip with `reason: "timeout"`: a timeout is an input (§6.1), and it changes
  the text the budget measures, so it is recorded on every target. Run-time diagnostics raised on a removed message stay
  listed (§2.8).
- `on` names the target: `{message, swipe?}` a chat message; `{lore}` a lore entry (input `lore`); `{reply: true}` the
  reply being committed. An `edit` or `send` event names its message. `input` is the transform input the target
  matched.
- Records are ordered by target, then by transform in document order. In the assembly, lore entries come first, by slot:
  the `LoreAnchor` list in its order, with the `named` outlets at its place, ordered by outlet name in code points; then
  the append slots; then `at_depth`. An entry that fell back to another slot (Preset §6.3) is ordered under that slot,
  after the slot's own entries. Within a slot, entries are in the lore engine's order (MORS Lore §5; in a
  `mors.preset.case`, the order the case lists them). Then come chat messages in path order, and last, on a continue,
  the target's partial text. That text is rendered as the history would render it (Preset §8.2), so prompt transforms
  apply to it, and `on` names the target. In the commit stage, records are ordered by effect (`stored`, then `display`),
  then by input (`assistant`, then `reasoning`), then by transform in document order; in an event, by input, then by
  transform.
- **`when_false`** lists the transforms whose `when` was false, grouped: one item per transform and effect in the
  stage, `{transform, effect, on}`, where `on` lists every target on which that `when` was false, each once, in the
  order the stage processed them, which is the target order of the records above (a recording order, like that of
  the reads). The `when` is still evaluated for each target (Preset §10.2), and its reads stay per target; only the
  recording is grouped. `input` is not recorded: the `when` is evaluated once per target and effect, whatever input
  the target matched. A stage runs one effect in the assembly (`prompt`) and in an `edit` or `send` event (`stored`), so
  there it holds at most one item per transform. The commit stage runs two, and a transform with both effects can have a
  `stored` item and a `display` item. Items are in document order of their transforms; in the commit stage, the
  `stored` items come before the `display` items. A target on which a transform's `when` was false has no record for
  that transform and effect.
- `unmatched` lists, in document order (in the commit stage, the `stored` items first, then the `display` items, each in
  document order, as for `when_false`), `{transform, effect}` for every transform and effect of the stage that is valid
  and passed the filters of Preset §10.2 for at least one target, whose `when` was truthy (or absent) there, and which
  has no record for that effect in the stage: the rule ran and matched no recorded target. In the assembly, the targets
  are those of the records: the lore entries the lore engine placed, the chat messages that are in `messages`, and on a
  continue the target's partial text. It is the authors' analogue of a capture's `no_match`. Such a transform is listed
  once per effect, not once per target; if its `when` was false on other targets, it also has its `when_false` item.

### 2.6 Commit

The commit stage's member names and item shapes are those of the `mors.preset.case` `expect` members (Annex A).

- **`status`** and **`reason`**: §1.4. `reason` is present iff `status` is `discarded`.
- **`R`**: the text the model returned, without the prefill (Preset §9.4); for a failed or stopped generation, the
  text received before it ended; `null` when no text came back.
- **`captures`**: when `status` is `committed`, one record per capture of every document, in **capture order** (MORS
  State §6.6): the preset's in document order, invalid ones included, then each lorebook's, books in owner order and
  each book's in document order; otherwise `[]`. Captures of every source are listed: one whose `source` is not
  `reply` does not run on a reply and has `ran: false` (Preset §9.4). Each is `{id, binding?, ran, no_match, matches,
  ranges, ops}`:
  - `binding`: for a lorebook's capture, its book's binding id; absent for the preset's. A capture is named by its
    `id` and `binding` together;
  - `ran`: the capture is valid, not disabled at bind (State §4.3), of source `reply`, and its `when` was truthy;
  - `matches`: the matched texts in text order; `ranges`: their `[start, end)` in UTF-16 code units of the reply text
    (Preset §9.4): `R`, or, when a prefill starts the reply, the last message's `content` followed by `R`; for a
    continue with a target, the target's raw reply followed by the raw continuation. `R` itself stays the text the
    model returned, and a replay rebuilds the reply text from the list;
  - `no_match`: true when it has no match, whether it ran or not;
  - `ops`: the resolved operations of its applying matches (all of them, the first or the last, as its `matches` says,
    MORS State §6.5 step 2), in order (Preset §9.5), the same as its record in `commit.captures`; `[]` when it has no
    match (it did not run, or matched nothing) or when the capture failed (Preset §9.4 step 3), because none of its
    operations was applied. Each capture is all or nothing on its own, so a failed capture leaves the other captures'
    `ops` as they are. A capture whose matching failed (over its time budget, or it could not run) lists no matches; a
    capture that failed at an operation lists the matches it found, with `ops: []`. The commit's `capture_errors` names
    the captures that failed and why. A capture that did not run was skipped as invalid (its load diagnostic is in
    `run.diagnostics`), was disabled at bind (its `state.denied` or `state.missing_dependency` is in `run.diagnostics`),
    is of another source, or its `when` was false (its `when` reads, kind `commit.reads`, show why). An operation that a
    lock skipped (State §5.2 step 2) is one of the `ops`: it is recorded, and its `state.locked` is in
    `commit.diagnostics`.

  At S0 (Preset §9.6) captures still match and strip: a capture that ran lists its `matches` and `ranges`, and its
  `ops` is `[]`. The commit is `{"template": [], "picks": {}, "captures": []}` (with `capture_errors` when a
  capture's matching failed), and `state_after` is the state before the generation. A `pick` at S0 draws on every
  call: its draw is in `draws`, and `picks` is `[]` (§2.5).
- **`stripped`**: the ranges removed at Preset §9.4 step 4, merged and ascending (touching ranges are joined, empty
  ranges are left out): the union of the ranges of the captures that applied and have `strip: true`, without any
  range that overlaps a range of a capture that failed (Preset §9.4 step 4). `[]` when nothing was stripped.
- **`commit`**: the commit (Preset §9.5) as it is attached to the reply; for a committed continue, the commit the
  target holds afterwards; `null` when nothing is committed (a discarded or kept stopped continue leaves the target's
  commit as it was). Its parts are those of MORS State §7.1, in the shapes of §2: `lore` (one `{ref, ops}` item per
  admitted lore entry that staged an operation, by binding in owner order, then by entry id in code point order, State
  §15.2), `template` with `picks`, `captures` with `capture_errors`, `fallbacks` (the recorded fallbacks of verdicts,
  State §3.6) and `agents` (`{agent, phase?, ops}` items, in the order made, State §15.3). A reply's commit has no
  `seeds`. `captures` holds one record `{capture, binding?, ops}` for each capture that applied with at least one
  operation, in capture order, `binding` exactly for a lorebook's capture (State §6.6); `capture_errors` one item
  `{capture, binding?, match?, op?, reason}` for each capture that failed, in capture order, and is absent when none
  did, never `[]`.

  **Absent and empty parts.** State §7.1 reads an absent part as an empty one, and so does a trace: in every check
  and comparison, an absent `seeds`, `lore`, `template`, `captures`, `fallbacks` or `agents` equals `[]`, and an
  absent `picks` equals `{}` (§6.3). A commit is written so that traces of earlier revisions keep their shape: the
  commit stage's `commit` always writes `template`, `picks` and `captures` (the schema requires them on a committed
  stage), as every trace before Preset revision 16 does, and writes `lore`, `fallbacks` and `agents` when they are not
  empty; an assistant message's commit in an event SHOULD be written the same way; the commit of a greeting swipe or
  a user message writes only its parts that are not empty, `{}` when nothing wrote. A producer MAY write an empty
  part; it means the same.
- **`state_after`**: the state of the path after this generation (Preset §9.6): its history's state with the new commit
  applied, every owner's namespace and the locks included (§3.6). When nothing is committed, it is the state of the path
  as the host holds it after the generation. If the target stays on the path (a discarded swipe or continue, or a
  regenerate whose host keeps the old message), that is the state through the target, its commit and manual commits
  included (Preset §9.6); otherwise it is the state that the history defines (§3.6).
- **`stored`**, **`display`**: the stored message and its display text (Preset §9.3, §9.4, §10.1); `null` when
  nothing is stored. For a committed continue, the target's whole stored text after it and its display text; for a
  kept stopped continue, `stored` is the continuation as stored (Preset §9.3) and `display` is the display text of
  the whole message once the host has appended it. `display` is the text the engine hands to the host: after the
  `display` transforms and the engine's sanitising (Preset §11.4), before anything the host does to show it
  (Markdown, its own rules, its own sanitising). Redaction (§3.7) applies to that same text.
- **`reasoning`**: the reasoning part of the reply (Preset §10.1), or `null` when the model returned none; when present,
  its `R` is not `null`. `R` is the reasoning text as returned, an input like `R`; `stored` and `display` are the texts
  that the `stored` and `display` transforms with input `reasoning` made of it, `null` when nothing is stored (on a
  `discarded` stage, both are `null`). For a continue with a target, `R` is this generation's reasoning, and `stored`
  and `display` are the reasoning the target holds afterwards.
- **`reads`** (kind `commit.reads`): the reads of capture `when` expressions, in capture order (a lorebook capture's
  with its `binding`), then those of `stored` transforms, then those of `display` transforms (each transform's
  `when`, `find` tags, `replace` tags). A reply capture's `when` reads the baseline, then the lore part, the template
  part and the picks (MORS State §6.4); a transform reads the state that includes the new commit (Preset §10.3). The
  rules of `assembly.reads` apply.
- **`transforms`**, **`unmatched`**, **`when_false`** (kind `commit.transforms`): the records of `stored` and
  `display` transforms, with `on: {"reply": true}` (§2.5).
- **`diagnostics`**: the commit stage's run-time diagnostics (§2.8).

**Continue.** A continue is its own turn (§3.2), with `generation: "continue"`. With a target, the assembly's list
ends with the `{continue}` origin, `target` names the extended message, `reply.message_id` names it too unless the
commit stage is `discarded` (§2.3), and the commit stage describes the commit the target holds afterwards (Preset §9.4
Continue). Without a target, the turn assembles and commits as a `normal` one (Preset §8.2).

### 2.7 Events

Every event has `seq` (§3.2) and `kind`. Events are listed in `seq` order.

- **`reprocess`** (Preset §9.7, MORS State §10.1): of an assistant message, a user message or a greeting swipe:
  `message_id` (and `swipe`) of the reprocessed message; `captures`, as in the commit stage, over the message's
  current stored text: every capture of every document in capture order, those whose source is not the message's
  (`reply`, `user` or `greeting`) with `ran: false`; `text`, the stored text the captures ran over (optional; an
  input, from the chat); `before` and `after`, the message's commit before and after the reprocess. `before` is `null`
  when the message had none (a kept stopped reply, or a message that a producer before revision 16 imported without
  one), and `after` is then the commit the reprocess made, with only its capture part (an assistant message's with an
  empty template part and picks). A reprocess always replaces the capture part (Preset §9.7): a capture that fails is
  listed in `after.capture_errors`, and the captures that apply are in `after.captures`; every other part of `before`
  stays in `after`. `reads` (kind `commit.reads`): the `when` reads of the captures; `diagnostics`.
- **`manual`** (Preset §9.7, MORS State §10.2): `message_id` (and `swipe`) of the message the manual commit is
  attached to, `null` for the chat's start, with no `swipe` for a commit of scope `message`; `ops`, resolved, `lock`
  and `unlock` included; `scope`, as the manual commit has it (MORS State §10.2; absent means `swipe`); `before` and `after`,
  **keyed by path**: for each variable the operations write, its path without key segments (`chat.mood`,
  `state.reach.crossed`) and its whole value just before and just after the manual commit at its place in the path.
  A key without a dot is the name of a `chat` variable (`mood` for `chat.mood`), as traces before Preset revision 16
  write it; a producer of revision 16 writes paths, and no event names one variable twice. `lock` and `unlock` write
  no value and add no key: the locks before and after follow from the states and from `ops`. A manual commit that is
  refused (an operation fails; it is all or nothing, Preset §9.7) is recorded too, with `after` equal to `before` and
  its diagnostic. A start-state manual commit (`message_id: null`) applies after the commits of the opening greetings
  (§3.6). `diagnostics`.
- **`edit`** (Preset §9.7, §10.1): `message_id` (and `swipe`); `before`, the stored text before the edit; `edited`, the
  text the user wrote; `stored`, the text after the `stored` transforms with `on_edit`; `reads`, `transforms`,
  `unmatched` and `when_false` (kinds `commit.reads`, `commit.transforms`); `diagnostics`. The commit does not change
  (Preset §9.7), except through re-read captures (MORS State §10.1): when the message's re-read captures ran,
  `captures` lists their records over the edited text and `commit` holds the message's commit `before` and `after`;
  otherwise both are absent. Every edit of a stored message is an event, also one that re-runs no transform: then `stored` equals
  `edited` and the transform lists are empty.
- **`send`** (Preset §9.4, §10.1): a user message when the host accepted and stored it: `message_id`; `sent`, the
  text the user sent; `captures`, every capture of every document in capture order over `sent` (the text as sent,
  before `stored` transforms, MORS State §6.4), those whose source is not `user` with `ran: false`, as the commit stage
  lists them; `commit`, the user message's commit: its capture part, `{}` when no capture applied or failed; `stored`,
  the text after the captures' strip (Preset §9.4 step 4) and then the `stored` transforms; `reads` (the `when` reads of
  the captures, in capture order, then those of the `stored` transforms), `transforms`, `unmatched` and `when_false`
  (kinds `commit.reads`, `commit.transforms`); `diagnostics`. `captures` and `commit` are written together; a
  producer of Preset revision 16 writes them on every `send` event, and a `send` event without them (an earlier
  revision's) records no captures. A message for which no `stored` transform with input `user` passed the filters,
  and for which no bound document holds a capture of source `user`, needs no event: its commit is `{}`.
- **`greeting`** (MORS State §9.3, Preset §9.4): a greeting swipe when the host created it: `message_id` (and
  `swipe`); `card_greeting`, the card greeting it shows (0 the card's first message, 1, 2… its alternate greetings,
  as State §9.2 counts them); `text`, the greeting's text after name substitution (Preset §6.4), which its captures
  read: an input; `captures`, as for `send`, over `text`, those whose source is not `greeting` with `ran: false`;
  `commit`, the swipe's commit: its `seeds` (the card's seeds for this greeting, State §9.2), its capture part and its
  `fallbacks`; `stored`, the greeting as stored: `text` after the captures' strip (a greeting gets no `stored`
  transforms, Preset §9.4 step 5); `reads` (kind `commit.reads`): the `when` reads of the captures; `diagnostics`. A
  session recording SHOULD record every greeting swipe made, and a path trace those of the greetings on its path; the
  commits of greetings made before the recording began are in the chat (§3.6).
- **`rebuild`** (MORS State §9.4): the user rebuilt the current path. `seeds`: the chat start's seeds `before` and
  `after` the rebuild, which records them again from the current card (State §9.4 step 1); `start_state`: the state
  before the first message after the rebuild, without an import's base (§3.6); `messages`: one item per greeting, user
  message and assistant message of the path, in path order, with `message_id` (and `swipe`, its active swipe),
  `captures` (as in the commit stage, over the message's raw text when the host kept it, else its stored text, those
  whose source is not the message's with `ran: false`), and its active swipe's commit `before` and `after` the rebuild
  (`null` when it had none). `after` keeps every part of `before` except the capture part, which the rebuild replaces
  whole, and, for a greeting, the seed part, recorded again from the current card. `diagnostics`: the rebuild's
  `capture.error` findings and the `state.replay` and `state.migrate` findings of the states it derives. A rebuild
  strips nothing and changes no text.
- **`import`** (MORS State §12.3): a `mors.state` document imported into the chat. `result`: `log` when the importer
  used the document's log (State §12.3 step 1), `head` when it took the head (step 2, also after a difference that
  step 3 reports), `refused` when it did not import the document (it fails the State schema, or its head does not
  match its owners); `position`: the document's `position` as it came, written whenever the document has one;
  `digest`: `<algorithm>:<hex>` over the document's RFC 8785 form, like `Book.digest` (an input); `start_state`: the
  state before the first message after the import (§3.6), absent when refused; `diagnostics`: its `state.import`
  findings and the `state.migrate` findings of the states it derives. A log's commits and manual commits are in the
  document, which the digest names, not in the trace.
- **`delete`** (MORS State §10.3): the user deleted messages. `message_id`: the deleted message, the first in path
  order when the action deleted several; `ids`: every deleted message, in path order; `folds`: each fold the deletion
  made, in path order of the runs it folds, with `deleted` (the run, in path order), `message_id` (and `swipe`) of the
  message whose active swipe the fold is attached to (`null`: the chat's start), `first` (`true` for the fold of a run
  of opening greetings that a kept greeting follows, which goes first among the chat start's manual commits; absent:
  `false`, the fold is appended) and `commit`, the fold as a manual commit (`ops`, and `picks` when the deleted
  messages added picks); `rolled_back`: the deleted messages that ended the path and left it with their commits, in
  path order; `moved`: for each deleted greeting of a run of opening greetings whose manual commits moved, `{from,
  to}`, `to` being the greeting before the run (`null`: the chat's start; State §10.3); `diagnostics`. A producer of
  Preset revision 16 writes all of them, a list `[]` when there is nothing in it; a `delete` event with `message_id`
  alone (an earlier revision's) records one deleted message and not its folds. A trace that claims `events` MUST
  record every deletion that made a fold before a turn it records whose path holds the message the fold is attached
  to (the fold is a manual commit that the turn's snapshot replays, §3.6); a session recording SHOULD record the
  others.
- **`agent_run`**: reserved for MORS Agents (§2.11): a manual-phase run or an explicit re-run.
- **`select_swipe`**, **`fork`**: the user chose a swipe, or forked the chat after a message. A session recording
  (§3.2) SHOULD record them; a path trace needs none.
- **`hide`**: the user hid a message from the prompt, or showed it again (`hidden`). Hiding is an input (§1.1): a trace
  that claims `events` MUST record every `hide` made before a turn it records whose history the hide changes. Other
  hides a session recording SHOULD record, like `select_swipe`.

### 2.8 Diagnostics

A diagnostic is 0.2's item plus four members: `id`, `path` and `pos` as Preset §14 defines them, and `agent`, the key
of the agent it is about (MORS Agents). `severity` is the trace's name for the level; the conformance formats call
it `level` (a documented alias, Annex A).

- **Where they live.** `run.diagnostics`: findings made while reading inputs, and findings about the run as a whole,
  reported once (Preset §14, MORS Lore §6.8). `turn.diagnostics`: the lore run's findings and findings about the turn as
  a whole (0.2). Each stage (`assembly`, `prompt`, `commit`) and each event: the run-time findings of that stage or
  action. A finding is listed once, in the stage that raised it. Codes whose place is not obvious:
  - `run.diagnostics`: `replay.simulated_seed`, `replay.policy_differs_from_source`, `accounting.book_shadowed` and
    the `import.*` codes;
  - `turn.diagnostics`: `trace.inputs_changed`, `turn.context_exceeded`, `replay.continue_skipped` and
    `replay.agent_unavailable`;
  - `assembly.diagnostics`: `assembly.prefill_unsupported`;
  - `state.replay`: in the stage whose state it derives. The snapshot's skips go in `assembly.diagnostics`, the skips
    of the state after the commit in `commit.diagnostics`; Preset §9.6 lets one manual commit be reported in both. An
    event that derives a state (`manual`, `reprocess`, `send`, `greeting`, `delete`, `rebuild`, `import`) reports the
    skips of that state in its own `diagnostics`;
  - `state.migrate` (MORS State §11): like `state.replay`, in the stage or event whose state it derives, each derived
    state reporting its own; except a version change (`data.kind` `version`), which is a bind diagnostic (below);
  - the bind diagnostics of MORS State (State §4.5): `state.namespace_conflict`, `state.missing_dependency`,
    `state.denied` of captures and lore effects, and `state.migrate` with `data.kind` `version`, in `run.diagnostics`,
    reported once (where the engine reports them once per assembly, as `state.level`, in `assembly.diagnostics`). A
    template write's `state.denied` is reported each time it runs, in `assembly.diagnostics` (State §4.3);
  - `state.locked`: in the stage or event that made the skipped operation: `assembly.diagnostics` for a template write
    and for an effect of the lore part, which the assembly stages (Preset §9.3); `commit.diagnostics` for a reply's
    captures and recorded fallbacks; the `send` or `greeting` event for the captures of a user message or a greeting
    and for a greeting's recorded fallbacks; a `reprocess` or `rebuild` event for the captures it runs. It is not
    reported on replay (State §5.2 step 2), so a skip in a state that a stage derives from recorded commits gives none;
  - `state.name` (MORS State §5.5): where `state.locked` goes, for the operation whose key it resolved, and not on
    replay either;
  - `state.effect_error`: in `assembly.diagnostics`, which stages the lore part; `state.manual_refused`: in the
    `manual` event; `state.import`: in the `import` event; `capture.error`: in the stage or event whose captures ran;
  - `state.level` (Preset §9.6): in `run.diagnostics` where the engine reports it once per chat, else in
    `assembly.diagnostics`;
  - `lore.unbound_anchor`, which MORS Lore and Preset §6.3 both report for the same slot or outlet: once, in
    `assembly.diagnostics` when the turn records an assembly, else in `turn.diagnostics`.

  The normative `data` of this spec's codes: `trace.inputs_changed`: `cause`; `accounting.book_shadowed` and `import.*`:
  `binding`; `import.book_setting_ignored`: also `field`; `trace.invalid`: `check`. The other codes of this spec have
  none. A comparison does not compare this spec's codes (§6.1); their normative `data` is what a reader relies on, and
  what a validator's own tests compare.
- **`message`** is prose for people, informative. With `includes_text: false` it is absent, or built only from the code,
  ids, positions, numbers and normative `data`: it never quotes a text, a value or a book string. Informative `data`
  members follow §3.7: an id stays, and one that holds a text is a redaction object or is left out. A producer SHOULD
  leave out an informative member whose text repeats a value that stays plain elsewhere.
- **`data`**: the members that the module defining the code makes normative (Preset §14, MORS State §14, MORS Lore
  §6.8, this spec) are compared; the others are informative.
- **`id`** is the id that the defining module gives: Preset §14 for a preset's findings, and for MORS State's codes
  the id of State §14 (a namespace key for the bind diagnostics and `state.migrate`, the message id for
  `state.replay`, a block's or a preset capture's id, a lorebook capture's binding id). Where State §14 gives a lore
  entry's ref (`state.locked`, `state.unsupported` and `state.effect_error` of an entry's effects), the trace writes
  it as `ref` (§2.9) and no `id`.
- **Codes of this spec** that producers emit: `trace.inputs_changed` (§3.3), `accounting.book_shadowed` (§3.5),
  `turn.context_exceeded`, `replay.continue_skipped`, `replay.simulated_seed`, `replay.policy_differs_from_source`
  (§3.3–§3.5), `replay.agent_unavailable` (§3.3), and the `import.*` codes of §3.5. Validators report
  `trace.invalid`, with the check named in `data.check` (§7).

### 2.9 References and positions

- **Lore entries** are named by `Ref` objects everywhere in a trace. The conformance formats' string
  `"binding/entry"` and the ref strings that agents see map to a `Ref` when recorded. A `mors.preset.case` lore entry
  MAY carry `binding` (`tests/FORMAT.md`); a runner that traces a case whose entry has none writes the binding
  `"input"`. A case's lore input is not a book: it is not listed in `run.books`, and the refs that name it are not
  resolved (§7 `ref_unresolved` applies to traces that claim `lore`). A binding never contains `/`.
- **State names** (MORS State). A namespace is named by its owner's key (`run.owners`, §2.2); a variable by its path,
  `chat.<name>` or `state.<key>.<name>`, with key segments after it where an operation writes into it (State §5.1); a
  lorebook's capture by its `id` and its book's binding id, `binding`, in capture records, capture errors and capture
  reads; a lore part by the entry's `ref`; an agent part by the agent's key. A preset's capture has no `binding`.
- **Names over positions.** Chat messages are named by id (and swipe); blocks, captures, transforms and options by
  their preset id; agents by key. Lore deliveries are named by their index within the turn (0.2). Every chat message
  a trace names has an id. A producer whose host keeps none gives each message one, unique in the chat and unchanged
  while the message exists (a creation counter will do). A position on the path is not an id: deleting a message
  moves every later position. A host that gives every swipe its own id names a swipe by that id and writes no
  `swipe`: the `target` of a swipe is the id of the alternative it replaces, and `reply.message_id` is the new swipe's
  id. A case runner names the generated message by the case's `reply.id`, else `"reply"` (`tests/FORMAT.md`).
- **`Pos`** is Preset §14's position: 1-based `line` and `col` in UTF-16 code units, and the 0-based UTF-16 `offset`;
  lines end at LF, CRLF or CR. It is a position in the string that holds the unit: the block's `when` or `content`,
  the capture's `when`, the transform's `when`, `find` or `replace`. A read points at the first character of the root
  name (`chat` of `chat.visits`); a write at the first character of its target; a draw, a pick and a held-pick read at
  the start of the call (`random(`, `pick(`).
- **Ranges** are `[start, end)` in UTF-16 code units of the text the captures ran over (Preset §9.4).

### 2.10 Informative values

`info` on a record (every type of §2 that a trace lists, apart from values: `Op`, `Pos`, `Range`, `Ref`, `Target`,
`Anchor`, `State`, `Text`, `Origin`, the items of a commit's parts (`CommitCapture`, `CaptureError`, `LorePart`,
`AgentPart`), `ManualCommit` and `Owner`, which are State's shapes; apart from `Producer`, `Book` and `Diagnostic`,
which keep their 0.2 shape, a diagnostic's informative members going in `data`; and apart from the reserved `agent_run`
event, §2.11) holds values that describe the run and do not decide it: timings, provider token counts, the model that
answered, fuel, retries, batching, and limit usage. They are never compared (§6). Its members are free; producers SHOULD
use these names where they apply: `duration_ms`, `tokens` (`{in, out}`), `model`, `retries`, `draws_used`, `loops_used`
(MORS Logic §10). Apart from `info`, only the members that §6.1 lists are informative.

### 2.11 Reserved for MORS Agents

These members are reserved. The schema checks little more than their JSON type (an object, a list of objects, a
non-empty string for `Diagnostic.agent` and `{channel}`, a positive integer for `reply.number`), and MORS Agents defines
their shape:

- `producer.implements.agents`: its claims (profiles, state level);
- `reply.number`: the reply number;
- `run.agents`: the enabled agents, in binding order;
- `turn.agents`: the agent runs of the turn (`before` and `after` runs, the runs the generation waited for), and the
  records of agent channels that the turn's assembly delivered;
- `State.agents` and `State.reserved`: agent fields and reserved state;
- `events[].run` of an `agent_run` event;
- the message origin `{channel, …}`, for channel text placed without a block;
- `Diagnostic.agent`;
- the record kinds `agents` and `agents.<name>`.

An agent's record of what it saw maps lore refs to `Ref` objects (§2.9) and keeps its informative values under
`info` (§2.10). Its narrator content is marked as §3.7 says. Its records compare under §6.

## 3. Rules

### 3.1 Presence

**An absent member means "not recorded". An empty list means "recorded, and none happened".** `null`, where a member
allows it, is a recorded value. On a turn with `status: "ok"`, a producer MUST write every member of every kind it
claims (§2.1), and MUST NOT write a part of a kind it does not claim (turn inputs aside, §2.1). Members with a default
(`status`, `includes_text`, `includes_titles`, `includes_keys`, `replayable`, `narrator`) are settings, not records:
absent means the default. A 0.2 trace claims `lore` by default, so every 0.2 document follows this rule as it is.

### 3.2 Turns, generations and order

- **One turn per generation**, as in 0.2. Swipes, regenerations and continues are turns of their own, with
  `target` and `reply`.
- **Continue** is its own turn (`generation: "continue"`). Its commit stage records the commit the target holds
  afterwards (§2.6). This closes the 0.2 open question.
- **Impersonate and quiet** turns have a commit stage with `status: "discarded"` and `reason` `impersonate` or
  `quiet` (Preset §9.3). `R` is still recorded.
- **Events.** Actions that are not generations are events (§2.7).
- **`seq`** is the order in which the producer recorded turns and events, shared by both, and unique in the
  document. It is not wall time: an agent run that finishes late still attaches to its message, and results apply in
  binding order, not in completion order. A document with events MUST give every turn and every event a `seq`.
- **Paths and sessions.** A replay (`run.mode: "replayed"`) holds only the generations on the replayed path, in path
  order. Its last turn MAY be a generation that adds no message to the path: a preview (§3.3), or an `impersonate` or
  `quiet` generation, whose reply is discarded (§1.4), as in a conformance case (Annex A). No other turn of a replay is
  one of these. A recording (`recorded`) MAY hold every generation of a session, discarded swipes included; its turns
  are listed in `seq` order.
- **A refused preset.** When the preset is refused (not JSON, or it fails the schema; Preset §7.8), nothing runs. The
  trace claims neither `assembly` nor `commit` (nor their kinds with a dot); its `producer.records` lists only the kinds
  it records, `[]` when there are none (an absent `records` claims `lore`, §2.1); its load diagnostics are in
  `run.diagnostics`; `run.preset` is absent; and `run.inputs.preset` holds the file's digest (over its bytes when it is
  not JSON).
- **Unavailable turns.** A turn that cannot be built (it no longer fits the window, a continue whose own scan cannot be
  rebuilt) is listed with `status: "unavailable"`, no `assembly`, `prompt` or `commit`, empty `entries` and `deliveries`
  when lore is recorded, and a diagnostic saying why (for example `turn.context_exceeded`, `replay.continue_skipped`).
  Leaving a turn out silently is not allowed.

### 3.3 Seeds and modes

**Seeds.** `turn.seed` is the generation's 64-bit seed, written in decimal without leading zeros (at most
`18446744073709551615`); a seed given in `0x` form (MORS Logic §9, MORS Lore §6.7) is converted. A MORS preset's draws
(Preset §7.7) and, under the `portable` policy, MORS Lore's rolls (Lore §6.7) both use it; a native policy uses it as
its engine does. It is REQUIRED on a turn with an assembly. Each agent run has its own seed (MORS Agents); seeds
derived from it are not recorded. `run.seed` keeps its 0.2 role: seeds for simulated turns derive from it.

**Turn modes.** A turn's mode is `turn.mode`, else `run.mode`. It says where the turn comes from:

- `recorded`: a turn that really happened. Recomputed decisions (`recomputed: true`) use **today's** book, preset,
  window and model caps with the **recorded** seed and timer history. With an assembly, a recomputed turn also keeps the
  recorded clock, selections and `requested_target` (so it resolves the same `target`, Preset §8.2). It starts from the
  state that the recorded commits of its history define (§3.6): earlier replies' captures are not run again with today's
  preset. A recorded commit that no longer applies is skipped (`state.replay`). If the recomputed delivered set, message
  list or commit differs from the stored one, emit `trace.inputs_changed` once for each cause, with `data.cause` one of
  `preset`, `book:<binding>`, `window`, `history`, `model` and `state` (a recorded commit that no longer applies).
  `run.seed` MAY be absent.
- `replayed`: simulated turn by turn over a chat with no stored traces. Timers come from simulated earlier turns.
  Without stored seeds, seeds derive from `run.seed` (diagnostic `replay.simulated_seed`).
- `preview`: a turn that has not happened, including **the next turn of an existing chat**. A replayed document MAY
  end with a preview turn. A preview turn has no commit stage.

**Agent run modes** (`live`, `replayed`, `dry`; MORS Agents) say where an agent's model answers come from. They are a
second axis, not a refinement of the turn mode:

- in a `recorded` turn, agent runs are `live` when the turn was traced as it happened, and `replayed` when it is
  recomputed with answers from a stored trace;
- a `replayed` turn has agent runs only in `replayed` mode. When no stored answers exist, the runs are absent,
  `replay.agent_unavailable` (info) says so, and the agent parts stored in the chat are used as state inputs;
- a `preview` turn has only `dry` runs.

### 3.4 Replays state their inputs

`run.settings` holds, by name, the settings the run used. With `lore`, a replay MUST hold the context window as `window`
and the lore budget as `budget`, in MORS Lore's shape (`{tokens, context_fraction, max_entries}`, Lore §3; a number is
`tokens`, as 0.2 producers write it; `{}` when the run has no lore budget, never `null`). It SHOULD hold `time_zone` (the IANA zone used for date macros), `include_names`
(whether the scan buffer prefixes messages with the speaker's name, Lore §3), `author_note` (whether the chat's author's
note was read) and `chat_books` (whether chat-bound books were read). With `assembly`, a trace MUST hold the engine
settings the assembly used: `state_level` (`"S0"`, `"S1"` or `"S2"`), `allow_overrides` (`true` unless the host turned
card overrides off, Preset §5.3) and `context_limit` (the host's context limit in cost units, §3.8; `null` when there is
none, Preset §8.3). An engine at "S2 within window N" (Preset §9.6, MORS State §8.2) writes `state_level` `"S2"`
and `state_window` N; `state_window` is written with `state_level` `"S2"` only. `agents_enabled` says whether the
host ran agents (MORS Agents): it is an input, since the recorded fallbacks of a commit depend on it (State §3.6);
absent, it is `false`, and every verdict's fallback is recorded. It MAY hold `transform_timeout_ms`. Per-book values
go into `run.books[].settings`.

Four numbers name a size and are not interchangeable: `turn.model.context`, the model's context as templates read it
(Preset §7.3); the context window in `run.settings`, of which a lore budget given as a fraction is a fraction (MORS
Lore §6 step 8); `run.settings.context_limit`, the host's limit for the canonical list in cost units (Preset §8.3);
and `assembly.budget.limit`, that limit as the assembly applied it.

The other inputs of a turn are on the turn (§2.3): seed, the requested target, `gen`, clock, model capabilities and
stored option selections; and in the commit stage: `R`, the reasoning text and the reply status. A trace does not carry
its input files. It fingerprints them: `run.books[].digest`, `run.preset.digest` and `run.inputs`. A bug report is a
trace plus the files the user is willing to share; Annex A describes the tool that turns the pair into a regression
case.

### 3.5 Accounting, source and load diagnostics

**Accounting.** When lore is recorded, a turn with `status: "ok"` MUST contain exactly one decision per entry of
every book read on that turn, disabled, invalid and routed entries included. Order: books in `run.books` order,
entries in book order. Exceptions:

- a book with `shadowed_by` is listed in `run.books` and has no decisions (diagnostic `accounting.book_shadowed`);
- a book without `entries` (one that exists on some turns only, such as a notes book) is accounted per turn;
- with `run.filter`, accounting covers only the listed refs; `run.books` and `deliveries` stay whole;
- an entry that MORS Lore cannot name (no usable id, Lore §3.1) has no decision; its diagnostics (`lore.invalid`,
  and any `lore.lint`) name it by `data.binding` and `data.index`, in `run.diagnostics` (§2.8);
- a book that MORS Lore leaves unbound (Lore §3.1) is not read: it is not in `run.books`, and its findings go to
  `run.diagnostics` with `data.binding`.

**Source and policy.** `run.source` says which engine produced the chat. If it differs from the policy's engine,
emit `replay.policy_differs_from_source`: the trace then describes what the policy would send, not what the source
engine sent.

**Load diagnostics.** Findings made while reading inputs go into `run.diagnostics`, not only to stderr: the preset's
and the books' load diagnostics (Preset §14, MORS Lore §6.8) and import findings. Suggested import codes:
`import.book_setting_ignored` (with `data.field`), `import.unknown_macro`, `import.field_kept`. A finding about a
whole book carries `data.binding` (a `ref` names an entry).

### 3.6 State

**State** is, for one history, the value of every chat variable of every bound owner, the pick map and the set of
locked variables (Preset §9.6, MORS State §2), and the agent fields that MORS Agents adds (§2.11). A trace writes a
state in the shape of a `mors.state` head (State §12.1): `chat`, the preset's namespace; `picks`, the pick map;
`namespaces`, every other owner's namespace by its key (one member per owner of `run.owners` other than the preset,
§2.2); and `locked`, the paths of the locked variables (State §10.4, without key segments), each once, in ascending
order of UTF-16 code units. An absent `namespaces` equals `{}`, and an absent `locked` equals `[]`, in every check and
comparison: a trace of a revision before 16, which writes neither, writes the same states as before. A trace records
state in three roles:

- **`snapshot`**: the state the assembly **actually** started from. It is an input of the assembly and the result of
  the engine's state replay.
- **Operations**: the staged writes and picks (`writes`, `picks`, `staged`), the commit (`commit.commit`), and the
  commits and manual commits of events: `manual`, `reprocess`, `send`, `greeting`, `delete` (its folds) and
  `rebuild`.
- **`state_after`**: the result, after the commit.

**`run.start_state`** is the state before the first message of the chat: MORS State §8.1 steps 1 and 2, the initial
values of every bound owner (the declared defaults, an empty pick map and no locks; or, where an import recorded one,
the chat start's base, normalised against the current declarations, State §11.3), then the chat start's seeds (State
§9.2). It is REQUIRED when `assembly` is claimed. The start-state manual commits are not in it: State §8.1 replays
them after the commits of the opening greetings (step 4), so they are `manual` events with `message_id: null`, in the
order made. A trace that claims `events` lists every start-state manual commit that a turn it records replays,
those made before the recording began included (before its first turn in `seq` order), and the folds of `delete`
events that go to the chat's start. A `rebuild` or `import` event replaces the start state for what follows it with
its own `start_state`. (A trace of a revision before 16 wrote the start-state manual commits made before the
recording into `run.start_state`. Its greetings have no commits, so that gives the same states.)

**History-correct state.** The state level of a run is `run.settings.state_level`, with `state_window` (§3.4). At S2,
every turn's `snapshot` MUST equal the state that MORS State §8.1 defines for its history (Preset §9.6):

1. the start state: `run.start_state`, or the `start_state` of the last `rebuild` or `import` event before the turn;
2. the commits of the opening greetings, the greetings that start the path (each one's active swipe), in path order;
3. the start-state manual commits, in the order the chat's start holds them: the `manual` events with
   `message_id: null` and the folds of `delete` events attached to the chat's start, in `seq` order, except that a fold
   with `first: true` goes before every start-state manual commit recorded before it (State §10.3);
4. the opening greetings' manual commits, in path order; then, for each following message of the path, its commit and
   then its manual commits.

For a continue with a target, it is the state Preset §8.2 defines: that state for the path before the target, then the
target's template part and picks, then the target's manual commits, and no other part of the target's commit (Preset
§9.4 leaves out the target's capture part; its lore part is the continue's to replace, and its recorded fallbacks and
agent parts are not in the snapshot either). A checker takes these commits from the trace when it records the whole
path, else from the chat that `run.inputs.chat` fingerprints (and, after an `import` with `result: "log"`, from the
document its `digest` names). From the trace, a message's commit is the last one recorded, before the turn in `seq`
order, for the swipe that is active on the turn's path (the last swipe that a reply, a `greeting` event or a
`select_swipe` event made active; a host with per-swipe ids names it by its id, §2.9): a reply's commit stage, a user
message's `send` event or a greeting swipe's `greeting` event, replaced by a later continue of it, or by the `after` of
a later `reprocess` event or of its item in a later `rebuild` event; its manual commits are the `manual` events
attached to it and the folds of `delete` events attached to it, in `seq` order. In particular, when a turn follows the
reply of the previous turn of the same path, and no continue, reprocess, rebuild or import came between, its
`snapshot` equals that turn's `state_after` followed, in path order, by the manual commits of that reply and then the
commits and manual commits of the messages after it (a user message's `send` event). A difference is drift
(`trace.invalid`, check `state_drift`, §7): an error at S2, and `info` below it, where Preset §9.6 lets writes from
discarded replies remain; the trace makes the drift visible. At "S2 within window N" (State §8.2), drift is an error
on a turn whose history keeps the previous turn's path, as it was, up to the message before `w`, the N-th assistant
message from the end of that path (greetings not counted; its first message when it holds fewer), with no `rebuild` or
`import` event and no change of preset or books between the two turns; on other turns it is `info`, as at S1.

**Large values.** With `run.summarise_above`, a producer MUST summarise every value of the kinds below whose RFC 8785
form, taken from the full value before any redaction, is longer than `summarise_above` UTF-8 bytes, and no other value.
Without `summarise_above`, nothing is summarised. The kinds are: the values of reads; the values of `turn` writes; and
the variable values in a state's `chat` and `namespaces` (`snapshot`, `staged`, `state_after`, `run.start_state`, and
the `start_state` of `rebuild` and `import` events) and in the `before` and `after` of a `manual` event. Pick values
(the `value` of a `picks` record, the `picks` of a commit or a fold, and a state's `picks`), `chat` and `state` writes,
and the operations of commits (every part), captures, manual commits and folds are kept whole: they are what a state
replay needs.
A pick that the pick map answers is a read (§2.5): its `value` is summarised like any read's, and the value stays
whole in the pick map that holds it. A summarised string is the redaction object of that
string as a text (§3.7). A summarised value of any other type is one redaction object over its RFC 8785 form, so a
summarised list does not keep the places of its items. A check that meets a summarised value it cannot compute skips it
(§7); a comparison reports it as not comparable (§6.3). Without `run.redaction`, summarised values carry no digest and
never compare equal (§6.3), so a producer that sets `summarise_above` SHOULD also set `run.redaction` with
`hmac-sha256`.

### 3.7 Privacy

A full trace holds the story: chat text inside the prompt, card, persona and lore text, `R`, the stored and display
text, state values, agent requests and answers. It is private by default.

**Text.** `includes_text` (default false) covers **every** text in a 0.3 trace. A 0.2 trace holds only lore text, so its
meaning there is unchanged. These are texts: message contents, `R`, `stored`, `display`, the texts of `reasoning`,
capture matches, the `gen.speaker` name, the texts of events, computed string keys in read
paths (§2.5), the strings of non-normative diagnostic `data` other than ids (§2.8), and every string inside a recorded
value (option values and selections, read values of every root, write values, draw results, pick values, state values,
operation values). With `includes_text: false`, each of them is replaced by a **redaction object**:

```json
{ "$redacted": { "length": 51,
                 "digest": "hmac-sha256:32f4a0a8f5d582e37a1fe97bbfaf3fcea2139a2b2f3f7773a934b79762f1bf06" } }
```

(The rumour capture's match in the redacted Lantern example, under the published test key
`mors-trace-0.3-test-key-not-secret`; a real key is the user's secret.)

- Inside a value, numbers, booleans and `null` stay, and a list keeps the places of its items (each item is redacted
  as a value). A map inside a value is redacted whole, as the text of its RFC 8785 form.
- Ids stay: preset ids, variable names, owner keys and paths without key segments (the keys of a `manual` event's
  `before` and `after`), pick keys, option ids, history ids, refs, binding ids, agent keys and
  operation keys (`Op.key`). A bracket segment of an operation's path (`chat.cast["Aqua"].outfit`, State §5.1) holds
  a key that a capture took from a text, so it is a text: with `includes_text: false`, it is written `[?]` in `var`,
  and the operation carries `keys`, those keys in path order, each a text (as a read's `path` and `keys`, §2.5); a
  `.<key>` segment is an author's id and stays. A path in a diagnostic's `data` (`state.locked`'s `var` and `lock`)
  is written the same way, its keys in `data.keys`. A lock path in a state's `locked` (State §10.4) is written the same
  way too, each bracket segment `[?]`; its keys are not kept, so two redacted states compare their locks by shape. Choice
  values stay where a member holds one: in `options` and `selections` when the value is one of the option's declared
  values (for a multi-choice option, each item of the list that is one), and in a read whose path starts at
  `opt.<a choice option>`; a stored selection that is not a declared value is a text, and so is a choice value elsewhere
  (copied into a variable). (Which options are choices is in the preset, so the `redaction` check needs it for this.)
  `Decision.text` keeps its 0.2 rule (§2.4).
- A read of `gen.type`, `gen.group`, `model`, `model.*`, `time` or `time.*` repeats a turn input that stays plain
  (`generation`, `gen.group`, `model`, `clock`) and stays plain too: digesting it would publish the digest of a known
  value. A read of `gen.speaker` is a text, like `gen.speaker`; a read of the bare root `gen` holds the speaker, so its
  value is one redaction object over its RFC 8785 form.
- These maps are the trace's structure, keyed by ids: `options`, `selections`, a state's `chat`, `namespaces` (and each
  namespace in it) and `picks`, the `picks` of a commit or a fold, and the `before` and `after` of a `manual` event.
  Their keys stay, and each of their values is a value. A recorded value that is a map with the single member
  `$redacted` is always written as a redaction object of its RFC 8785 form, so that a reader never mistakes it for one.
  It is the one value a trace cannot keep: without a key only its length remains, and a check or a replay that needs it
  treats it as a value it cannot compute (§7).
- Strings in a trace are valid Unicode, as RFC 8785 requires: a producer replaces each lone surrogate with U+FFFD,
  and does so before it computes a redaction object's `length` and `digest`. Texts are taken as written, never
  normalised.
- `length` is the text's length in UTF-16 code units.
- `digest` is present when `run.redaction.method` is `hmac-sha256`: HMAC-SHA256 of the text's UTF-8 bytes under a key
  that the user keeps, in lower-case hex. The key is a byte string; the published test key is the ASCII bytes of
  `mors-trace-0.3-test-key-not-secret`. `digest` is `hmac-sha256:` followed by the 64 lower-case hex digits of the HMAC.
  The key never appears in a trace. A plain hash of a short value ("yes", a name) can be guessed by trying values; a
  keyed digest cannot be guessed without the key. `run.redaction.key_id` is the first 16 hex digits of HMAC-SHA256 of
  the ASCII string `mors.trace.key_id` under the key: two traces with the same `key_id` used the same key, and their
  digests compare (§6.3). With `hmac-sha256`, `key_id` is REQUIRED: without it no digest compares (§6.3). A key MUST be
  at least 32 bytes long and SHOULD be random. A producer SHOULD use a fresh key for each report, unless the user wants its digests to compare
  with another report's: equal texts give equal digests under one key, and `key_id` names the key, so reports under one
  key can be linked. The published test key is for examples and tests only: a producer MUST NOT use it on a real chat, a
  validator SHOULD report it (§7 `test_key`, a warning) when `key_id` is `1a7d6d4517c9b9fa`, and a tool warns before it
  shares such a trace. With `method: "length"` there are no digests. Without `run.redaction`, the method is `length`.

**Titles.** Entry titles are included unless `includes_titles` is false. A report meant for players of a shared card
SHOULD omit them: titles can be spoilers.

**Book strings.** With `run.includes_keys: false`, matched keys (`matched_keys`), failing patterns (`regex_errors`),
group names (`group.name`) and book names (`Book.name`, and the `id` of a lorebook owner that has no `book.id`, §2.2)
are redaction objects, as texts are. A report meant for others
SHOULD set it: a matched key shows what the chat said. Outlet names and labels are the author's ids and stay. With
`includes_keys: false`, `message`, `policy_notes.detail` and `info` quote no book string, whatever `includes_text` says.

**Narrator content** is content that MORS Agents marks as hidden from the player (§2.11), such as a narrator agent's
private notes and the state fields it keeps; Preset's narrator messages (Preset §6.2) are ordinary chat messages, not
narrator content. Every record that carries narrator content has `visibility: "narrator"`: a message whose text is
narrator content, reads and writes of narrator fields, and the agent records that MORS Agents marks. With
`run.narrator: "marked"` (the default), narrator content is kept and marked, and tools hide it until the user reveals
it. With `"omitted"`, its texts are redaction objects whatever `includes_text` says, wherever the value appears,
including the members that carry no `visibility` (`snapshot`, `staged`, `state_after`, `run.start_state`, commit and
manual operations, capture matches and events), and its structure stays, so a viewer can say "a hidden step ran"
without the spoiler.

**Replayable traces.** `run.replayable: true` promises that every model output (`R`, `reasoning.R`, agents' requests and
answers, recorded timeouts and failures) is present in full, whatever `includes_text` and `narrator` say. A replayable
trace holds the whole story and the model's replies, so it is **private by definition**. A tool MUST warn the user
before a replayable trace, or any trace with `includes_text: true`, is shared, uploaded or attached to a report.

**What a bug report can carry.** `includes_text: false`, `includes_titles: false`, `includes_keys: false`, `narrator:
"omitted"`, `replayable: false`, with HMAC digests or lengths, and `summarise_above` (256 is enough for the common
reports), so that state that accumulates over a long chat stays one redaction object per variable. What remains is ids,
reasons, indexes, ranges, positions, counts, numbers, booleans, codes and digests. That answers the common reports: "the
mood didn't update" shows capture `mood` with `no_match: true`; "the coins broke" shows `capture.error` with `reason:
"not_numeric"` and the operation's index. What still leaks:

- the ids that authors choose (blocks, options, variables, entries, captures, choice values) can themselves be
  spoilers, as titles are;
- numbers and booleans in state stay; lengths hint at content, and capture ranges show where tags sat in `R`;
- history ids that a host derives from timestamps or file names;
- a pick key that a template built from chat text stays, because keys are ids, and so it shows that text, and every
  redaction object of the same text under the trace's key (the message it came from, reads that hold it, `[?]` keys) can
  be paired with it; such a key belongs in a private trace only;
- a text equal to a value that stays plain elsewhere in the trace (a choice value copied into a variable, an id quoted
  in a text) has a digest that anyone who sees both can pair with that value; under one key, every equal text then reads
  as that value;
- outlet names and labels, and bindings that a producer derives from book names;
- `turn.clock` and the time zone in `run.settings` say when, and in which zone, the chat was played; `time.*` reads
  repeat them;
- the digests in `run.preset`, `run.books` and `run.inputs` are plain, so that someone who has a file can check it; the
  digest of a short or common input (an empty global store, a persona that is only a name) can be guessed by trying
  values. A report tool MAY leave out the `run.inputs` members of inputs the user does not share;
- with the book in hand, `via: "key"` and the number of `matched_keys` can show which key matched;
- `model.id` names the model, which may be a private model's name.

Report tools SHOULD say so before a report is sent. A tool MUST NOT reveal the text of a book the viewer may not
read.

With `includes_text: false`, a producer MUST NOT write texts or recorded values (§3.7's list) in `info`, `extensions` or
`policy_notes.detail`.

### 3.8 Units and the cost method

`run.cost` applies everywhere: lore costs, `Delivery.units`, and the assembly's `units` and `budget`. `scale` is a
run-wide correction factor (for example tokens learned from the model's own counts); `turn.cost_scale` overrides it
per turn.

**`codepoints/4`** is a registered tokenizer name: `{"method": "tokenizer", "tokenizer": "codepoints/4"}`. A text
costs ⌈n ÷ 4⌉, where n is the number of Unicode code points in it, as written (not normalised). A lore entry's
text is its content after name substitution, and joiners cost nothing; a message's text is its content (Preset
§8.3). It is the counter that the conformance formats name `budget.tokenizer` (`mors.preset.case`) and `cost.kind`
(`mors.lore.case`).

## 4. Canonical form

Canonical serialisation is **RFC 8785 (JSON Canonicalization Scheme)**, so off-the-shelf libraries apply. Golden files
and byte comparisons use it. Human-facing output may be pretty-printed. A preset draw's `u` is serialised as the
shortest form that reads back as the same double, as RFC 8785 requires.

## 5. Human rendering (informative)

The first real run showed that printing every entry on every turn buries what a creator needs. Tools SHOULD
answer the creator's questions in order and SHOULD speak in the creator's words, not the engine's.

**Default lore view: the book report over a whole chat.**

1. **Room.** Budget and how full it runs; how many turns overflowed; what the always-on entries cost.
2. **Findings**, clearly marked as *suggestions* (they are heuristics, not trace data): entries that always fire
   together with the same keys; budget at ≥90% on most turns; large entries woken by very common keywords; entries
   that never reached the model; book settings the policy ignored (from `run.diagnostics`).
3. **Entries.** One row per entry: how often it was sent, and the most common reason it was not.
4. **Changes.** Turns where something changed compared with the previous turn, and only what changed.

**Turn view** (one turn), in this order:

1. **Prompt**: the messages, each with an origin chip ("block main", "history m2", "lore *Sallow Point*").
2. **Not in the prompt**: blocks that did not run, lore not sent, removed history, each with one sentence.
3. **State**: before and after, and who wrote what.
4. **Reply**: `R` with capture matches highlighted and stripped ranges struck through, then the stored and display
   text.
5. **Agents.**

"Changed since the previous turn" comes first. "Why did this block not run?" uses the block's `when` reads.
**Entry view** (one entry): its history as runs ("t2–t330 sent every reply; t332 didn't fit").

**Timelines** MUST fit the terminal width (bucket turns, or show the last N), print their legend every time, and name
entries, not only ids. A grid with one column per turn wraps into noise.

**Privacy in viewers.** A viewer shows a redaction object as "hidden (n characters)", hides narrator content until the
user reveals it, and runs locally: a trace is not uploaded to view it. A diff view finds the first divergence of two
traces, taking the run first, then turns and events in `seq` order (by position when there is no `seq`), and within
each in canonical order (§4), and stops at "inputs differ" when they do (§6.2). The checker site is expected to offer a
reference viewer with these properties.

**Creator wording.** Suggested sentences (translatable; `«…»` are the data):

| Value | Wording |
|---|---|
| via `constant` | always on |
| via `key` / `secondary` | the chat mentioned «mill» |
| via `recursion` | pulled in by another entry: «harbour» in *Harbor Town* (uses `woken_by`) |
| via `tag` | pulled in by *Mill* |
| via `sticky` | still active from an earlier reply (2 more replies) |
| `disabled` | switched off |
| `invalid` | has a mistake, so it never runs: «two entries share this id» |
| `unsupported_condition` | uses something this app can't do: «probability» |
| `delay` / `cooldown` / `window` | waits until message 10 / resting for 2 more replies / outside its message range |
| `no_key_match` | not mentioned in the last 2 messages |
| `secondary_logic` | mentioned, but its extra condition failed |
| `exclude_recursion` | only other entries mention it, and it ignores them |
| `recursion_limit` | the chain of entries pulling each other in was too long |
| `regex_error` | a pattern key is broken: «…» |
| `chance` | random roll said no this time (0.62, needed under 0.50) |
| `group_lost` | its group «weather» picked *Rain* instead |
| `budget_cut` | didn't fit: needs 900, 420 left |
| `budget_overflowed` | not tried: the lore budget was already full |
| `unbound_outlet` / `unbound_slot` | fired, but your preset never places «hidden» / has no place for it |
| `unbound_slot` (Author's Note slot) | fired, but the Author's Note is not in the prompt |
| `dropped` | fired, but its text was lost while the request was built |
| `routed` | sent another way (memory) |
| `fired_empty` | fired, but has no text to send (or a prompt rule removed all of it) |
| block `when_false` | its condition was false: «opt.pov == 'second_present'» (pov is «third_past») |
| block `toggle_off` | switched off in the preset's options |
| block `generation_type` | only runs for «continue» |
| block `invalid` | has a mistake, so it never runs (see the load findings) |
| block `source_empty` | nothing to show: the card's «scenario» is empty |
| block `empty` | ran but wrote nothing (it only sets values) |
| block `override_applied` / `override_blocked` | replaced by the card's own «post-history instructions» / the card has its own text, but overrides are off |
| block `limit` | stopped: hit the «draws» limit |
| block `trimmed` | removed to fit the context (with the removed messages) |
| capture `no_match` with `ran: true`, and no `capture.error` for it | the model didn't write «[MOOD: …]» this time |
| capture with `ran: false` | didn't run: its condition was false («…»), or it has a mistake |
| capture with `ran: false`, of another source | runs on «your messages» / «greetings», not on replies |
| `state.locked` | «chat.mood» is locked, so this reply's change to it was skipped |
| `capture.error` | «[COINS: lots]» isn't a number, so nothing from this reply was applied and the tags stay visible: fix the text and reprocess |
| transform skipped, `timeout` | «Signboard card» took too long and was skipped on this message |
| transform `when_false` | «Signboard card» did not run on 3 messages: its condition was false («opt.signboard») |

Timer counts use the policy's unit (§1.2): "replies" under the `portable` policy, "messages" under policies that count
messages.

## 6. Comparison (conformance)

This section is the one place for comparison rules. The conformance formats cite it (§6.5).

### 6.1 Four classes

Every member of a trace other than the steering members below is in one of four classes.

| Class | Members | Compared |
|---|---|---|
| **Inputs** | `run`: `preset`, `owners` (the documents bound), `books` (by `binding`, `scope`, `digest`, `entries`, `shadowed_by` and `settings` as §6.4 names them; `name` and `revision` are informative), `inputs`, `start_state`, the `run.settings` members that §3.4 names, except `transform_timeout_ms`, `seed`, `filter`, `cost` (where the counter rule below makes it one). Turn: `index`, `chat_length`, `generation`, `greeting_index`, `message_id`, `seed`, `requested_target`, `reply`, `preset`, `gen`, `clock`, `model`, `selections`. Commit stage: `status`, `reason`, `R`, `reasoning.R`. Events: `kind`, `message_id`, `swipe`, and what the user supplied or the chat held (the `ops` and `scope` of a manual commit; the `before` and `edited` texts of an edit; the `sent` text of a send; a greeting's `card_greeting` and `text`; a reprocess's `text`; `hidden`; the `ids` of a delete; a rebuild's `seeds` and each of its messages' `message_id`, `swipe` and `before`; an import's `digest` and `position`). Recorded timeouts: each transform record with `reason: "timeout"` (by transform, effect and target), each `capture_errors` item with `reason: "timeout"`, and each `lore.regex_timeout` diagnostic (by `ref` and `data.trigger`, MORS Lore §6.8); agents' recorded answers and timeouts (MORS Agents) | must be equal; otherwise the comparison reports **inputs differ** (§6.2), not "the engines disagree" |
| **Decisions** | Assembly: `options`, `snapshot`, `blocks`, `messages`, `reads` (of every root, input roots included, §2.5), `writes`, `draws`, `picks`, `staged`, `removed`, `transforms`, `unmatched`, `when_false`, `diagnostics`. Prompt: `prompt.messages` (without `native`), `prompt.diagnostics`. Commit stage: `captures`, `stripped`, `commit`, `state_after`, `stored`, `display`, `reasoning.stored`, `reasoning.display`, `reads`, `transforms`, `unmatched`, `when_false`, `diagnostics`. Events: their results (`captures`, the `before` and `after` of a reprocess and of a manual commit, an edit's `captures` and `commit`, the `commit` of a send and of a greeting, `stored`, the transform records, `unmatched`, `when_false`, `reads`, `diagnostics`; a rebuild's `start_state` and its messages' `captures` and `after`; an import's `result` and `start_state`; a delete's `folds`, `rolled_back` and `moved`). Turn: `target`, `diagnostics`. `run.diagnostics`. (In every place, diagnostics of the codes this spec defines, §2.8, and of codes that no MORS module defines are informative.) The lore part, as §6.4 compares it. Agent results (MORS Agents) | yes |
| **Measured** | `units` (on messages, blocks, removals and deliveries), `assembly.budget`, the lore part's `budget` and `cost` | only when both traces use the same `run.cost` and the same `cost_scale` |
| **Informative** | every `info` member; `$schema`, `producer`, `extensions`; `run.mode`, `run.source`, `turn.mode`, `turn.recomputed`; `turn.id`, `seq`; `turn.message_count`; the other `run.settings` members, `transform_timeout_ms` among them (a timeout that happened is an input where it happened, §6.1); the privacy settings (`includes_text`, `includes_titles`, `includes_keys`, `narrator`, `replayable`, `redaction`, `summarise_above`); `Decision.title`, `Decision.text`, `policy_notes`; `Book.name`, `Book.revision`; the lore part's other members (`passes`, `woken_by`, `matched_keys`, `roll`, `group`, `timers`, `placement`, `regex_errors`, the delivery records apart from their `units`); `Delivery.message`; `origin.native`; `Diagnostic.message`, and the `data` members that no module makes normative; the diagnostics of the codes this spec defines (§2.8) and of codes that no MORS module defines | never |

**Steering members.** `format`, `version`, turn `status`, `producer.records`, `producer.policy`, `producer.implements`,
`turn.cost_scale` and `run.cost` (outside the counter rule) are not compared; they decide what is: the rules that apply,
coverage (§6.2), the kinds (§6.2), the lore rule (§6.4) and the measured values. `run.agents` and the other reserved
members are classed by MORS Agents (§2.11).

Informative values outside `info` exist only for 0.2 compatibility, for identity and ordering, and for settings.
Every new informative value goes under `info` (§2.10).

**The counter.** `run.cost` is an input wherever it changed a decision: on a turn where either trace removed messages
(`removed` not empty), has a `trimmed` block, reports `budget.overflow`, or has a lore `budget_cut` or
`budget_overflowed` stop. Elsewhere two traces with different counters are compared as usual, without their measured
values.

### 6.2 Procedure

1. **Coverage.** Only the record kinds that both producers claim are compared: the intersection of their `records`.
   The report says which kinds were compared and which only one trace has. Events are compared only when both traces
   claim `events`. A member that one trace records and the other does not (§3.1) is not compared; the report lists it
   with the coverage.
2. **Alignment.** Turns align by their position in `turns`, events by their position in `events`. Traces with
   different numbers of turns, or of events when both claim `events`, differ in their inputs.
3. **Inputs first.** If an input of an aligned turn differs, the report says **inputs differ** for that turn and names
   the members. It does not report the turn's decisions as a disagreement between engines; it MAY list them, marked as
   following from different inputs. This is 0.2's `trace.inputs_changed`, applied to comparison. If a run input differs,
   every turn is reported so. If an event's input differs, every later turn and event (in `seq` order) whose path
   includes the event's message is reported so; for a manual commit on the start state (`message_id: null`), a `rebuild`
   or an `import`, every later turn and event. Across hosts, `run.inputs.chat` differs even for one chat (§2.2); a
   comparison of traces from different hosts MAY leave it out, and its report says so. An input that is not comparable
   (§6.3) is reported **not comparable**, with the reason; the turn's decisions are then treated as under a differing
   input. A turn that is `unavailable` in one trace and not in the other is reported as coverage, not as a disagreement.
   On a `regenerate`, `swipe` or `continue` turn, `index`, `chat_length` and, on a continue with a target,
   `reply.message_id` follow from `target` (§2.3). When both traces record the same `requested_target` and their
   `target`s differ, the report gives the disagreement on `target` and does not report those members as inputs differ.
4. **Decisions.** Drop every `info` member and the other informative members (§6.1). Compare the rest in canonical
   form (§4), list by list as §6.3 says. A report gives the first divergence first, taking the run first, then turns
   and events in `seq` order (by position when there is no `seq`), and within each in canonical order (§4).
5. **Measured values** are compared under §6.1's condition.

### 6.3 Lists and values

- **`blocks`**: item by item, in order (`block_order` fixes it); two blocks that share an id are told apart by their
  place.
- **`messages`**: the whole list, item by item: `role`, `content`, `origin`, `visibility`.
- **`reads`**, **`writes`**, **`draws`**, **`picks`**, **`removed`**, **`captures`**, transform records: item by item,
  in order; the lists must have the same length.
- **`unmatched`**: as lists. **`when_false`**: item by item, in order, each item's `on` as a list.
- **`options`**, **`snapshot`**, **`staged`**, **`state_after`**: as wholes, leaf by leaf: a whole is equal when every
  leaf is equal, differs when a leaf differs, and is otherwise not comparable, with the leaves that are not comparable
  named. In a state (also `run.start_state` and an event's `start_state`), an absent `namespaces` equals `{}` and an
  absent `locked` equals `[]` (§3.6). **`commit`** (also a commit in an event, and a fold): as a whole, leaf by leaf
  like `snapshot`, where an absent part equals an empty one (`[]`, or `{}` for `picks`, §2.6); `capture_errors` is
  absent when no capture failed. A `manual` event's `before` and `after` compare as wholes, a key without a dot read
  as the path `chat.<key>` (§2.7).
- **Diagnostics**: per place (`run`, each turn, each stage, each event), as a multiset. Each item compares `code`,
  `severity`, `ref`, `id`, `path`, `pos`, `agent` and the normative `data` members (§2.8).
- **Values** compare by JSON equality (`1` equals `1.0`). A preset draw's `u` compares exactly; the lore part's
  `roll.value` as 0.2 says (truncated to 10 decimals).
- **Redaction objects.** Two redaction objects differ when their lengths differ. Otherwise, when both carry digests
  and both traces have the same `run.redaction.key_id`, they are equal if the digests are equal and differ if not:
  under one key, equal texts give equal digests (§3.7). In every other case they are **not comparable**: the report
  says so and never counts them as equal. A redaction object and a text differ when the text's
  length (for a summarised value that is not a string, the length of its RFC 8785 form) is not `length`; otherwise they
  are not comparable, unless the comparator holds the key and computes the digest. A summarised value that is not a
  string has the redaction object of its RFC 8785 form, which is also the redaction object of a string equal to that
  form: a comparison cannot tell them apart.

### 6.4 The lore part

The lore part keeps the 0.2 rule. Its meaning is unchanged for everything 0.2 could record; `fired_empty` also covers an
entry that a preset's prompt transforms empty (§2.4), which a 0.2 trace could only report as `dropped`. Two traces under
the same policy **agree** on lore when, for every turn and every `ref`, `result`, `stopped_at`, `reason`, `via` and
`pass` are equal, and, for every anchor `at` (anchor, depth, role, outlet, label), the delivered refs are the same and
in the same order. Delivery records, `message`, `in` and how buckets are split into messages are **layout**, not lore
decisions, and are not compared; the layout of the prompt is compared through the assembly's message origins. `units`,
`cost` and `budget` are compared only with the same cost method, tokenizer and scale. Traces under different policies
are compared only to produce a difference report.

Two traces that claim only `lore` compare, as inputs, `run.books` (as §6.1 lists them; of `settings`, only the members
that MORS Lore's `ScanSettings` names, Lore §3: the others are informative), the `run.settings` members that §3.4 names
for `lore`, `run.filter`, and the turns' `index`, `chat_length`, `generation`, `greeting_index` and `seed`; their
diagnostics compare as §6.1 says (MORS Lore's codes are decisions, this spec's are informative).

### 6.5 Test cases

A conformance case's `expect` member is a part of a turn (Annex A). A runner compares it with the produced trace by the
rules of this section, restricted to the members and fields that the case lists. The case format keeps its own
conventions. A `null` inside an expected item means the member must be absent when the member is never `null` in a trace
(a diagnostic's `path`, a decision's `roll`). A member that may be `null` compares by JSON equality, so a `null` there
is the value `null`, and such a member cannot be asserted absent. A member may be `null` when its type in §2 allows it,
or, for a diagnostic's `data` member, when the module that defines the code says so (`lore.unbound_anchor`'s `fallback`,
Preset §14). A block's `reason` is always present (§2.5), so a `null` reason means "no reason". The case format's
documented aliases apply (Annex A).

## 7. Validation

A validator reports each finding as `trace.invalid`, with the rule it breaks named in `data.check`, as MORS Lore reports
`lore.invalid` and MORS Preset `preset.invalid`. It checks the schema first: a document that fails the schema gets
`trace.invalid` with check `schema` and is not checked further. Then it checks the rules below. Check names are stable.
Every finding is an error, except `state_drift` below S2 and outside an "S2 within window N" (§3.6), which is `info`,
and `test_key`, which is a `warning`.
Rules marked "with the preset" need the preset file (its digest matches `run.preset.digest`), and rules marked "with the
input files" also need the files that `run.inputs` fingerprints; a validator without them skips them and says so. A
check that needs a value it cannot compute (a redacted or summarised value whose digest it cannot form) is skipped for
that item, and the validator says so; a skipped check neither passes nor fails. With `run.filter` (§3.5), the refs that
the filter leaves out have no decision on any turn; `ref_unresolved`, `delivery_mismatch` and `lore_origin` do not test
them. `trace.inputs_changed` is not a validation finding: it stays the producer diagnostic of §3.3, as in 0.2.

| Check | Rule |
|---|---|
| `schema` | The document fails the schema. |
| `records` | On a turn with `status: "ok"`, a member of a claimed kind is absent, or a part of a kind that is not claimed is present (§2.1, §3.1); a turn that records an `assembly` lacks one of `seed`, `target`, `gen`, `clock`, `model` and `selections` (§2.1); a kind with a dot is claimed without its parent; `commit` is claimed without `assembly` (§2.1); a turn that records an assembly has neither `turn.preset` nor `run.preset`; `assembly` is claimed and `run.start_state` is absent (§3.6); `assembly` is claimed and `run.settings` lacks `state_level`, `allow_overrides` or `context_limit` (§3.4); a `send` event has `captures` without `commit` or `commit` without `captures` (§2.7); the trace claims `lore`, its `run.mode` is `replayed`, and `run.settings` lacks `window` or `budget` (§3.4); a turn whose mode or `generation` is `preview` has a `commit` stage; a turn that records an assembly has `generation: "preview"`; `prompt` and `assembly` are both claimed. |
| `owners` | `run.owners` lists a key twice or a binding twice, or its owner of kind `preset` is not its first item; with `run.owners`, a state other than `staged` (`snapshot`, `state_after`, `run.start_state`, an event's `start_state`) has a member of `namespaces` whose key is no owner's, or none for an owner other than the preset; a member of `staged.namespaces` names no owner; a state's `locked` is not in ascending order of UTF-16 code units (§3.6). |
| `seq` | Two turns or events share a `seq`, or a document with events has a turn or event without one; `turns` or `events` is not in `seq` order. |
| `turn_inputs` | `turn.seed` or `run.seed` is not a decimal without leading zeros of at most 2^64 − 1 (§3.3); `target` is not `null` on a turn whose generation §2.3 gives no target; on a `regenerate`, `swipe` or `continue` turn, `requested_target` is not `null` and `target` differs from it (Preset §8.2: the target is the message the host names); `message_id` and `reply.message_id` are both present and differ (§2.3). |
| `ref_unresolved` | On a trace that claims `lore`: a ref names a binding that is not in `run.books`; or, on a turn that records lore, an entry with no decision on that turn (in `deliveries`, `woken_by`, `group.winner`, origins and transform targets), unless `run.filter` leaves it out (§3.5). |
| `accounting` | Lore accounting fails (§3.5): an entry has no decision or several, or decisions are out of order. |
| `delivery_mismatch` | A `placement.delivery` or `placement.deliveries` indexes no delivery of the same turn; a delivered entry is in no delivery; a delivery lists an entry whose decision does not point back to it. |
| `block_order` | With the preset: `blocks` does not list every block exactly once, in document order. |
| `message_index` | The `index` of each message is not its position in its list (`assembly.messages`, `prompt.messages`). |
| `origin_mismatch` | In an assembly: a message is not listed in exactly one block's `messages` (none for the origins `depth_prompt`, `lore`, `continue` and `channel`); a `{block}` origin names another block than the one that lists it; a `{history}` message is listed by a block that is not the history block; an `{examples}` origin names another block than the one that lists it; a block's `messages` is not ascending. In an assembly, a message has the `{native}` origin. In a prompt, a message has the `{block}`, `{examples}` or `{channel}` origin (§2.5). |
| `lore_origin` | On a turn that records lore and an assembly or a prompt: an origin names an entry whose decision on that turn is not `delivered`; or a `delivered` entry is named by no origin, unless its text reaches the prompt only through a template's `card` root (§2.5). |
| `read_root` | A read's `path` does not start at a root of Preset §7.3, or starts at one that its expression may not read (Preset §7.8): `turn` or `source` in a block `when`; a root other than `opt`, `chat` and `state` in a preset capture's or a transform's `when`; a root other than `chat`, `state`, `global` and `history` in a lorebook capture's `when` (a read with `binding`, MORS State §15.2 item 3); a root other than `opt`, `chat`, `state`, `global`, `char` and `user` in transform tags; with the preset, `source` outside the `content` of a wrapper. |
| `draw_index` | `draws[].index` is not 0, 1, 2… in list order. |
| `pick_mismatch` | At S1 or S2, a draw with `fn: "pick"` has no `picks` record whose block, `pos` and value equal the draw's block, `pos` and `result`, or a `picks` record has no such draw; a block with reason `limit` is exempt (its picks are undone). |
| `staged_mismatch` | The variables of `staged.chat` and `staged.namespaces` are not those that the staged writes (of `chat` and `state`) wrote in a namespace that a bound owner holds (§2.5); with the preset (and, for another owner's namespace, its document), a value is not the result of applying those writes in order, each as a `set` of its `value` by the writer `preset` (MORS State §5.2: conformed with the snapshot's value as base, unchanged while its variable is locked in `snapshot`), over the snapshot and the turn's lore part (`commit.lore`; a value that the lore part writes is skipped when the turn has no commit); `staged` holds `locked`; or `staged.picks` is not the staged picks. |
| `commit_mismatch` | On a committed turn: `commit.template` is not the staged writes of `chat` and `state` as `set` operations of their `value`s, in evaluation order (for a continue with a target: the target's template part followed by them, so the list ends with them, Preset §9.4; with the input files, the part before them is not the target's template part as the chat holds it); `commit.picks` is not `staged.picks` (for a continue with a target: the target's picks joined by the new ones); `commit.captures` is not one record `{capture, binding?, ops}` for each capture of the commit stage whose `ops` is not empty, in capture order, with that capture's id, `binding` and `ops`; a capture listed in `commit.capture_errors` has operations, or `commit.capture_errors` is not in capture order; `commit.lore` names an entry twice, or has an item with empty `ops`. In any commit of the trace: it holds a part that its message does not have (MORS State §7.1): `seeds` on an assistant message's commit; anything but `captures` and `capture_errors` on a user message's (a `send` event's); `lore`, `template`, `picks` or `agents` on a greeting swipe's (a `greeting` event's); a part other than `seeds` and the capture part differs between the `before` and the `after` of a `reprocess` event, or between those of an item of a `rebuild` event (where `seeds` may differ too, on a greeting); `lock` or `unlock` outside a manual commit or a fold; `picks` in a manual commit of a `manual` event. |
| `capture_mismatch` | `no_match` is not "`matches` is empty"; `matches` and `ranges` differ in length; the ranges are not in text order; a range ends before it starts; a capture with `ran: false` has matches; a capture with `no_match: true` has operations; on a turn that is not a continue with a target, a range lies outside `R`, or, when the assembly's list ends with an assistant message, outside that message's `content` followed by `R` (a prefill that starts the reply is part of the text captures read, Preset §9.4; a continue's captures run over the target's raw reply followed by `R`, and a `reprocess` or `rebuild` event's over a text the trace need not hold); in a `send` event, a range lies outside `sent`; in a `greeting` event, outside `text`; in a `reprocess` event that has `text`, outside `text`; two records of one list name the same capture (`id` and `binding`); a record without `binding` follows one with `binding`; with the preset, the records without `binding` are not every capture of the preset once, in document order, or one whose `source` (default `reply`) is not the source of the stage or event (`reply` for the commit stage, `user` for a `send` event, `greeting` for a `greeting` event, the message's for a `reprocess` or `rebuild` event) has `ran: true`. |
| `stripped_mismatch` | With the preset (and, for a lorebook's captures, its book): `stripped` is not the merged union of the ranges of the captures with `strip: true` that are not listed in `commit.capture_errors` (by `capture` and `binding`), without the ranges that overlap a range of a capture listed there (Preset §9.4 step 4). |
| `commit_status` | A `quiet` or `impersonate` turn whose commit stage is not `discarded` with that reason; on a turn with a commit stage, `reply` is `null` while the stage is not `discarded`, or not `null` while it is. |
| `transform_mismatch` | An `unmatched` item has a record with the same transform and effect in the stage; two `when_false` items of a stage share a transform and effect (in the assembly and in an `edit` or `send` event, which run one effect, two items share a transform); a `when_false` item has an effect the stage does not run (`prompt` in the assembly, `stored` or `display` in the commit stage, `stored` in an `edit` or `send` event); an item lists a target twice, or a target on which the same transform and effect has a record; with the preset, `unmatched` or `when_false` is not in document order; with the preset and the input files (the lore entries and the chat), transform records are not in the order of §2.5; the targets of a `when_false` item are not in the target order of §2.5; a transform record has an effect that its stage does not run, or an input its target cannot have (`lore` on a target other than `{lore}`; `assistant`, `user` or `reasoning` on a `{lore}` target). |
| `removal_mismatch` | A message's `{history}` origin, or an assembly transform record, read or `when_false` target, names the `from` or `to` of a history removal (a record with `reason: "timeout"` excepted); an assembly transform record, read or `when_false` target names a chat message that is the `{history}` or `{continue}` origin of no message (§2.5) (a record with `reason: "timeout"` excepted); the assembly has two history removal items; a removed example dialogue is the dialogue of an `{examples}` origin. |
| `continue_mismatch` | On a continue turn with a target: in the assembly, the last message's origin is not `{continue}`; or the commit stage is not `discarded` and `reply.message_id` is not `target`. On a continue turn without a target: a message has the `{continue}` origin. |
| `state_drift` | A turn's `snapshot` differs from the state its history defines (MORS State §8.1, §3.6): an error at S2, also at "S2 within window N" on the turns §3.6 names, else `info`. |
| `redaction` | With `includes_text: false`, a text is plain (with the preset, for choice values, §3.7), other than a model output of a trace with `replayable: true` (§3.7); with `narrator: "omitted"`, narrator text is plain, with the same exception; with `includes_keys: false`, a book string is plain; a digest is present while `run.redaction.method` is not `hmac-sha256`; a redaction object appears where neither `includes_text`, `includes_keys`, `narrator` nor `summarise_above` allows one, other than a recorded `$redacted` map (§3.7); a redaction object has no digest while `run.redaction.method` is `hmac-sha256`; a read's `keys` does not have one item per `[?]` in its `path` (§2.5); an operation's `keys` does not have one item per `[?]` in its `var`, or an operation has `keys` or a `[?]` segment while `includes_text` is true (§3.7); with `includes_text: false`, an operation's `var` has a bracket segment other than `[?]`. |
| `test_key` | `run.redaction.key_id` is `1a7d6d4517c9b9fa`, the published test key's (§3.7). A warning: the examples use that key on purpose. |
| `replayable` | With `replayable: true`, a model output is absent or redacted. |

## 8. Open questions

- **Evidence spans.** Pointing at the message and offsets that matched is useful, but costs size and can leak text.
- **Group scope.** `group.name` is bare; a qualified name or a `scope` member would name a shared group's namespace
  without looking at the book.
- **Correlated fragments** (a JanitorAI entry writing both personality and scenario): one decision with several
  placements is now possible via `placement.deliveries`; is that enough?
- **Semantic evidence:** provider, rank and score on the decision.
- **Lore timers after acceptance**: timers started by an accepted reply are still per-turn lore decisions; the commit
  stage could record them.
- **Per-character visibility** (who may know a fact) as a stage before match.
- **A shared text pool.** A long chat repeats its history in every turn's prompt, and with `includes_text` the lore part
  repeats its entries' text in every turn. The first independent implementation measured full traces of 277–500 turns at
  50–215 MB, most of it the chat's own text repeated. The rules of §2.5 (one history removal item, transform records
  only on the messages that stay) bound a turn's assembly by the context limit (`run.settings.context_limit`, §3.4):
  once the chat outgrows the limit, a turn stops growing with it. With `summarise_above` (§3.6), state kept in variables
  is one redaction object per variable in a trace without text. A turn still grows with the chat when there is no
  context limit, or until the chat reaches it (the prompt is then the whole chat); when a `chat` write or an operation
  writes a growing value (a list that a template, a capture or a manual commit appends to), since §3.6 keeps those
  whole; and when nothing is summarised. The lore part grows with the book, not with the chat. A content-addressed pool
  of texts, writing a `{history}` message's content by reference to the chat, or writing a turn's `snapshot` by
  reference to the previous turn's `state_after` with the manual commits in between (§3.6), would shrink full traces
  further, but each complicates the schema, the canonical form or the drift check. A trace that is not replayable could
  also summarise the values of `chat` writes and operations. Deferred to 0.4, together with a JSON Lines transport.
- **A host-independent chat digest.** `run.inputs.chat` digests the chat as the host keeps it (§2.2), so two hosts never
  agree on it. A digest over a defined form (each message's id, role, stored text, active swipe and commit) needs a chat
  format that MORS does not have yet.
- **Per-turn settings.** `run.settings` holds one value per setting for the whole document. A session that changes a
  setting between turns cannot say so yet; an optional `turn.settings` over `run.settings` is a candidate.
- **Native prompts.** The `prompt` kind records `system`, `user` and `assistant` messages for one request. Tool
  messages, reasoning blocks, several requests per generation, and units and budget removals for a native list are left
  to a later version.
- **Character spans** (which characters of message 3 came from which lore entry): an optional `parts` member later.
- **A JSON Lines transport** for long recordings, as an informative note.
- **Lore comparison.** The lore part keeps 0.2's selective rule (§6.4). A later version may compare it structurally,
  like the other parts.

## Annex A. Mapping from test cases (informative)

Under this spec, a `mors.preset.case` `expect` member is a trace member with the same name and item shape. The list
below points from case members to trace members; it is not a translation.

| Case member | Trace member |
|---|---|
| Preset `options`, `snapshot`, `blocks`, `messages`, `draws`, `writes`, `picks`, `staged`, `removed` | `turn.assembly.<same name>` (a case lists `role` and `content` in `messages`; to expect origins, it lists the messages under `expect.turn.assembly.messages` instead, `origin` included) |
| Preset `captures`, `commit`, `state_after`, `stored`, `display` | `turn.commit.<same name>` (a book's captures with `binding`, after the preset's, State §6.6; a commit with every part of MORS State §7.1, an absent part equal to an empty one, §6.3) |
| Preset `snapshot`, `staged`, `state_after` with `namespaces` and `locked` | the same members of the trace's states (§3.6); `namespaces: {}` equals an absent `namespaces`, and `locked: []` an absent `locked`, as in both formats |
| Preset `expect.commit: null` | `turn.commit.commit: null` |
| Preset `turn` | the turn itself, on the members it lists |
| Preset and Lore `diagnostics` | the union of `run.diagnostics`, `turn.diagnostics` and each stage's `diagnostics`, as a multiset, without the diagnostics of this spec's codes (§6.1) (for a refused preset, `run.diagnostics` alone, §3.2) |
| Lore `decisions` | `turn.entries`, by entry |
| Lore `no_decision` | no item of `turn.entries` has that ref |
| Lore `by_slot`, `texts` | derived from `turn.deliveries` (the slot key from `at`) |
| Lore `passes`, `budget_used` | `turn.passes`, `turn.budget.used` |
| Lore `rolls` | none: addresses are not traced; the case runner compares them |
| A planned `mors.agent.case` `expect` | `turn.agents` or `events[].run` (MORS Agents) |

The case inputs map to trace inputs: `seed` → `turn.seed` and `run.seed` (a stored seed, in decimal, §3.3); `clock` →
`turn.clock`; `model` → `turn.model`; `gen.type` → `turn.generation`; `gen.group`, `gen.speaker` → `turn.gen`;
`gen.target` → `turn.requested_target` (the resolved target is `turn.target`); `options` → `turn.selections`; `state`
(completed from the declared defaults, its `namespaces` and `locked` included) followed by the seeds of `start` →
`run.start_state` (MORS State §8.1 steps 1 and 2); `start` → `run.inputs.start` (digested as `null` when the case leaves
it out), and each of its `manual` commits, in order, → a `manual` event with `message_id: null` when the trace claims
`events` (§3.6); `books` → `run.books` (`binding`, `name` the book's name, `scope` from `kind`, `digest` over the book)
and, for each book that declares chat variables, an item of `run.owners` with the key its `book.state.namespace` names
and its binding, after the preset's (key `chat`); an entry of `lore` that names an entry of a book in `books` → an
admitted entry, whose effects are the `lore` part of `turn.commit.commit`; `engine` → `run.settings` (`state_window`
included); `budget` → `run.cost` and `run.settings.context_limit` (without `budget`: `codepoints/4` and `null`,
`tests/FORMAT.md`); `reply.text` → `turn.commit.R` (with the prefill removed when `includes_prefill` is true);
`reply.status` → `turn.commit.status` (`completed` gives `committed` and `stopped` gives `kept_stopped`, except on an
`impersonate` or `quiet` turn, which is `discarded` with that reason; no case gives a failed generation or a stopped
reply that the host does not keep); `reply.reasoning` → `turn.commit.reasoning.R` (a `null` `reply.reasoning` gives
`reasoning: null`); `reply.id` → `turn.reply.message_id` (`"reply"` when absent; on a continue with a target whose
commit stage is not `discarded`, the target's id, §2.3); `preset` → `run.preset`; `card`, `persona`, `lore`, `global`,
`author_note`, `memory`, `channels` and `group` → the digests in `run.inputs` under the same names (a member the case
leaves out is digested as `null`, as FORMAT reads an absent `author_note`); `history` → `run.inputs.chat`, its commits
with every part of MORS State §7.1 included (a greeting's commit, a user message's captures, `lock` and `unlock` in
manual commits, a fold's `picks`); the checks that need the chat's commits (§3.6) read them from it. A case runner
writes `run.mode: "replayed"`.

**Documented aliases.** Cases keep their names; traces use one name:

- `level` (cases) is `severity` (traces);
- the lore case's `stage` is `stopped_at`;
- the lore case's ref string `"binding/entry"` (split at the first `/`) is a `Ref`;
- a lore case flattens a diagnostic's `data` members into the item;
- `budget.limit_tokens` (Preset cases) is `run.settings.context_limit`; `budget.tokenizer: "codepoints/4"` (Preset
  cases) and `cost.kind: "codepoints/4"` (Lore cases) are `run.cost` `{"method": "tokenizer", "tokenizer":
  "codepoints/4"}` (§3.8);
- a lore case's `budget.tokens` is the lore budget (`turn.budget`, `run.settings`); a preset case's budget is the
  context budget (`assembly.budget`).

**From a trace to a case.** Because the shapes are the same, a trace and the files it fingerprints (§3.4) can become
a regression case without retyping: a tool reads the files whose digests match, writes the turn's inputs as case
inputs, and writes the turn's assembly and commit members as `expect`, cut down to the claimed records. A user's bug
report (a trace and the files they are willing to share) then becomes a case. The checker is expected to offer this
tool next to the reference viewer (§5).

## Annex B. Changes from 0.2 (informative)

- `version` is `"0.3"`. A 0.2 document becomes a schema-valid 0.3 document by changing it, apart from the narrowings
  below (seeds, `message_id`, typed settings).
- New turn parts: `assembly` and `commit` (Preset §15), `prompt` (the message list of an engine that does not run a
  MORS preset, §2.5), and the reserved `agents`. New document member `events`.
- New turn members: `id`, `seq`, `target`, `requested_target`, `reply`, `preset`, `gen`, `clock`, `model`,
  `selections`, `info`.
- New run members: `preset`, `inputs`, `start_state`, `includes_keys`, `replayable`, `redaction`, `narrator`,
  `summarise_above`, `info`, and the reserved `agents`. New producer members: `implements`, `records`; `policy` is
  required only when the trace claims `lore` (§2.1), and `implements.lore.profile` gains `core`.
- `entries`, `deliveries` and `budget` are required by the `lore` kind instead of by the schema (§2.1, §3.1).
- `Diagnostic` gains `id`, `path`, `pos` and `agent`; `Decision` and `Delivery` gain `info` (§2.10).
- `includes_text` covers every text; redaction objects replace texts (§3.7). With `includes_keys: false` (the default
  is `true`, which is what 0.2 does), book strings are redaction objects too, so `matched_keys`, `regex_errors`,
  `group.name` and `Book.name` accept them.
- `fired_empty` also covers an entry that a prompt transform empties (§2.4).
- Seeds are decimal without leading zeros (§3.3), and `message_id` is not empty: the schema now rejects a 0.2 document
  that writes a zero-padded seed or an empty `message_id`.
- `run.settings` types the members §3.4 names (`state_level`, `allow_overrides`, `context_limit`,
  `transform_timeout_ms`): a 0.2 document that used one of these names with another type (`"context_limit": "8k"`) is
  not a schema-valid 0.3 document.
- Continue is its own turn (§3.2). Comparison (§6) and validation (§7) are new sections. The lore part compares as in
  0.2 (§6.4); diagnostics of MORS Lore and MORS Preset codes are compared too, and a turn `unavailable` in one trace
  only is coverage (§6.2); `ref_unresolved` also checks refs in origins and transform targets.
- Rules new in 0.3 that a check finds in a 0.2 document (§7):
  - with `includes_text: false`, the strings of non-normative diagnostic `data` are redaction objects or left out (§2.8,
    §3.7; check `redaction`);
  - with `lore` claimed and `run.mode: "replayed"`, `run.settings` holds `window` and `budget` (§3.4; check `records`),
    which Trace 0.2 §3 already required.
- Rules new in 0.3 that a 0.2 document may not follow; no check finds them (§7):
  - a continue is its own turn (§3.2): 0.2 left continues open, so a 0.2 document may have folded one into its
    reply's turn; a producer that lists the continue as an `unavailable` turn with `replay.continue_skipped` follows
    the rule;
  - a diagnostic `message` quotes no text when `includes_text` is false (§2.8);
  - a replay holds only the generations of the replayed path (§3.2);
  - in the lore part, a decision that did not reach admission has no `cost`, `roll` is only the entry's probability
    roll, and the `portable` policy's `timers` have the values §2.4 gives; 0.2 did not say;
  - diagnostics sit in the places §2.8 gives (`replay.simulated_seed` in `run.diagnostics`), with the normative `data`
    of this spec's codes (`binding` on `import.*`).

**Changes within the 0.3 draft**, made in place with the Preset revisions they follow:

- **With MORS Preset 0.1 revision 15** (2026-12-25): a commit records its capture part per capture. `captures` holds
  capture records `{capture, ops}`, one per capture that applied, and is never `null`; `capture_errors` lists the
  captures that failed and replaces `capture_error` (§2.6).
- **With MORS Preset 0.1 revision 16** (2026-12-26), which adopts MORS State 0.1 (State §17.3). Every change is
  additive: a trace of revision 15, the examples among them, stays schema-valid and keeps its meaning.
  - A state is a `mors.state` head: `State` gains `namespaces` (the other owners' namespaces, by key) and `locked` (the
    locked variables), in every role; absent, they equal `{}` and `[]` (§3.6).
  - `Commit` gains the parts of State §7.1: `seeds`, `lore` (`{ref, ops}` items), `fallbacks` and `agents` (`{agent,
    phase?, ops}` items); capture records, stage capture records and capture errors gain `binding` for a lorebook's
    capture; an absent part equals an empty one, and a reply's commit still writes `template`, `picks` and `captures`
    (§2.6). A fold is a manual commit that may hold `picks`. `Op.op` gains `replace`, `upsert`, `delete`, `lock` and
    `unlock`, `Op` gains `with` (and `keys`, for redacted bracket segments, §3.7), and `var` may start with `state.`
    and hold bracket segments.
  - The commit stage lists every capture of every document in capture order, those of another source with
    `ran: false` (§2.6); writes and reads may name the `state` root (§2.5).
  - Events: `send` gains `captures` and `commit`; new `greeting`, `rebuild` and `import` events; `reprocess` applies to
    user messages and greeting swipes; `delete` gains `ids`, `folds`, `rolled_back`, `moved` and `diagnostics`; a
    `manual` event keys `before` and `after` by path, a key without a dot still naming a `chat` variable (§2.7).
  - `run.start_state` is MORS State §8.1 steps 1 and 2 (the initial values or an import's base, then the start seeds);
    start-state manual commits are `manual` events with `message_id: null`, replayed after the opening greetings'
    commits, and the S2 check follows State §8.1 and the "S2 within window N" level (§3.6).
  - `run.owners` lists the bound owners (§2.2); `producer.implements` gains `state` (§2.1); `run.settings` gains
    `state_window` and `agents_enabled` (§3.4); `run.inputs` gains the name `start`.
  - MORS State's diagnostics have their places (§2.8): the bind diagnostics in `run.diagnostics`, `state.migrate` like
    `state.replay`, `state.locked` where the skipped operation was made.
  - The new check `owners`; the checks `records`, `read_root`, `staged_mismatch`, `commit_mismatch`,
    `capture_mismatch`, `stripped_mismatch`, `state_drift` and `redaction` follow (§7).
  - State §17.3 item 6 (the lore part's `state_condition` reason and the reads of lore conditions) belongs with MORS
    Lore 0.2 and is not part of this change.
- **With MORS Preset 0.1 revision 17** (2026-12-26, round 6):
  - the eligibility reasons `max_activations` and `state_condition` of MORS Lore 0.2 (§1.2 table; schema `Decision`);
    the reads of lore conditions and the lore part of State §17.3 item 6, and the chat's lore inputs, still wait;
  - `display` is the text after the engine's sanitising (Preset §11.4), before the host renders it (§2.6);
  - `role` only on anchors whose placement chooses one (§2.4);
  - a lore budget's `limit` is always present (§2.4; schema too), and `run.settings.budget` is `{}` without a lore
    budget (§3.4);
  - a digest key MUST be at least 32 bytes (§3.7).
- **With MORS State's locks on key paths** (2026-12-26): a state's `locked` holds lock paths, key paths into maps
  included, redacted like operation paths (§3.7; schema too); `state.locked` may carry `data.lock`.
