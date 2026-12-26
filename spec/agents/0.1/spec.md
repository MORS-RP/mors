# MORS Agents 0.1 — draft

`format: "mors.agent"`, `version: "0.1"`. Status: **first draft for review**, 2026-12-26. Not for implementation
commitments yet. Written on 2026-12-23 from the editors' decisions of December 2026, before MORS State 0.1, MORS Chat
0.1 and the MORS Logic module existed; this second pass (the same day as its publication) makes it a host of MORS
State 0.1, as the editors decided on the questions AG-Q1 to AG-Q6: an agent declares State's members, reads and
writes through State's roots, keeps its operations in State's agent part (applied one by one) and the rest of what it
produces in an agent record (§8).
Companion documents: [MORS Logic 0.1](../../logic/0.1/spec.md) (the language of steps and templates),
[MORS State 0.1](../../state/0.1/spec.md) (agents' chat variables, agent parts and verdicts; its §15.3 describes this
host), [MORS Preset 0.1](../../preset/0.1/spec.md) (the channels a preset places, the security floor),
[MORS Lore 0.1](../../lore/0.1/spec.md) and [0.2](../../lore/0.2/spec.md) (the books an agent may read),
[MORS Chat 0.1](../../chat/0.1/spec.md) (where a chat keeps what agents did) and [MORS Trace 0.3](../../trace/0.3/spec.md)
(which reserves agent runs for this module: its §1.6 and §2.11).
Schema: [`schemas/agents/0.1/schema.json`](../../../schemas/agents/0.1/schema.json).
Examples: [`examples/agents/`](../../../examples/agents/) (seven synthetic agents set in Harbor Town).
Decision records: [0002](../../../decisions/0002-no-executable-code.md) (unchanged),
[0011](../../../decisions/0011-code-in-agents.md) (draft).

The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119. "Engine" means any program that runs MORS
agents (a frontend, a harness, a test runner). An **agent** is a MORS agent file. A **run** is one execution of an
agent for one message. "Preset §n" refers to MORS Preset 0.1 (its §7 points to MORS Logic and its §9 to MORS State,
with the same numbers); "Annex A" is this document's list of what it needs from other modules.

## 1. Goals and non-goals

Goals:

1. **One file, every engine.** An agent written once runs in any conforming engine with the same writes, the same
   prompt inserts and the same display data, given the same model answers (§3).
2. **Measurable.** Model answers are inputs. Everything an agent does around its model calls is defined, traced and
   testable without judging how good the model is.
3. **History-correct memory.** What an agent remembers follows swipes, regenerations, deletions and branches, by the
   same commit rule as preset state (Preset §9).
4. **Nothing hidden.** What an agent reads, writes, shows and costs is derived from the file. A file cannot claim less
   than it does.
5. **The user decides.** Agents run only when the user enabled them. Proposals wait for the user's yes. Hidden
   content can always be revealed by the user.
6. **Declarative first.** Trackers, readers, memory writers, routers, proposers and revisers need no code. Code is
   an optional profile (§12) for game rules that are awkward to state otherwise.

Non-goals for 0.1:

- Tool or function calling by agents, and web access. An agent asks a model for text and reads the answer.
- Cross-chat scope: story-wide memory across chats, shared vaults, live links between chats.
- Bundles that ship a preset, agents and lore as one file.
- Rendering. Panels are data; how they look is left to a future Display module.
- Connection settings: endpoints, keys, model identifiers. Forbidden (§13).
- Any guarantee about the security of an engine's sandbox (§12.5).

## 2. The model in one paragraph

An agent is a separate file that the user installs and enables. It declares a **trigger** (before the reply, after
the reply, or by hand), **inputs** (the last reply, history, card, lore…), an ordered list of **steps** with named
results, its own **state** (MORS State variables), and **outputs** (prompt channels, panels, notes, choices, proposals, a revision).
For one message, the engine reads the inputs, runs the steps in order (each step may read only the results of
earlier steps, so the steps form a graph without cycles), asks a model where a step says `ask`, and collects the
writes. The writes form the **agent part** of that message's commit, and the rest of what the run produced its
**agent record**, so both follow the message's swipe like captured state. Outputs reach the prompt through channels that the preset places, the screen through display data,
and the character card through overlays the user accepts.

```
trigger (phase, every N, keywords, generation type)
   │
   ▼
inputs ──► step ──► step ──► ask ──► step ──► writes ──► agent part of the commit(message, swipe)   (§8)
 (§6)       (§7: template, normalize, read,      │                      │
            compute, roll, pick, script)          model answer          outputs ──► channels → prompt  (§9)
                                                  (an input, §3)                      panels, notes, choices → screen
                                                                                      proposals → user's yes
                                                                                      revision → message text
```

## 3. Measurability: model answers are inputs

This section is the centre of the module. Everything else is written so that it holds.

### 3.1 The replay rule

A run is a function of:

- the agent file;
- its inputs (§6): the messages, card, persona, lore catalog, channel texts and chat variables it declared;
- the state snapshot it starts from (§8): its own variables and those of the namespaces its `uses` lists;
- the run's seed (§7.8) and trigger context (phase, generation type, reply number, first run);
- the **model answers**: one text per `ask` step that ran;
- under the Scripted profile, nothing else: scripts have no clock, no I/O and a seeded random source (§12).

**Given the same agent file, the same inputs and the same recorded answers, two conforming engines MUST produce the
same results:** the same model requests, the same step results, the same writes (resolved operations, in order),
the same refusals and adjustments, the same outputs (channel texts, delivered and cut items, notes, choices, panel
data, proposals) and the same revision. Under the Scripted profile, within the limits of §12.4, they MUST also
produce the same script results.

Model answers are therefore inputs, exactly like the user's message. The model is an oracle outside the agent; the
agent is the program around it.

### 3.2 What is compared

A conformance comparison (§17) of two runs compares, in this order:

1. `result` of the run and, for a skipped run, its skip reason;
2. for every step in document order: `status`, `reason`, and for an `ask` step the request (system and prompt
   texts) and the answer used;
3. the resolved writes, in order, with their adjustments (`clamped`, `stepped`, `truncated`, `evicted`, `shaped`);
4. the refused writes and their reasons;
5. for every output: whether it produced a value, the value (text, items delivered and cut, choices, proposal
   records, revision text), and for channels with a fixed token counter, the units;
6. script results, step by step.

### 3.3 What is not compared

Timings (`waited_ms`, `duration_ms`), token counts of model calls, the model that answered, fuel counts (§12.4),
transport retries and batching. These describe the run; they do not decide it.

### 3.4 Why this makes agents measurable

- **Two questions, two owners.** "Did the agent do what its file says?" is a conformance question with one correct
  answer. "Did the model answer well?" is a model-quality question, measured elsewhere (a benchmark) or not at all.
  The replay rule keeps them apart, so a disagreement between two engines is a bug with a clear owner.
- **Authors can test agents without a model.** A test case fixes the answers. It checks the prompt the agent builds,
  how it reads the answer, what it writes and what reaches the prompt. The same case runs in every engine.
- **Users keep their agents when they switch engines.** A chat's agent parts and traces mean the same thing
  everywhere, and a recorded run can be replayed in another engine without calling a model.
- **Replays are cheap and safe.** Rebuilding state after a swipe never calls a model or runs a script again (§8.4):
  the agent part stores resolved operations, as captures do (Preset §9.5).
- **Converters can prove equivalence.** A converter from another app's agent format can replay recorded runs and
  show that the converted file produces the same writes.

### 3.5 Modes

An engine runs an agent in one of three modes. All three obey §3.1.

- **Live:** the normal run. `ask` steps call a model; the answers are recorded in the trace (§16).
- **Replayed:** the answers come from a trace or a test case. No model is called. Nothing is committed unless the
  user asks to keep the result.
- **Dry:** a run on a real chat that commits nothing and changes no message. Engines SHOULD offer a dry run so that
  authors can see the requests, writes and outputs before enabling an agent.

Replaying a commit to rebuild state (§8.4) is not a run: it reads stored operations and runs no step.

## 4. File shape

Types are written in TypeScript notation. The JSON Schema is normative for shape; this text is normative for
meaning. `Id`, `Expr` and `Template` are those of Preset §3.

```ts
type Id = string;            // ^[a-z][a-z0-9_]{0,63}$
type Expr = string;          // MORS Logic expression (Preset §7), with the roots of §7.2
type Template = string;      // MORS Logic template (Preset §7)
type GenerationType = "normal" | "continue" | "regenerate" | "swipe" | "impersonate";   // never "quiet"

type Agent = {
  $schema?: string;              // the URL of this schema, for editors; engines ignore it
  format: "mors.agent";
  version: "0.1";
  id: string;                    // stable identifier chosen by the author (URL or reverse-DNS recommended)
  key: Id;                       // the agent's State namespace (state.<key>.*) and channel prefix (agent.<key>.*)
  name: string;
  description: string;           // what the user reads when enabling the agent: one or two plain sentences
  details?: string;              // Markdown, for people
  authors?: string[];
  license?: string;              // SPDX identifier or URL
  homepage?: string;
  agent_version?: string;        // the author's own version string
  requires?: { profiles?: Array<"core" | "proposals" | "revisions" | "scripted">;
              state?: "S0" | "S1" | "S2" | { level: "S2"; window: number } };   // State §8.2
  trigger: Trigger;              // §5
  models?: { [role: Id]: { hint: string } };    // §10: roles, never connection data
  depends?: Dependency[];        // §5.3, §8.2: other agents this agent runs after
  aliases?: { [table: Id]: AliasTable };        // §7.5: text → key tables, shared by read steps
  state?: AgentState;            // §8.1: MORS State declarations; the namespace is `key`
  covers?: Id[];                 // §8.1: list variables whose items record the messages they cover
  inputs?: Input[];              // §6
  steps: Step[];                 // §7: ordered; a step reads only results of earlier steps
  outputs?: Output[];            // §9
  derived?: Derived;             // §11.1: optional; if present it MUST match the file
  native?: { [engine: string]: unknown };     // "<engine>@<version>": round-trip data, informative
  extensions?: { [key: string]: unknown };    // "<vendor>.<name>": anything else, editor layout included
};

type AliasTable = { [key: string]: string[] };        // key → the texts that mean it
type Dependency = { agent: string; key: Id; optional?: boolean };
type Derived = { capabilities: string[]; max_calls: number; rounds: number; digest: string; code_digest?: string };
```

`Trigger` is defined in §5, `Input` in §6, `Step` in §7, `AgentState` in §8.1 and `Output` in §9. Members not defined in
this document are not allowed, except under `native` and `extensions`. Engines MUST preserve `native` and
`extensions` on re-export.

### 4.1 Identity and updates

`id` identifies the agent across versions: installing a file whose `id` matches an installed agent is an update.
`agent_version` is the author's label and has no other meaning. `key` names the agent's state and channels; it is
chosen by the author and SHOULD stay the same across versions, because a new key starts with empty state. Two
agents with the same `key` MUST NOT be enabled in one chat (`agent.key_conflict`).

### 4.2 One file, two views

The file is an ordered list of steps with named results. Every reference from a step to a result of an earlier step
(`step.<id>.<result>`, §7.2) is an edge of a graph; the list order is a topological order of that graph. Editors
MAY show and edit an agent as a list (a recipe read from top to bottom) or as a node graph (steps as nodes,
references as edges). Both views edit the same file. A graph editor keeps node positions and other layout under
`extensions` (for example `"<vendor>.layout"`); layout is not part of the digest (§11.1) and has no meaning for
runs. A graph editor that lets the user wire a node to a later node reorders the list; a wire that would create a
cycle is refused.

### 4.3 Presets and agents

Agents are separate files. A preset does not contain agents. A preset MAY name agents it works well with and MAY
declare which of its chat variables agents may write: MORS State 0.1 gives the second as `writers` (`agents`,
`agent:<key>`, State §4.3), and Annex A.10 lists the rest. A
recommendation grants nothing: the user still enables each agent (§11.2). A preset places agent channels with its
existing `channel` source (Preset §6.3).

### 4.4 Static checks

These rules are checked when an agent is loaded. A violation makes the file **invalid** (`agent.invalid`, with
`data.check` naming the rule). An engine MUST NOT run an invalid agent.

| Check | Rule |
|---|---|
| `schema` | the file is JSON and matches the schema |
| `duplicate_id` | step ids are unique; input ids are unique; output ids are unique |
| `step_order` | every `step.<id>` and `ran('<id>')` in a step names an earlier step |
| `unknown_result` | every `step.<id>.<result>` names a result the step has (§7) |
| `unknown_input` | every `input.<id>` names a declared input |
| `state` | State's static checks on `state` (State §3.5); every `chat.<name>` and `state.<key>.<name>` an expression reads names a variable of the agent's own namespace or of a namespace its `uses` lists (State §4.2) |
| `root` | an expression reads only the roots allowed where it stands (§7.2) |
| `write_target` | a write step targets a declared variable of the agent's own namespace, or a variable of a namespace its `uses` lists (whether `writers` allow it is decided at bind, State §4.3) |
| `write_op` | the operation fits the variable's declared type as State §5.2 says (`key` only on maps; `upsert` only on lists with a `key`; `add` on numbers and ordered enums), where the type is known |
| `covers` | `covers` names list variables of the agent's own namespace |
| `role` | every `ask` step names a role declared in `models` |
| `alias_table` | a named alias table exists; every pattern of a `read` step with `key` contains the named group `(?<group>…)` |
| `regex_pattern`, `pattern_not_portable` | every `read` pattern compiles and is portable (Preset §10.4) |
| `dependency` | `depends` does not name the agent's own key; keys are unique |
| `channel_name` | a channel output is not `growth` and not another agent's `agent.<key>.…` name (§9.1) |
| `revision` | at most one revision output, and only with phase `after` |
| `limits` | at most 16 `ask` steps, at most 8 rounds (§10.2), at most 16 `script` steps of at most 16,000 code units each (§12.4) |
| `derived_mismatch` | a `derived` block, if present, equals the derived manifest (§11.1) |
| `reserved_name` | no member named as Preset §12 forbids, at any depth (§13) |
| `logic` | every expression and template parses (Preset §7.8; also reported as `logic.parse`) |

Validators SHOULD report every violation they find. Unused model roles, unused inputs, and trigger members that have
no effect (`on`, `every` or `keywords` with phase `manual`) are warnings (`agent.unused`), not errors.

## 5. Triggers and timing

```ts
type Trigger = {
  phase: "before" | "after" | "manual";
  on?: GenerationType[];       // default ["normal", "regenerate", "swipe", "continue"]
  every?: number;              // 1–1000: only on replies whose number is a multiple of `every`
  keywords?: { any: string[]; scan?: number; case_sensitive?: boolean; whole_words?: boolean };
  when?: Expr;                 // reads agent, run, gen, history, char, user (§7.2)
  wait_ms?: number;            // phase "before" only: how long the generation waits, default 10000, max 60000
};
```

### 5.1 Phases

- **`before`**: the run starts when a generation of a listed type is requested, before the prompt is assembled.
  The generation waits for it (5.5). Its outputs serve that generation; its writes are staged with it and commit
  with the reply, or are discarded if the generation fails, is stopped without a kept reply, or is an impersonation
  (Preset §9.3).
- **`after`**: the run starts when an assistant reply of a listed type is accepted and its commit is made (Preset
  §9.5), and after the reply's `before` runs are recorded. It belongs to that reply.
- **`manual`**: the run starts only when the user asks for it on a message. It belongs to that message, whatever its
  role. `on`, `every` and `keywords` do not apply; validators warn when they are present.

A run **belongs to** one message and, for messages with swipes, one swipe: the reply a `before` run was made for,
the reply an `after` run followed, or the message a `manual` run was started on. Its results are attached there
(§8.3).

Quiet generations (Preset §8.2) never trigger agents, and an agent's own model calls are not generations: they run
no preset, no lore, no captures, no transforms and no agents (§10.1). Agents cannot trigger each other.

### 5.2 Conditions

A run happens only when all listed conditions hold. They are checked in this order, and the first that fails is the
skip reason (§16):

1. the agent is enabled for the chat and needs no new consent (§11.2) — `not_enabled`, `needs_consent`;
2. the engine supports everything the agent requires (§14) — `unsupported`;
3. the generation type is listed in `on` — `generation_type`;
4. **every N.** The **reply number** of a reply is the number of assistant messages on its path up to and including
   it, not counting greetings (assistant messages before the first user message). With `every: N`, the agent runs
   only on replies whose number is a multiple of N. A `before` run uses the number the reply will have; a `continue`
   uses its target's number — `every`;
5. **keywords.** At least one keyword occurs in the last `scan` messages (default 2) of the run's history (§6.1),
   matched as MORS Lore §6.1 matches a keyword key with the given `case_sensitive` (default false) and `whole_words`
   (default true) — `keywords`;
6. `when` is truthy — `when_false`.

The reply number and keyword tests depend only on the history, so they give the same answer after a swipe or a
reload. An engine MAY let the user change `every` and `keywords` for a chat; the user's setting wins, and the trace
records the effective trigger.

### 5.3 Order of runs

Runs of one phase for one message are ordered by the chat's **binding order** (the order in which the user lists
the chat's enabled agents), changed only so that every agent comes after the agents it depends on (a stable
topological sort). Agents in a dependency cycle do not run (`dependency_cycle`). An engine MAY run independent
agents at the same time, but their results are recorded and applied in this order. A failed or skipped dependency
does not stop its dependents; they read the dependency's variables as they stand.

### 5.4 Agents and the rest of a turn

For one turn the order is:

1. the user sends (or asks for a regeneration, swipe or continue);
2. `before` runs (5.3 order), the generation waiting as in 5.5;
3. prompt assembly (Preset §8) with the channels of 2 and of earlier messages, and the state snapshot;
4. the model replies; captures, the commit and stored transforms run (Preset §9.4–9.5);
5. the `before` runs' agent parts and records are attached to the reply;
6. `after` runs (5.3 order), each seeing the state left by the ones before it;
7. revisions apply to the reply's text (§9.5).

### 5.5 Waiting

**Before a reply.** The generation waits for each `before` run for at most its `wait_ms` (default 10,000 ms). An
engine MAY wait less, and SHOULD let the user shorten the wait. A run that does not finish in time is abandoned:
result `timeout`, its outputs do not reach this generation and its writes are discarded. The reply goes ahead
without it.

**Ordering rule.** An assembly MUST NOT start while an `after` run of a message on its history is still pending,
except after an engine timeout. The engine chooses the timeout (30 seconds is a sensible default) and SHOULD let the
user skip waiting. A run that ends after the assembly stopped waiting still attaches its results to its message, so
later generations see them. The generation that did not wait is traced with `agent.wait_timeout`, naming the run.

An agent never blocks the reply because it failed (5.7).

### 5.6 Swipes, regenerations, continues, deletions and forks

- A regeneration or a new swipe is a new reply: its runs happen again and attach to it. The other swipes keep their
  own results.
- Revisiting an existing swipe never runs an agent again: its results are stored with it (§8.3).
- **Continue.** A `continue` extends its target. An agent that runs for the continue replaces its own part of the
  same phase on the target. The run starts from the state of the target's baseline plus every part of the target's
  commit that comes before the part it replaces (§8.4). An agent that does not run keeps its part.
- Deleting a message deletes its results. Forks carry the results of the messages they copy.
- A message the host hides from the prompt keeps its results (as Preset §9.6).

### 5.7 Failures

A run whose step fails (§7.1), whose model call fails, or which exceeds a limit ends with result `failed` or
`timeout`. **A failed run applies nothing:** no writes, no outputs, no revision. Its trace says which step failed
and why. A failure never blocks a reply, another agent's run, or the user's actions.

## 6. Inputs

```ts
type Input = { id: Id; optional?: boolean; first_run_only?: boolean; description?: string } & (
  | { from: "last_reply"; revised?: boolean }
  | { from: "last_user" }
  | { from: "history"; last?: number; tokens?: number; roles?: Array<"user" | "assistant" | "system">;
      revised?: boolean }
  | { from: "card"; fields?: Array<"name" | "description" | "personality" | "scenario"> }
  | { from: "persona" }
  | { from: "lore"; max_entries?: number; tokens?: number }
  | { from: "overlays"; states?: Array<"proposed" | "accepted" | "declined"> }
  | { from: "channel"; name: string }
  | { from: `native:${string}`; name: string; params?: object }
);
```

Each input is read once, when the run starts, and is available to every step as `input.<id>`. Declaring an input
is what gives the agent the right to read it (§11.1): an agent sees nothing it did not declare.

### 6.1 Standard sources

The **run's history** is the path of messages the run sees: for a `before` run, the history of the generation it
serves (Preset §8.2: a regeneration or swipe leaves out its target); for an `after` run, the path up to and
including its reply; for a `manual` run, the path up to and including its message. Messages the host hides from the
prompt are not part of it.

| Source | Value |
|---|---|
| `last_reply` | text of the last assistant message in the run's history (for an `after` run, its reply): the **original** text, the model's stored text before any revision (§9.5); with `revised: true`, the current text, revisions included |
| `last_user` | text of the last user message in the run's history |
| `history` | list of `{role, name, text}`, oldest first: the last `last` messages (default 20, at most 200) of the run's history whose role is in `roles` (default all); `text` is the original text, or the current text with `revised: true`; with `tokens`, messages are taken newest first while their texts together fit (host's counter, Preset §8.3), so the oldest are dropped first |
| `card` | map of the active character's `name`, `description`, `personality`, `scenario` (only the listed `fields`, default all), after name substitution (Preset §6.4); in a group, the character the run's message belongs to, else the next speaker |
| `persona` | map of `name`, `description` |
| `lore` | the **lore catalog**: list of `{ref, book, id, title, keys, content}` for the enabled entries with non-empty content of the books bound to the chat, in binding order then book order; `ref` is `<book position>/<entry id>` (position from 0), `keys` are the texts of the entry's keyword triggers in order, `content` is name-substituted; at most `max_entries` entries (default 200, at most 1000) and, with `tokens`, entries taken in order while their contents together fit |
| `overlays` | list of the card overlays (§9.4) of the active character on the run's path, in path order, with the listed `states` (default all) |
| `channel` | the text the channel `name` would deliver to the next assembly on the run's history, before this run |
| `native:<engine>` | defined by that engine (6.3) |

**Stored or raw text.** By default `last_reply` and `history` give the stored text: what the reader sees, after the
active preset's captures removed their tags (Preset §9.4). So a tag the preset already reads is never read twice.
With `raw: true`, they give the text as the model returned it (Preset §9.4 `R`, before captures and stored
transforms), for an agent that takes a tracker over from a preset. An engine keeps that text for every swipe while
an enabled agent declares a `raw` input. `raw` and `revised` exclude each other (`agent.invalid`, check `input`).

Message texts are data (§13). Roles are `user`, `assistant` and `system` (system and narrator messages are
`system`); `name` is the speaker's name as Preset §6.2 defines it.

### 6.2 Missing inputs

An input is **missing** when its source has nothing: no message of that kind, an empty history after filtering, no
active character or persona, no lore entries, no overlays, an empty text, a chat variable the active preset does not
declare, an unknown channel, or a `first_run_only` input on a run that is not a first run (§8.5). A step that reads
a missing input does not run (§7.1). With `optional: true`, a missing input is not missing: its value is `null`
(or an empty list for `history`, `lore` and `overlays`), and steps read it normally.

`first_run_only` inputs are read only on the agent's first run on the path. They let a tracker seed its values from
older messages once, without paying for a long history on every run.

### 6.3 Native inputs

A host-specific source is named `native:<engine>` (optionally `native:<engine>@<version>`) with a `name` and
optional `params`. Its value and meaning are the engine's. An agent with a native input is not portable: an engine
that does not know the source reports the agent `unsupported` (§14), unless the input is `optional`, in which case
it is missing and its value `null`. Validators report native inputs as information (`agent.native`).

## 7. Steps

```ts
type Step = { id: Id; title?: string; description?: string; when?: Expr; needs?: "all" | "any" } & (
  | { do: "template"; text: Template }
  | { do: "compute"; value: Expr }
  | { do: "normalize"; in: Expr; strip_markup?: boolean; decode_entities?: boolean;
      replace?: Array<[string, string]>; collapse_spaces?: boolean }
  | { do: "read"; in: Expr; patterns: string[]; flags?: string;
      key?: { group: Id; aliases: Id | AliasTable }; max_matches?: number }
  | { do: "ask"; role: Id; system?: Template; prompt: Template; answer: Answer; max_tokens?: number }
  | { do: OpName; target: string; key?: Expr; value?: Expr; with?: Expr; each?: Expr }   // OpName: State §5.2 (7.7)
  | { do: "roll"; dice: Expr }
  | { do: "pick"; items: Expr; weights?: Expr }
  | { do: "script"; code: string; inputs?: { [name: Id]: { from: Expr; type: ScriptType } };
      outputs: { [name: Id]: ScriptType } }    // Scripted profile only (§12)
);

type Answer = "text" | "yesno" | { choice: string[] | Expr } | { json: Shape };   // Expr: a list computed per run
type Shape = { [field: Id]: ShapeType };
type ShapeType = "text" | "number" | "integer" | "bool"
               | "text?" | "number?" | "integer?" | "bool?"      // "?": the member may be absent or null
               | [ShapeType]                                     // a list of that type
               | Shape                                           // a nested object
               | Field;                                          // the long form, with limits (7.6)
type Field =                                                     // "$type" cannot be a member name, so no clash
  | { $type: "text"; optional?: boolean; max_length?: number; one_of?: Expr }
  | { $type: "number" | "integer" | "bool"; optional?: boolean }
  | { $type: "list"; items: ShapeType; max_items?: number; optional?: boolean };
type ScriptType = "text" | "number" | "bool" | "list" | "map" | "any";
```

| Step | Results (`step.<id>.<result>`) |
|---|---|
| `template` | `text` |
| `compute` | `value` |
| `normalize` | `text` |
| `read` | `matches` (list of maps), `first`, `last` (a map or `null`), `count` |
| `ask` | `answer` (the answer text as received) and one of `text` (answer `text`), `yes` (`yesno`), `choice`, `value` (`json`) |
| `set`, `add`, `push`, `upsert`, `remove` | `applied`, `refused` (counts) |
| `roll` | `total`, `dice` (list of the dice values) |
| `pick` | `value`, `index` |
| `script` | the declared `outputs` |

### 7.1 Evaluation and the three-valued rule

Steps run once each, in document order. Each step ends with a **status**:

- `ran`: the step produced its results;
- `skipped`: the step did not run, because its `when` was false or because a value it reads is not available;
- `missing`: the step ran but found nothing to produce (a `read` without a match, an `ask` whose answer is empty or
  cannot be read);
- `failed`: the step could not run correctly (a model call that failed, a script error, a limit). A failed step
  fails the whole run (5.7); no later step runs.

The **references** of a step are the inputs and earlier steps its expressions and templates read (`input.<id>`,
`step.<id>.…`), `when` included. A reference is available when the input is not missing (6.2), or when the step it
names has status `ran`. Before a step runs:

1. If `needs` is `all` (the default) and a reference is not available, the step is `skipped`, with reason
   `upstream_missing` (an input or step is missing) or `upstream_skipped`.
2. If `needs` is `any`, the step is skipped only when none of its references is available; references that are not
   available read as `null`. This is how two branches merge.
3. If `when` is present and falsy, the step is `skipped` with reason `when_false`.
4. Otherwise the step runs.

`ran('<id>')` (7.2) tests whether an earlier step ran. It is not a reference: it reads a status, not a value, so a
step can act on whether another step ran without being skipped with it.

The rule has three values on purpose. A value that is not there is never read as "no" or as zero: a missing answer
leaves the state alone instead of writing a default. A `yesno` answer that cannot be read is `missing`, never `no`.

Outputs (§9) follow the same rule: an output whose references are not available, or whose `when` is false,
produces nothing.

### 7.2 Expressions and templates in agents

Agent expressions and templates are MORS Logic (Preset §7) with these roots instead of the preset's:

| Root | Contents |
|---|---|
| `input` | declared inputs (§6), by id |
| `step` | results of earlier steps: `step.<id>.<result>` |
| `chat`, `state` | MORS State's roots (State §4.2): `chat.<name>` for the preset's variables, `state.<key>.<name>` for any other namespace; only the agent's own namespace and those its `uses` lists (§8.2); in steps and run-time outputs the run's working copy (§8.3), elsewhere the snapshot |
| `item`, `index` | the current element and its 0-based position, inside `each` (write steps, proposals, channel items) |
| `run` | `phase`, `generation` (GenerationType), `reply` (the reply number, 5.2), `first` (true on the first run on the path, §8.5) |
| `char`, `user` | character and persona names |
| `gen`, `history` | as Preset §7.3 |
| `source` | in a channel's `wrap` only: the text it wraps (§9.1) |

Which roots each place may read:

| Expression | May read |
|---|---|
| step members, run-time outputs (notes, choices, proposals, revision, channels with lifetime `this_reply` or `until_replaced`) | every root above except `source` (`source` in `wrap` only) |
| `trigger.when` | `chat`, `state`, `run`, `gen`, `history`, `char`, `user` |
| live outputs (panels, channels with lifetime `live`) | `chat`, `state`, `item`, `index`, `gen`, `history`, `char`, `user`, `source` in `wrap` |

Agents have no `opt`, `turn`, `global`, `time`, `card` or `persona` roots: the card and the persona an agent reads
are declared inputs, the state it reads is declared in `uses`, and there is no clock. Templates in agents MUST NOT contain `#set`; state
changes only through write steps. Random functions (`random`, `weighted`, `randint`, `roll`, `pick`) are not
available in agent expressions; randomness comes from `roll` and `pick` steps (7.8).

Agents use the functions of Preset §7.5 and of Annex A.9 (`index`, `map`), plus one function of their own:
`ran(id)`, where `id` is a string literal naming an earlier step, true when that step's status is `ran`. Limits are
those of Preset §7.8, counted per run (7.10).

### 7.3 `template` and `compute`

`template` evaluates `text` and gives it as `text`, trimmed (Preset §5.2 whitespace). `compute` evaluates `value`
and gives it as `value`. Neither is ever `missing`.

### 7.4 `normalize`

`normalize` prepares text for reading. It evaluates `in` (a non-string value is converted to its output text,
Preset §7.6) and applies, in this order:

1. `strip_markup`: removes HTML comments (`<!--` to the next `-->`) and every tag, meaning `<` followed by an ASCII
   letter, `/` or `!`, up to the next `>`;
2. `decode_entities`: replaces `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`, `&nbsp;` (with U+00A0) and numeric
   references `&#NNN;` and `&#xHH;` that name a Unicode scalar value; other `&…;` text stays;
3. `replace`: each pair `[from, to]` in order replaces every literal occurrence of `from` (non-empty) by `to`, left
   to right, each pair on the result of the previous one;
4. `collapse_spaces`: replaces each run of spaces and tabs by one space and trims each line.

The result is `text`. A typical table maps look-alike letters, dashes and arrows (`->`, `⟶`, `=>` to `→`) before a
`read`.

### 7.5 `read`

`read` finds structured text, with the same matching rules as preset captures (Preset §9.4 step 1).

- `in` is evaluated to a string. An empty string makes the step `missing` (reason `empty_input`).
- Every pattern is an ECMAScript regex source, portable (Preset §10.4), with the step's `flags` (a subset of `imsu`;
  matching is always global). Patterns are matched against the same text, each finding all its non-overlapping
  matches.
- **Several patterns.** The matches of all patterns are merged: sorted by start position, then by pattern order. A
  match that overlaps a match accepted before it is dropped. So one line written in two shapes counts once.
- Each match becomes a map of its named groups (a group that did not take part gives `""`), plus `match` (the whole
  match) and, with `key`, `key`.
- **Keys and aliases.** With `key: {group, aliases}`, the text of that group is resolved through the alias table
  (named in `aliases` or given inline): it matches an alias when both, trimmed and with runs of whitespace reduced
  to one space, are equal under the case-insensitive comparison of MORS Lore §6.1. The match's `key` is the table
  key of the first alias that matches, in table order. A match whose group text matches no alias is dropped and
  counted in the trace (`unknown_key`). Aliases make "the ferrywoman", "Maren" and "Fährfrau" one key.
- At most `max_matches` matches are kept (default 100, at most 1000), in text order.
- Results: `matches` (the list), `first`, `last`, `count`. With no match, the step is `missing` (reason
  `no_match`), so the steps that read it are skipped.

Each pattern's matching runs under the time budget of Preset §10.4. A pattern that exceeds it fails the step
(`regex_timeout`) and therefore the run; conformance tests never rely on a timeout.

### 7.6 `ask`

`ask` is one model call. The request has two messages: an optional system message, the evaluated `system`, and a
user message, the evaluated `prompt`. Nothing else is added to the content: no preset, no lore, no history, no other
instruction (§10.1). `max_tokens` (default: the engine's) limits the answer. The model is the one the user assigned
to `role` (§10).

The **answer** is the text the model returned. It is read as follows; in every case, an answer that cannot be read
makes the step `missing` with reason `answer_unreadable` (`empty_answer` when it is empty after trimming), never
`failed`. A transport error or a refused request makes the step `failed` (`transport`).

- **`text`**: `text` is the answer trimmed.
- **`yesno`**: take the answer, trim it, and remove leading characters that are not letters (quotes, asterisks,
  brackets). If what remains starts with `yes` or `no`, ASCII case-insensitive, followed by the end or a character
  that is not a letter, `yes` is `true` or `false`. Anything else is unreadable.
- **`choice`**: the choices are the list in the file, or, when `choice` is an expression, the list it gives when the
  step runs (2 to 50 strings; anything else makes the step `missing` with `logic.type`). Take the first non-empty
  line, trim it, remove surrounding `*`, `_`, `` ` ``, `"`, `'` and a final
  `.`; if it equals one of the choices under the case-insensitive comparison of MORS Lore §6.1, `choice` is that
  choice as written in the file. Anything else is unreadable.
- **`json`**: if the answer contains a fenced code block (a line starting with three backticks), take the content of
  the first one; otherwise take the text from the first `{` to the last `}`. Parse it as JSON (RFC 8259). It must be
  an object that fits the shape, read member by member:
  - `text`: a string; `number`: a number or a numeric string (Preset §7.4), converted; `integer`: as `number`, and
    an integer; `bool`: `true`, `false`, or a string `as: "bool"` accepts (Preset §9.4); a `?` type also accepts an
    absent member or `null`, which reads as `null`;
  - a list type: a list whose elements all fit, or an absent member or `null`, which reads as `[]`;
  - a nested shape: an object read by the same rules;
  - a long-form field reads as its `$type`, `optional` as a `?` type, and then: a string longer than `max_length` is
    cut to that many code points; a list longer than `max_items` keeps its first `max_items` elements; a value of a
    field with `one_of` must equal one of the strings that expression gives when the step runs, or the answer is
    unreadable (a wrong id is worse than none);
  - members the shape does not name are dropped.
  `value` is the object read this way.

**Constrained decoding.** An engine SHOULD constrain the model's output to the answer's form when the model or its
provider can: a grammar or a JSON Schema built for this run from `yesno`, the choices, or the shape with its
evaluated `one_of` lists and its limits. With a small model this is what keeps an answer in shape, so that a list of
ids can only hold ids that exist. The reading rules above still apply to what comes back. An engine that cannot
constrain the output MAY ask once more when an answer is unreadable; the trace records both requests and both
answers, and a replay uses them in order (§3.1). `one_of` and `choice` expressions read the roots a step reads (7.2)
and are evaluated before the request is sent. A tracker that may retire notebook entries offers only the ones the
user hasn't pinned: `"one_of": "state_unlocked_keys('state.tracker.notes')"` (MORS State §3.7, §10.4).

The trace records the request and the answer (§16). In replayed mode the answer comes from the record (§3.5).

### 7.7 Writes

```ts
{ do: OpName; target: string; key?: Expr; value?: Expr; with?: Expr; each?: Expr }
```

`do` is an operation of MORS State §5.2 (`set`, `unset`, `add`, `append`, `push`, `remove`, `pop`, `shift`,
`replace`, `upsert`, `delete`, `merge`, `patch`), and `value` (and `with`, for `replace`) are expressions that give its
members. `target` is a plain path (State §5.1), never computed: a variable of the agent's own namespace,
`state.<key>.<name>`, or a variable of a namespace its `uses` lists (`chat.<name>` for the preset's, `state.<k>.<name>`
for another owner's). So the variables an agent writes are known from the file (§11.1). `key` adds one key segment,
evaluated when the write is made, for an entry of a map: the resolved operation carries it as a bracket segment
(State §6.2: `state.harbor.bonds["Maren"]`). With `each`, the write happens once per element of the evaluated list,
in order, with `item` and `index` bound; a value that is not a list gives no writes and `logic.type`. Without `each`,
the write happens once.

Each write is applied at once to the run's working copy (§8.3), so later steps and run-time outputs see it. It is
applied as State §5.2 applies an operation: the variable's new value is conformed to its declaration (State §3.4),
so it is clamped to its bounds and to `max_step`, cut to `max_length`, and a list keeps its last `max` items. A write
that fails there (with State's reason, such as `not_in_enum`, `not_numeric`, `not_keyed`, `unknown_key` or
`denied`), or that a lock skips (State §5.2), is **refused**: it changes nothing, is not recorded in the agent part,
and the run's trace lists it with its reason (`agent.write_refused`, §16). The agent's other writes still apply, as
template writes do (State §5.3). A refusal is not a failure: the run still ends with result `ran`.

A write to a variable of another owner is allowed only when that variable's `writers` name `agents` or
`agent:<key>` (State §4.3); otherwise it fails with `denied`. The resolved operation (State §5.1) records the value
before conforming; constraints apply again whenever it replays, against the state it replays on, so a manual
correction to an earlier value carries forward.

### 7.8 Seeds, `roll` and `pick`

Every run has a 64-bit **run seed**, recorded in the trace and carried as a decimal string (Preset §7.7). Engines
SHOULD derive it from the run's identity, so that a run repeated for the same message and swipe draws the same
values and a new swipe draws new ones: the first 8 bytes (big-endian) of SHA-256 over the UTF-8 of the RFC 8785
form of `[chat id, message id, swipe index, agent id, phase]`. Conformance cases supply the seed.

Each step that draws has its own **step seed**: the first 8 bytes (big-endian) of SHA-256 over the UTF-8 of
`"<run seed>:<step id>"`, the run seed written in decimal. Draws are numbered from 0 within the step and computed as
Preset §7.7 computes them, from the step seed. Randomness is thus addressed by step, not sequenced by order: adding
a step does not change another step's draws.

- `roll` evaluates `dice` to dice notation (Preset §7.7) and rolls it: `total` and `dice`. Bad notation fails the
  step (`dice`).
- `pick` evaluates `items` to a non-empty list and, without `weights`, picks one uniformly (Preset `random(list)`),
  with `weights`, as Preset `weighted(list, weights)` does: `value` and `index`. An empty list or bad weights make
  the step `missing` (`empty_input`).

### 7.9 `script`

A `script` step runs a pure function under the Scripted profile. Its contract is §12. An engine without that
profile does not run the agent at all (§12.6).

### 7.10 Limits

Per run: the MORS Logic limits of Preset §7.8 (loop iterations, nesting, output and work), counted over the whole
run; at most 10,000 writes; at most 100,000 elements over all `each` lists. Exceeding a limit fails the run
(`limit`, with `data.limit` as in Preset §14).

## 8. State, agent parts and agent records

An agent's state is MORS State 0.1's, with this module as its host (State §15.3). This section says what the host
adds.

### 8.1 Declarations

```ts
type AgentState = {               // State's members (State §15.3)
  state_version?: string;          // State §3.8
  variables?: Variable[];          // State §3.1: the agent's own chat variables
  uses?: Dependency[];             // State §4.2: the other namespaces it reads or writes
  migrations?: Migration[];        // State §11.1
};
```

An agent that declares variables owns the namespace named by its `key` (State §4.1): its variables are
`state.<key>.<name>`. Their types, constraints, labels and defaults are State's (State §3.2–§3.4): a scale is a
`text` with `enum` and `ordered: true` (moved with `add`, compared with `state_rank`), a bounded number has `min`,
`max`, `integer` and `max_step`, "four bonds, 0–100 each" is a `map` with `fields`, and a keyed log is a `list` with
`item`, `key` and `max`. State's static checks and lints apply to them and are reported as State reports them (State
§3.5). An agent that declares no variables has no namespace; it may still write the variables of other owners that
its `uses` lists and whose `writers` allow it (State §4.3). A variable that an agent may write and that has a
`fallback` is a verdict (State §3.6). A variable whose display hints say `hidden` (State §13) is narrator content
(9.6).

**Range records.** `covers` names list variables of the agent's own namespace. For every item a run pushes or upserts
to one of them, the engine keeps in the run's agent record (8.3) the ids of the first and the last message of the
run's `history` input (§6.1), with the item's key (or its position, for a list without `key`). When a covered message
is later edited or deleted, the engine marks the item **stale**: it shows the mark wherever it shows the item
(panels, state viewers, the trace) and offers to run the agent again for the message that made it. An engine MUST
NOT rewrite or drop a stale item on its own; a stale item keeps being delivered until the user acts. Swipes and
branches need no mark: they already select other agent parts and records (8.3).

### 8.2 Reading

Agent expressions read state through State's roots (State §4.2): `chat.<name>` for the preset's variables and
`state.<key>.<name>` for any other namespace, the agent's own included. An agent reads its own namespace and the
namespaces its `uses` lists. In steps and run-time outputs it reads the run's working copy (8.3), its own writes
included; elsewhere (`trigger.when`, live outputs) it reads the snapshot. A dependency that no bound owner holds reads
`null`, and one that is not `optional` is `state.missing_dependency` at bind (State §4.2, §4.5).

`depends` orders runs (5.3): an agent names there the agents it runs after. It reads their variables through `uses`,
like any other namespace.

### 8.3 The agent part and the agent record

A run that ends with result `ran` leaves two things on the message (and swipe) it belongs to:

- its **agent part**, in the message's commit (State §7.1): `{agent, phase, seed?, ops}`, where `agent` is the agent's
  `key` and `ops` are the resolved operations of the writes that applied, in the order they were made; `seed` marks a
  first run that sets values from the earlier history (8.5);
- its **agent record**: everything else the run produced.

```ts
type AgentRecord = {
  agent: Id;                     // the agent's key, as in its agent part
  id: string;                    // the agent's id
  digest: string;                // §11.1, of the file that ran
  phase: "before" | "after" | "manual";
  channels?: { [name: string]: { text: string | null } };   // values of this_reply / until_replaced outputs
  notes?: Array<{ output: Id; text: string; visibility: "player" | "narrator" }>;
  choices?: Array<{ output: Id; label?: string; items: string[]; visibility: "player" | "narrator" }>;
  proposals?: Proposal[];        // §9.4
  revision?: { text: string };   // §9.5
  covers?: Array<{ var: Id; item: string | number; first: string; last: string }>;   // 8.1
};
```

A chat file keeps the records on the alternative they belong to, in its `agents` member (MORS Chat 0.1 §6.2), and a
trace keeps them with the run (§16). State never reads a record, so an engine with State but without Agents still
derives a chat's state from the agent parts alone, and an engine without State still shows the records.

Operations are stored **resolved** (State §5.1). Replaying an agent part never runs a step, never calls a model and
never runs a script. The **working copy** of a run is the snapshot it starts from (8.4), with each write applied as it
is made. Run-time outputs are evaluated after the last step, against the working copy.

A run with result `failed`, `timeout` or `skipped` leaves neither. A run that wrote nothing and produced no output
still leaves an (empty) agent part and record: they mark that the agent ran on that message (8.5).

There is at most one agent part and one agent record per agent and phase on a message and swipe. A new run of the
same agent and phase on the same message (a `manual` run repeated, a `continue`, an explicit re-run) replaces both;
the part keeps its position in the commit's `agents` (State §7.3).

### 8.4 Replay and levels

The state for a history is State's (State §8.1). A message's agent parts replay after its capture part and recorded
fallbacks and before its manual commits, operation by operation: an operation that no longer applies (the agent's
declarations changed in an update, an earlier value changed) is skipped and reported as `state.replay`, and
constraints conform again as each operation replays (State §3.4, §5.4). Among one message's agent parts, `before`
parts come first, then `after` parts in the order they were recorded (5.3), then `manual` parts in the order they
were made. Manual changes keep the last word on their message, also over a `manual` run made after them.

**Levels** (State §8.2). At **S2** (history-correct state), an agent's memory follows every history the user can
reach. At **S1**, agent writes persist but may survive discarded replies; engines at S1 MUST say so. At **S0**, an
agent still runs and its channels, notes and other outputs are delivered and recorded, but its writes are ignored with
`state.unsupported`, once per agent part. An agent declares the level it needs in `requires.state`, in State's form
(a level, or `{"level": "S2", "window": N}`); an engine below it still runs the agent and reports `state.level`.

### 8.5 First runs, seeding, re-runs and manual changes

- The **first run** of an agent on a path is a run on a message such that no earlier message on the path carries an
  agent part of that agent. `run.first` is true, and `first_run_only` inputs are read (6.2).
- **Seeding.** The agent part of a first run that reads a `first_run_only` input is marked `seed`: its operations
  conform with no base, so `max_step` does not hold back the values it sets from a long history (State §5.4). Later
  runs are limited by `max_step` as usual.
- **Re-running** an agent on a message is an explicit user action. It runs the agent again as a new live run and
  replaces its part and record (8.3). It is the agents' equivalent of reprocess (State §10.1), and the only way besides
  a new reply that a model or a script runs again.
- Editing a message's text does not change its agent parts or records, as edits do not change commits (State
  §10.1).
- The user MAY change an agent's variables directly. Such a change is a manual commit (State §10.2) on
  `state.<key>.*`, attached to the last message; constraints apply, `max_step` does not (State §5.4).

## 9. Outputs

```ts
type Output = { id: Id; title?: string; when?: Expr; visibility?: "player" | "narrator" } & (
  | { kind: "channel"; name: string; lifetime: "this_reply" | "until_replaced" | "live";
      text?: Template; items?: { each: Expr; text: Template; rank?: Expr; pinned?: Expr };
      joiner?: string; wrap?: Template; default_place?: Place; budget?: number }
  | { kind: "panel"; place?: "top" | "side" | "float" | "message"; widgets: Widget[] }   // title required
  | { kind: "note"; text: Template }
  | { kind: "choices"; label?: string; items: Expr }
  | { kind: "propose"; target: "card.overlay" | "lore.entry"; value: Expr; each?: Expr }
  | { kind: "revision"; text: Expr }
);
type Place = { anchor: "before_character" | "after_character" | "before_chat" }
           | { depth: number; role?: "system" | "user" | "assistant" };
type Widget = { type: "meter" | "number" | "text" | "badge" | "list" | "table"; label?: string; value: Expr;
                min?: number; max?: number; columns?: Array<{ key: string; label: string }>;
                visibility?: "player" | "narrator" };
```

**Run-time outputs** (notes, choices, proposals, revisions, and channels with lifetime `this_reply` or
`until_replaced`) are evaluated once, at the end of a run, and stored in the agent record (8.3). **Live outputs** (panels,
and channels with lifetime `live`) are evaluated from state whenever they are needed: at each assembly, or each time
the screen shows state. Live outputs cost nothing and need no run; they read only state (7.2).

### 9.1 Channels

A channel is a named text for the prompt. Presets place channels with their `channel` source (Preset §6.3); this
section says how agents produce them.

**Names.** A channel has one of three kinds of name:

- **Private**, `agent.<own key>.<name>`: only this agent produces it.
- **Registry** names, below: well-known meanings that presets and agents from different authors can rely on.
- **Custom** names: any other name of the form `^[a-z][a-z0-9_]{0,63}$` that the user or an author picks, such as
  `quest_log` or `rumours`. Like a registry name, a custom name is shared: every agent that produces it and every
  preset block that places it mean the same channel. So data flows can be split as finely as a setup needs; most
  setups need only the registry names.

Registry names:

| Name | Meaning |
|---|---|
| `summary` | the story so far, in prose |
| `chronicle` | long-term records: events, facts, who knows what |
| `memory` | specific memories recalled for the current scene |
| `world_state` | time, place, weather, scene facts |
| `lore_routed` | lore entries chosen for this reply by a router |
| `guidance` | advice or direction for the next reply |
| `growth` | accepted card overlays (9.4); produced by the engine, never by an agent |

New registry names come through the MORS repository; a custom name earns a place there when two producers and a
preset share it. The name `growth` and names starting with `agent.` other than the agent's own are reserved
(`agent.invalid`, check `channel_name`).

**Typos.** A custom name is a promise that something else uses the same name, so a typo breaks a flow silently.
Validators therefore warn (`agent.channel_name`, warning) when a custom name is close to a registry name (an edit
distance of at most 2 after lower-casing, such as `sumary`), with the registry name in `data.suggest`. Engines and
tools that see a whole setup (a preset and the enabled agents of a chat) SHOULD also report a channel that an agent
produces but nothing places and that has no `default_place` (`agent.channel_unplaced`, warning), and a channel that
the preset places but no enabled agent or host feature produces (Preset `source.unknown_channel`, info), each with
the closest name of the other side in `data.suggest`.

**Text.** A channel output has either `text` or `items`.

- With `text`, the template is evaluated and trimmed. An empty result is no value.
- With `items`, `each` is evaluated to a list; for each element (`item`, `index`), `text` is evaluated and trimmed
  (an empty item is dropped and not counted), `rank` is evaluated to a number (default 0; a value that is not
  numeric counts as 0) and `pinned` to a truthiness (default false). Items are **admitted** in this order: pinned
  first, then higher rank first, then list order. Each is admitted if the whole text, with it, fits the budget;
  an item that does not fit is cut and the next one is tried. The text is the admitted items in **list order**,
  joined by `joiner` (default `"\n"`). No admitted item is no value. So the lowest-ranked items are the ones cut.
- With `wrap`, the result is the wrap template evaluated with `source` bound to the text (as a Preset §6.1 wrapper);
  the wrapper counts toward the budget. A wrap is not evaluated when there is no value.
- `budget` is in tokens, counted with the host's counter (Preset §8.3; conformance cases fix one). A `text` channel
  whose whole text exceeds the budget is not delivered (`budget_cut`): text is never truncated, because a cut
  sentence can change meaning.

Channel text is **data**: it is never parsed as MORS Logic, by the agent or by the preset that places it (§13).

**Lifetime.**

- `this_reply`: the value reaches one generation only. For a `before` run, the generation it ran for. For an `after`
  or `manual` run, the generation that directly follows its message (and that generation's regenerations and
  swipes, which follow the same message).
- `until_replaced`: the value reaches every later generation on the path, until a later agent record of the same agent
  on the path sets the same channel. A run whose output produced no value (its `when` was false, or a reference was
  not available) does not replace the previous value; an output that evaluated to empty text replaces it with no
  value.
- `live`: the value is evaluated at each assembly, from the assembly's state snapshot. It needs no run, follows the
  history by construction, and reflects manual changes at once.

**Shared names.** When several enabled agents produce the same registry or custom channel for one assembly, their texts are
joined with `"\n\n"` in binding order, each under its own budget.

**Placement.** If the active preset places the channel (a valid block names it as a `channel` source, whether or
not that block runs, as Preset §6.3 counts placed anchors), the preset decides where it goes. Otherwise the engine
uses the output's `default_place`:

- `{anchor}`: the text is added to that lore anchor as if it were one more lore entry, after the anchor's own
  entries, and falls back as Preset §6.3 says when the preset does not place the anchor;
- `{depth, role}`: the text is inserted at that depth like a lore entry with `at_depth` placement, role `system` by
  default, order 100, after lore entries of the same order (Preset §5.4).

Without a `default_place`, an unplaced channel is not delivered (`unplaced`). An engine without a MORS preset places
channels at their default places by its own means.

### 9.2 Panels

A panel is display data bound to state. Its widgets name what to show; the future Display module says how. A panel
is live: its widgets are evaluated against the state of the history the user is looking at.

| Widget | `value` |
|---|---|
| `meter` | a number, shown between `min` and `max` (default 0 and 100) |
| `number` | a number |
| `text`, `badge` | a value shown as its output text (Preset §7.6) |
| `list` | a list, each element as its output text |
| `table` | a list of maps, one row each; `columns` name the keys and their labels |

`place` is a hint: `top`, `side`, `float`, or `message` (with the last message). Panel values are plain text, never
markup. An engine without a panel renderer SHOULD show each panel as a titled list of labels and values. An engine
MUST NOT load remote resources for a panel (§13).

### 9.3 Notes and choices

A **note** is a short text shown with the message the run belongs to (under a reply, in a log). A **choices** output
evaluates `items` to a list of strings (other values as their output text; empty strings dropped; at most 8, the
rest dropped with `agent.output_dropped`). Choosing one **fills the user's message box**; it never sends a message
and never starts a generation. Notes and choices are stored in the agent record and follow the message's swipe.

### 9.4 Proposals: card overlays and lore entries

A **proposal** suggests a change that only the user can accept. A `propose` output evaluates `value` (once, or once
per element with `each`) to a map:

| Target | Members the agent gives |
|---|---|
| `card.overlay` | `section`: `description`, `personality`, `scenario` or `other`; `kind`: `changed` or `added`; `text` (1–2,000 code points); optional `title` (≤ 120), `replaces` (the card's own sentence this one replaces), `basis` (≤ 1,000: what in the story shows it) |
| `lore.entry` | `title` (≤ 120); `content` (1–4,000 code points); `keys`: 1–20 non-empty strings of at most 100 code points |

```ts
type Proposal = {
  id: string;                     // first 16 hex digits of SHA-256 over the RFC 8785 form of [agent key, target, value]
  target: "card.overlay" | "lore.entry";
  value: object;                  // the members of the table above
  card?: string;                  // overlays: the active character, as the host identifies it
  decision?: { state: "accepted" | "declined"; on: string; text?: string };   // the user's, below
};
```

The engine keeps each proposal in the run's agent record (`proposals`, 8.3), so it follows the message's swipe. The
same proposal always has the same `id`. A value that does not fit the table is refused (`proposal_shape`); a proposal
whose `id` is already in an agent record on the path, decided or not, is refused (`duplicate_proposal`), so a
declined idea is not offered again. Proposals are not chat variables: State never reads them.

**Accepting.** The user accepts, declines or edits a proposal with a host action that records its `decision` on the
agent record that holds it: `state`, `on` (the id of the message that is last when they decide) and, when they edited
it, `text`, which replaces the proposal's text. A decision counts on a path only while its `on` message is on it:
swiping that message away, or deleting it, undoes the decision with it. An accepted proposal changes the card or the
book only as described below, through the host, never through state.

**Card growth.** The card file is never edited. Accepted overlays of the active character reach the prompt on the
`growth` channel, which the engine produces: their texts in path order, with name substitution as card text (Preset
§6.4), joined by `"\n"`, under a budget the user sets (newest admitted first, as ranked items with rank = position).
Its default place is the `after_character` anchor. An engine MAY also remove the `replaces` sentence from the card
text it sends when that sentence occurs there verbatim; it traces each removal. Carrying overlays into other chats,
or into a new version of the card, is an engine action (an export), outside this format.

**Lore entries.** Accepted lore proposals form a chat-scoped book (MORS Lore `scope: "chat"`) whose entries activate
by their `keys` with the book defaults and the `after_character` slot. An engine MAY offer to move them into another
book; that is an export too.

### 9.5 Revisions

A `revision` output rewrites the reply its run belongs to. Only `after` runs may have one (4.4). The evaluated `text`
(a string; anything else, or an empty string, is no revision) becomes the reply's **current text**:

- **The original stays.** The message keeps the model's text (its stored text, Preset §9.4 step 5) beside the
  revision. The engine MUST let the user see the original and restore it in one action; restoring is a manual
  action recorded in the trace.
- **State never reads a revision.** Captures, the commit and reprocessing (Preset §9.4, §9.7) use the original text.
  Agents read the original through `last_reply` and `history` unless they ask for `revised: true`. A user's edit of
  a revised message is stored as a new revision written by the user; reprocessing still reads the original (as the
  user edited it, if they edited the original).
- **The next prompt uses the revision.** History (Preset §6.2) lays out the current text, prompt transforms
  included. That is what a reviser is for.
- **Several revisers** run in the 5.3 order; each with `revised: true` reads the previous one's text. The last one
  is the current text.
- **The trace keeps both texts** (§16).
- **Impersonation.** A reviser whose `on` lists `impersonate` runs after an impersonation completes and revises
  only the text in the user's message box. There is no message, so the run's writes and its other outputs are
  dropped (`agent.output_dropped`).

A revision is stored in the agent record, so it follows the swipe it was made for.

### 9.6 Visibility

Outputs and widgets have a visibility: `player` (default) or `narrator`; a variable is narrator content when its
display hints say `hidden` (State §13).

- `narrator` content serves the model (a secret, the truth behind a mystery) and is **not shown to the player by
  default**: not in notes, panels, state viewers or the prompt inspector.
- The user can **always reveal** it by an explicit action ("show spoilers"). Engines MUST offer that action. A file
  can therefore never hide behaviour from the person running it; it can only keep spoilers out of sight.
- The trace keeps narrator content and marks it (§16). A tool that shows traces hides marked content until the user
  reveals it.
- Narrator visibility is a capability (`hidden`, §11.1) the user sees before enabling the agent.

## 10. Models and limits

### 10.1 Roles and calls

`models` names **roles**, each with a human `hint` ("a small, cheap model that answers in JSON"). The user, or the
engine's defaults, assigns a model to each role; how, and the fallbacks, are the engine's business. A file never
names a connection, endpoint, key or account; the names Preset §12 forbids are forbidden here too, at any depth
(§13). A hint is prose for people; engines MUST NOT read connection settings from it.

An agent's model call is **not a generation**. Its request contains exactly the system and prompt texts of the `ask`
step (7.6). It runs no preset, lore, capture, transform or agent, and its answer becomes no message. The engine
chooses sampling settings; a low temperature is a sensible default for reading tasks.

### 10.2 Static cost

- `max_calls` is the number of `ask` steps. Each step runs at most once per run, and `ask` takes no `each`, so the
  number of calls per run is known from the file. At most 16.
- `rounds` is the longest chain of `ask` steps in which each reads, directly or through other steps, a result of the
  one before. It bounds how long a run waits on models in sequence. At most 8.
- Engines MUST NOT make more answered calls in a run than `max_calls`. A request that fails before an answer MAY be
  retried under the engine's policy; one answer per step is recorded.
- Engines MAY batch the `ask` steps of several agents into one request. A batched run is marked in the trace; the
  answers it records per step are what §3.1 compares.

Engines SHOULD show the cost before the user enables an agent: calls per run, how often the trigger fires (`every`),
and the roles. Engines MAY let the user cap calls per run or per chat; a run over the cap is skipped (`over_cap`).

## 11. Capabilities and consent

### 11.1 The derived manifest

What an agent may do is **derived from the file** by a fixed procedure, so a file cannot claim less than it does. A
validator or engine computes:

**Capabilities**, a sorted (by UTF-16 code units) list of unique tokens:

| Token | Comes from |
|---|---|
| `read:last_reply`, `read:last_user`, `read:history`, `read:card`, `read:persona`, `read:lore`, `read:overlays` | an input of that source |
| `read:channel.<name>` | a `channel` input |
| `read:native:<engine>.<name>` | a native input (`from` as written, then `.` and `name`) |
| `read:state.<key>.<name>` (`read:chat.<name>` for the preset's), or `read:state.<key>` | an entry of `uses` with `variables`, one token per variable; or without them, one for the namespace |
| `write:state.<key>.<name>` (`write:chat.<name>` for the preset's) | a write step's target, the agent's own variables included |
| `prompt:<channel name>` | a channel output |
| `show:panel`, `show:note`, `show:choices` | an output of that kind |
| `propose:card.overlay`, `propose:lore.entry` | a propose output |
| `revise:reply` | a revision output |
| `llm:<role>` | an `ask` step with that role |
| `script` | a `script` step |
| `hidden` | an output or widget with visibility `narrator`, or a variable whose display hints say `hidden` |

**Cost:** `max_calls` and `rounds` (10.2).

**Digest:** `"sha256:"` and the lowercase hex SHA-256 of the UTF-8 bytes of the RFC 8785 canonical form of the
file without its `derived`, `native` and `extensions` members. Layout and vendor data therefore do not change the
digest; every change that matters to a run does.

**Code digest** (only with `script` steps): the same over the RFC 8785 form of the list `[[step id, code], …]` of
the script steps in document order.

A file MAY carry these values in `derived`. If it does, they MUST equal the computed values; a file whose `derived`
disagrees is invalid (`derived_mismatch`). Engines MUST compute the manifest themselves and never rely on a stored
one. The stored block exists so that people and hubs can read an agent's manifest without a validator.

### 11.2 What engines MUST do

These rules are the whole of the consent contract. They stand with Preset §11 as the security floor.

1. **Importing, installing or updating an agent never runs it.**
2. **An agent runs only after the user enabled it**, for every chat or for the chat at hand.
3. **Growth asks again.** When an update's derived capabilities include a token the user has not enabled for that
   agent, its `max_calls` is higher, or its code digest changed, the engine does not run it until the user enables
   it again.
4. **No hidden runs.** An engine never runs an agent that the user cannot see listed as enabled for that chat.
5. **Derive, don't trust.** Capabilities come from the file (11.1), recomputed by the engine.

A preset's recommendation (4.3) and a chat's binding imported with the chat grant nothing: rule 2 still applies.

### 11.3 What is left to engines

How the list of agents looks, the wording of the consent screen, where grants are stored, per-chat and global
switches, call caps, cost estimates, notifications, and how roles map to models. None of it is format.

## 12. Scripted profile

Some game rules are awkward in declarative steps: a combat round with exploding dice, a tide table, a search over
time. The **Scripted** profile adds one step, `script`, that runs a small pure function. It is optional: an engine
may support agents fully without it. Presets, lorebooks, cards and traces stay code-free ([decision
0002](../../../decisions/0002-no-executable-code.md)); [decision 0011](../../../decisions/0011-code-in-agents.md)
records why agents differ.

### 12.1 The contract

```ts
{ do: "script"; code: string;
  inputs?: { [name: Id]: { from: Expr; type: ScriptType } };
  outputs: { [name: Id]: ScriptType } }
type ScriptType = "text" | "number" | "bool" | "list" | "map" | "any";
```

- `code` is the **body of a function** `function (input, seed) { "use strict"; … }`. It returns a plain object.
- `input` is a plain object with one member per declared input. Each `from` is evaluated like any step expression
  (7.2) and converted to its type: `text` takes strings (numbers and booleans as their output text); `number` takes
  finite numbers and numeric strings; `bool` takes booleans and the strings `as: "bool"` accepts; `list` and `map`
  take lists and maps; `any` takes any value; `null` passes for every type. A value that does not convert fails the
  step (`script_input`).
- `seed` is the step seed (7.8) as a decimal string.
- The **result** must be a plain object (its prototype `Object.prototype` or `null`) whose values are JSON values:
  `null`, booleans, finite numbers, strings, arrays and plain objects, without cycles, at most 32 levels deep. `-0`
  reads as `0`. Each declared output is read from the member of that name: absent or `undefined` reads as `null`;
  any other value must fit the declared type (`number`: a finite number; `text`: a string; `bool`; `list`: an
  array; `map`: a plain object; `any`), or the step fails (`script_output`). Undeclared members are ignored.
- A thrown exception fails the step (`script_error`; the message goes to the trace).
- **No capabilities of its own.** A script reads only its declared inputs and writes only its declared outputs.
  Everything it can touch is wired in the file, so the capability manifest (§11.1) stays derivable: `script` is one
  token, and every read and write around it is visible.
- Every call starts in a **fresh realm**: nothing survives from one call to the next. A script that needs memory
  reads and writes state through its inputs and write steps.

### 12.2 Language

ECMAScript 2023 in strict mode, as a function body. Not available:

- modules, `import`, `import()`, `import.meta`, `require`;
- `eval`, the `Function` constructor (also when reached through a function's `constructor`), `AsyncFunction`,
  async functions, `await`, `Promise`;
- `Date`, `Intl`, timers (`setTimeout`, `setInterval`, `queueMicrotask`), `performance`;
- `Proxy`, `WeakRef`, `FinalizationRegistry`, `SharedArrayBuffer`, `Atomics`;
- any I/O, host object or global of the embedding runtime (`fetch`, `process`, `window`, file or network access);
- `String.prototype.localeCompare`, every `toLocale…` method, and every other locale-dependent function;
- the Math functions ECMA-262 allows to be **approximated**, which engines may compute differently:
  `acos`, `acosh`, `asin`, `asinh`, `atan`, `atanh`, `atan2`, `cbrt`, `cos`, `cosh`, `exp`, `expm1`, `hypot`,
  `log`, `log1p`, `log2`, `log10`, `pow`, `sin`, `sinh`, `tan`, `tanh`. (`Math.sqrt` stays: ECMA-262 defines it as the
correctly rounded square root, not an approximation.)

Using what is not available throws (a `ReferenceError` or `TypeError`), so a script behaves the same everywhere. The
exponent operator `**` is syntax and cannot be removed; its result is exact only for small integer results, so
portable scripts use it only for those, and conformance tests use nothing else.

`console.log` exists in every engine and has no effect a script can observe; an engine MAY copy its arguments into
the trace for authors.

Known corners where engines may still differ, which conformance tests avoid: a sort comparator that is not
consistent; `Number.prototype.toString` with a radix other than 10 on non-integers; results that depend on the
Unicode version (case mapping, `normalize`, property escapes) for characters assigned after Unicode 15.1.

### 12.3 Determinism

`Math.random()` is seeded: its k-th call (from 0) returns draw k of the step seed, as Preset §7.7 computes draws.
There is no clock and no other source of variation. Within the limits of 12.4, the same code, input and seed give
the same result in every conforming engine (§3.1).

### 12.4 Limits

Limits are counted, not timed. A limit read off the clock makes the same script pass on a desktop and fail on a
phone. **Fuel** counts operations instead.

Two limits are part of the file and are checked when it loads: a script step's `code` is at most 16,000 UTF-16 code
units, and an agent has at most 16 script steps (`agent.invalid`, check `limits`). The others are run-time limits:

| Limit | Engines MUST allow at least | Over the limit |
|---|---|---|
| input size | 256 KiB (UTF-8 of the RFC 8785 form of `input`) | step fails (`size`) |
| output size | 64 KiB (UTF-8 of the RFC 8785 form of the result) | step fails (`size`) |
| output depth | 32 levels | step fails (`script_output`) |
| memory | 32 MiB of heap per call | step fails (`memory`) |
| fuel | 5,000,000 operations per call (below) | step fails (`fuel`) |
| call depth | 200 nested calls | step fails (`script_error`, a stack overflow) |

**Fuel.** An engine counts at least one unit for each statement executed, each function call and each loop
iteration, and MAY count more (for example one per bytecode instruction). Work inside built-ins (regular
expressions, sorting, `repeat`, `join`) MUST be bounded too, by fuel or by memory. Engines MUST NOT stop a script
that stays below the minimums of the table, counted this way. Engines MAY allow more; a script that needs more than
the minimums is not portable. Results near a limit may differ between engines; conformance tests stay far below
them, and test only that limits trigger (an endless loop fails with `fuel`, a growing string with `memory` or
`size`).

**Safety stop.** An engine MAY also stop a script after a wall-clock time of its choice, as a last resort against a
stuck runtime. It SHOULD be generous (at least 5 seconds), so that a script within the fuel minimum never meets it on
an ordinary device. A script stopped this way fails with `timeout`, and the trace says so; conformance tests never
rely on it.

### 12.5 Sandboxes: what MORS provides and what it does not

MORS is not a security gatekeeper for engines. This section defines the **script contract**: what a script sees,
what it returns, its limits, and its determinism. Each engine chooses how to enforce it and is responsible for its
own sandbox.

MORS offers two tools that an engine MAY use:

- a **reference sandbox**, QuickJS compiled to WebAssembly, published with the MORS tools (`@mors-rp/tools`);
  running the interpreter inside WebAssembly isolates a script twice, by the interpreter and by the WebAssembly
  boundary;
- an open set of **hostile-script tests** (escapes, endless loops, memory bombs, huge results, prototype pollution,
  clock and global leaks) that an engine MAY run against its own sandbox.

MORS certifies nothing and guarantees nothing about the security of any sandbox, the reference one included.
Passing the hostile tests is evidence an engine can show, not a MORS claim. The Scripted conformance tests (§17)
check only the functional contract: the same results, no clock, seeded randomness, limits that trigger.

Engines SHOULD NOT run scripts with the host's own JavaScript engine (`new Function`, `vm` contexts): those share
the host's realm and are a known way out.

### 12.6 Engines without the profile

An engine without the Scripted profile reports an agent with a `script` step as unsupported (`agent.unsupported`,
`data.profile: "scripted"`) and does not run it. It never runs such an agent partly and never skips the script step.
It MAY still list the agent, show its manifest and code, and keep its stored agent parts, which replay without
running anything (§8.4).

## 13. Safety

These rules extend Preset §11 to agents.

1. **Data is inert.** Messages, card and persona text, lore content, state, model answers, channel text, proposal
   text and script results are data. They are never parsed as MORS Logic and never evaluated; template output is
   never parsed again (Preset §7.6). Model answers are read only by the rules of 7.6. `<% … %>` and other foreign
   template syntax in an agent file is literal text; validators report `foreign_template` as Preset §11 says.
2. **No code outside `script` steps.** The only executable text in an agent is the `code` of a `script` step, run
   only under §12. Nothing else in the file is ever executed.
3. **Connection data is forbidden.** The member names of Preset §12 are reserved at any depth of an agent file,
   `native` and `extensions` included (`agent.invalid`, check `reserved_name`). Importers converting agents from
   other formats MUST drop connection settings, model overrides and connection profiles, and report
   `import.connection_dropped`.
4. **Display output is untrusted.** Notes, choices, panel values, proposals and revisions can come from a model or a
   script. Engines show them as text, or, if they render markup, sanitise it as Preset §11.4 requires. Engines MUST
   NOT load remote resources (images, fonts, styles, frames, scripts) because of agent output.
5. **Prompt inserts are visible.** Every text an agent places in a prompt (channels, revisions laid out as history)
   MUST be viewable by the user on request, labelled with the agent that produced it; narrator text after the
   reveal of 9.6.
6. **Agents never act for the user.** No output sends a message, starts a generation, calls a tool or edits a file.
   Choices only fill the message box; proposals wait for the user's yes.
7. **State changes only through declared writes.** Text in a message changes an agent's state only through that
   agent's own declared `read` and write steps.
8. **No recursion.** Agent model calls are not generations and trigger nothing (§10.1).

## 14. Profiles and claims

| Profile | An engine must implement | Kinds (Annex C) |
|---|---|---|
| **Core** | the file and its static checks; the consent rules of §11.2; triggers (all phases, `on`, `every`, `keywords`, `when`); every standard input; every step except `script`; state declarations, writes, agent parts and agent records at every level (S0 ignores the writes, 8.4); channels (all lifetimes, budgets, items, default places); panels (at least as lists), notes and choices; visibility and reveal; the trace record of §16 | K1–K5, K7 |
| **Proposals** | Core + `propose` outputs, proposals and the user's decisions in agent records (9.4), the `growth` channel and the chat lore book of 9.4 | K6 |
| **Revisions** | Core + `revision` outputs as 9.5 defines them: original kept and restorable, state from the original, revised history in the prompt, impersonation | K8 |
| **Scripted** | Core + `script` steps under §12 | any |

Core is the floor every engine that runs MORS agents implements. Proposals and Revisions are **recommended**: they
need engine UI and message storage that Core does not (a place to accept or decline proposals; a message that keeps
both its original and its revision), so they are separate profiles, not lesser ones. Character growth is one example
of a proposer (K6); any agent that suggests a change and waits for the user's yes uses Proposals.

An engine states what it implements, for example "MORS Agents 0.1: Core (S2), Proposals, Revisions, Scripted", or
"Core (S2, library only)" for a library not yet wired into a product's chats (as Preset §9.6). An agent's
`requires.profiles` lists what it uses; validators derive it if absent: Core always, Proposals with a `propose`
output, Revisions with a `revision` output, Scripted with a `script` step. A declared list that leaves out a used
profile is a warning (`agent.profiles`).

An engine that lacks a profile an agent uses, or a native input it declares (not `optional`), reports the agent
`unsupported` and does not run it. It never runs an agent partly.

## 15. Diagnostics

| Code | Level | When |
|---|---|---|
| `agent.invalid` | error | schema violation or a static check of 4.4 (`data.check`); the agent never runs |
| `logic.parse` | error | an expression or template does not parse (Preset §7.8); the agent is invalid |
| `logic.type` | warning | a run-time type problem (Preset §7.4) |
| `logic.limit` | error | a limit of 7.10 or Preset §7.8; the run fails |
| `agent.unused` | warning | a declared model role or input that nothing reads; a trigger member with no effect (4.4) |
| `agent.native` | info | the agent uses a native input (6.3) |
| `agent.profiles` | warning | `requires.profiles` leaves out a profile the agent uses (§14) |
| `agent.unsupported` | error | the engine lacks a required profile, state level or native input (`data.profile`, `data.input`) |
| `agent.key_conflict` | error | two agents with the same `key` enabled in one chat (4.1); neither runs |
| `agent.consent` | info | a run skipped because the agent is not enabled or needs enabling again (`data.reason`: `not_enabled`, `capabilities`, `calls`, `code`) |
| `agent.dependency` | warning | a dependency is not enabled, or agents depend on each other in a cycle (5.3) |
| `agent.wait_timeout` | warning | a generation stopped waiting for a run (5.5; `data.phase`) |
| `agent.run_failed` | warning | a run failed (`data.reason`: `transport`, `regex_timeout`, `dice`, `script_input`, `script_output`, `script_error`, `fuel`, `memory`, `size`, `timeout`, `limit`) |
| `agent.write_refused` | warning | a write was refused, the run's other writes applied (7.7; `data.reason`: a failure reason of State §3.4 or §5.2, `locked`, or for a proposal `proposal_shape`, `duplicate_proposal`) |
| `agent.answer_unreadable` | info | an answer that could not be read (7.6) |
| `agent.channel_cut` | info | a channel or some of its items did not fit the budget (9.1) |
| `agent.channel_name` | warning | a custom channel name close to a registry name (9.1; `data.suggest`) |
| `agent.channel_unplaced` | warning | in a whole setup: a produced channel that nothing places and that has no default place (9.1; `data.suggest`) |
| `agent.output_dropped` | info | output the engine dropped: choices over 8, outputs of an impersonation run |
| `foreign_template` | warning | as Preset §11 |
| `import.connection_dropped` | info | as Preset §12 |
| `state.replay`, `state.level`, `state.unsupported`, `state.missing_dependency` | warning | as MORS State says (§8.1, §8.2, §4.5), for agent parts and the agent's dependencies |

Diagnostics carry the agent's `id` and, where it applies, the step or output id and a `path` to the member that
holds the mistake, with positions as Preset §14 defines them. The normative `data` members are those named in the
table; conformance compares only them.

## 16. Trace (reserved for MORS Trace 0.3)

Every run, skipped runs included, leaves one `AgentRun` record. MORS Trace 0.3 reserves agent runs for this module
(its §1.6: the `agent_run` event and a turn's `agents`, §2.11); the shapes below are this draft's proposal for them, and
the two modules are published together.

```ts
type AgentRun = {
  agent: { id: string; key: Id; version?: string; digest: string; code_digest?: string };
  phase: "before" | "after" | "manual";
  mode: "live" | "replayed" | "dry";                                    // §3.5
  turn: { message_id: string; swipe?: number; generation: GenerationType; reply?: number };
  result: "ran" | "skipped" | "failed" | "timeout";
  skip_reason?: "not_enabled" | "needs_consent" | "unsupported" | "invalid" | "key_conflict"
              | "dependency_cycle" | "generation_type" | "every" | "keywords" | "when_false" | "over_cap";
  failure?: { step?: Id; reason: string; message?: string };
  trigger?: { every?: number; keywords?: string[]; user_override?: boolean };   // the effective trigger (5.2)
  first_run?: boolean;
  seed?: string;                                                        // run seed, u64 decimal (7.8)
  inputs?: Array<{ id: Id; status: "present" | "missing"; units?: number; text?: unknown }>;
  steps?: StepRecord[];
  writes?: Array<{ step: Id; item?: number; op: Op; adjustments?: Adjustment[] }>;
  refused?: Array<{ step: Id; item?: number; op: Op; reason: string }>;
  outputs?: OutputRecord[];
  revision?: { original?: string; text?: string };                      // texts only with includes_text
  waited_ms?: number;                                                   // how long a generation waited for it
  duration_ms?: number;
  calls?: number;
  fuel?: number;                                                        // total over script steps; informative
  batched?: boolean;
};

type StepRecord = {
  id: Id; do: string;
  status: "ran" | "skipped" | "missing" | "failed";
  reason?: "when_false" | "upstream_missing" | "upstream_skipped" | "empty_input" | "no_match"
         | "empty_answer" | "answer_unreadable" | string;              // failures: the reasons of §15
  matches?: number; unknown_keys?: number;                              // read
  role?: Id; model?: string;                                            // ask; model is informative
  request?: { system?: string; prompt: string };                        // ask
  answer?: string;                                                      // ask: kept for replay (below)
  truncated?: boolean;                                                  // ask: the answer hit max_tokens
  tokens?: { in?: number; out?: number };
  draws?: number[];                                                     // roll, pick, script: the u values
  fuel?: number; console?: string[];                                    // script; informative
  visibility?: "narrator";                                              // the step feeds narrator output only
};

type Adjustment = { kind: "clamped" | "stepped" | "truncated" | "evicted" | "shaped"; from?: unknown; to?: unknown };

type OutputRecord = {
  id: Id; kind: string; visibility: "player" | "narrator";
  produced: boolean;
  reason?: "when_false" | "upstream_missing" | "upstream_skipped" | "empty" | "budget_cut" | "unplaced"
         | "dropped";
  channel?: string; lifetime?: string; place?: "preset" | "default";
  units?: number; budget?: number;
  items?: Array<{ index: number; rank: number; pinned: boolean; delivered: boolean }>;
  text?: string;                                                        // only with includes_text
};
```

Rules:

- **Answers are kept.** A trace meant for replay MUST include every `answer` and every `request` of the runs it
  records, whatever `includes_text` says for other text: they are the inputs of §3.1. A trace without them is a log,
  not a replayable record.
- **Narrator content is marked.** Steps, outputs and revisions that carry narrator content are marked
  `visibility: "narrator"`; tools hide them until the user reveals them (9.6), as MORS Trace 0.3 hides text
  (§3.7).
- **Live outputs.** Channels with lifetime `live` are traced per assembly, not per run: the assembly's trace records
  each delivered channel with its producer, units, items delivered and cut, and its place, in the stage language of
  MORS Trace 0.3 (§1.2: `admission`, `placement`).
- **Waiting.** A generation's trace lists the runs it waited for, how long, and the ones it stopped waiting for
  (`agent.wait_timeout`).
- **Lore routed by an agent.** When an agent delivers lore entries itself (a router on `lore_routed`) and the engine
  takes those entries out of its own lore run, the lore trace reports them at eligibility with reason `routed`
  (MORS Trace 0.3 §1.2).
- Comparison follows §3.2. Records are canonicalised as MORS Trace 0.3 §4 says.

## 17. Conformance tests

Conformance cases are part of the standard, as for presets ([decision
0007](../../../decisions/0007-conformance-formats.md)). Their formats are still to be written; this section fixes
what they contain.

**`mors.agent.case` 0.1** (one run, planned). A case holds:

- the agent (a path or inline) and the engine claims it assumes (profiles, state level);
- the chat: messages with ids, roles, names, texts (original and revised), swipes, commits with their agent parts,
  agent records, manual commits; the state before the first message;
- the card, persona, lore catalog, chat variables and channel texts the inputs read;
- the run: phase, message, swipe, generation type, reply number, seed, whether it is a first run, the effective
  trigger, the enabled agents in binding order;
- the **recorded answers**, keyed by step id;
- the token counter for budgets (as Preset cases fix one);
- `expect`: run result and skip reason; step statuses and reasons; requests; writes with adjustments; refusals;
  outputs; proposals; revision; diagnostics (codes and normative `data`); the state after the run.

A runner gives the answers instead of calling a model and compares as §3.2 says.

**`mors.agent.script-cases` 0.1** (planned). A table of rows: code, input, seed, and the expected result or failure
reason (`fuel`, `memory`, `size`, `script_output`, `script_error`). It checks the functional contract of §12: the
same results, no clock, seeded `Math.random`, excluded built-ins absent, limits that trigger. It does not test
security.

**Hostile-script tests** (§12.5) are a separate, open set of tools. They are not conformance tests, and passing them
is not a MORS claim.

Cases use only portable patterns, characters whose properties are the same from Unicode 15.1 on, scripts far below
the limits of 12.4, and no timeouts.

## Open questions

Raised by MORS State 0.1, which was written after this draft and hosts agents' state (State §15.3). All six were
decided on 2026-12-26 and are applied in this text.

- ~~**AG-Q1. Declarations.**~~ **Decided: State's.** An agent declares a `state` member with State's declarations, as
  a MORS Lore 0.2 book does; a scale is a `text` with `enum` and `ordered`; `covers` stays an agent member (8.1).
- ~~**AG-Q2. Names and reads.**~~ **Decided: State's namespaces and roots.** An agent's variables are
  `state.<key>.<name>`; it reads `chat` and `state` for its own namespace and those its `uses` lists; `depends` only
  orders runs (7.2, 8.2).
- ~~**AG-Q3. What the agent part holds.**~~ **Decided: split.** State's agent part holds the operations; channels,
  notes, choices, proposals, the revision and range records go into the agent record, which a chat keeps on the
  alternative and a trace with the run (8.3).
- ~~**AG-Q4. A refused write.**~~ **Decided: each write on its own.** A refused write is skipped and traced, the
  agent's other writes apply, as template writes do; MORS State 0.1 §5.3 and §8.1 were changed to match (they had
  kept an all-or-nothing agent part from before captures became all or nothing one by one) (7.7, 8.4).
- ~~**AG-Q5. Operations, `ignore_max_step` and proposals.**~~ **Decided.** Writes use State's operations. A first run
  that reads `first_run_only` inputs marks its agent part `seed`, and State §5.4 conforms a seed part with no base,
  instead of `ignore_max_step` on single writes. Proposals and the user's decisions live in agent records, not in
  reserved state (8.5, 9.4).
- ~~**AG-Q6. Levels.**~~ **Decided: State's.** At S0 an agent runs and its outputs are delivered; its writes are
  ignored with `state.unsupported` (8.4).
- **Q1. Map literals in MORS Logic.** Agents build records with `map('k', v, …)` (Annex A.9). A literal syntax
  (`{k: v}`) would read better and would also serve presets. It changes the grammar of Preset §7.2.
- **Q2. Stored or raw reply.** *Settled:* stored text by default, `raw: true` for the model's own text (6.1).
- **Q3. Range records and staleness.** *Settled:* `covers` on list variables; edits and deletions mark items
  stale, nothing is rewritten automatically (8.1).
- **Q4. `Math.sqrt`.** *Settled:* allowed; ECMA-262 defines it exactly (12.2).
- **Q5. Fuel unit.** The minimum is stated in statements, calls and loop iterations. A precise, counted unit would
  let tests sit near the limit; it would also tie engines to one interpreter's cost model.
- **Q6. More registry channels.** *Settled:* custom channel names are allowed and shared (9.1), with typo lints; the
  registry stays small and grows when two producers and a preset share a custom name.
- **Q7. Choices from before-runs.** *Settled:* they attach to the reply the run served and follow its swipe (9.3).
- **Q8. Display module.** Panel widgets, places and the sealed rendering of model-made markup wait for it. Is the
  widget list of 9.2 the right floor?
- **Q9. Batching hints.** Engines batch calls of several agents. A `batch` hint on `ask` steps was left out because
  it changes requests, which §3.2 compares.
- **Q10. Story scope.** Accepted overlays apply to one chat and its forks. Carrying them across chats is an export.
  A shared, story-wide scope needs cross-chat state, which is out of 0.1.
- **Q11. Revisions and continue.** A continue extends the original text. The engine then runs revisers again over
  the whole reply. Should a reviser be able to revise only the continuation?
- **Q12. A trigger probability.** *Settled:* not in 0.1; `every` and keywords cover the surveyed uses.

## Annex A. What this draft needs from other modules

These were written as proposed additions to Preset §9, before MORS State 0.1. Most are now in MORS State 0.1; the
numbering is kept so that the references in this text still resolve. What is still a proposal keeps its text.

| | Proposal | Where it stands |
|---|---|---|
| A.1 | Bounded numbers (`min`, `max`, `max_step`, `integer`) | MORS State 0.1 §3 (constraints) and §5.4 (`max_step`) |
| A.2 | Ordinal scales | MORS State 0.1: `text` with `enum` and `ordered` (§3.2); `state_rank`, `state_label` (§3.7). `max_step` in scale steps ("moves at most one step per reply") is still a proposal, for MORS State: its `max_step` is for numbers only |
| A.3 | Keyed maps | MORS State 0.1: `map` with `fields`, `values`, `keys` (§3.2, §3.4) |
| A.4 | Lists with item shape, key and length; `upsert` | MORS State 0.1: `list` with `item`, `key`, `max` (§3.2, §3.4); `upsert`, `delete` (§5.2) |
| A.5 | Alias tables | MORS State 0.1: `aliases` on `text` and `map` (§3.2) |
| A.6 | Normalisation before matching | still a proposal, for MORS State's captures (below) |
| A.7 | Several patterns per reading | still a proposal, for MORS State's captures (below) |
| A.8 | Captures on the user's message; initial values from history | MORS State 0.1: capture sources `user` and `greeting` (§6.4), initial values and seeds (§9) |
| A.9 | `index` and `map` in MORS Logic | still a proposal, for MORS Logic (below) |
| A.10 | Presets and agents: `recommends`, `reads`, `agent_write` | `agent_write` is State's `writers` (§4.3) and `reads` State's dependencies (`uses`, §4.2); `recommends` is still a proposal, for MORS Preset |
| A.11 | The commit with agent parts | MORS State 0.1 §7.1 (`agents`) and §8.1 (replay order); proposals and decisions live in agent records (§9.4, AG-Q5) |
| A.12 | Revisions and the message text | still a proposal, for MORS Preset (below) |

### A.6 Normalisation

Captures gain `normalize` (the members of the agents' `normalize` step: `strip_markup`, `decode_entities`,
`replace`, `collapse_spaces`), applied to the text before matching. Because positions in the normalised text differ
from the stored text, a capture with `normalize` cannot strip (`strip` must be false); a static check enforces it.

### A.7 Several patterns per reading

Captures gain `patterns` (a list), as an alternative to `pattern`. Matches of all patterns are merged and
overlapping ones dropped, as 7.5 says, so one reading written in two shapes counts once.

### A.9 MORS Logic functions

Two new functions for every MORS document:

- `index(list, x)`: the 0-based position of the first element equal to `x` (Preset §7.4 equality), or `null`.
- `map(k1, v1, k2, v2, …)`: a map from pairs; keys are strings of 1–64 characters `[A-Za-z0-9_]`; an odd number of
  arguments or a bad key gives `null` + `logic.type`; a repeated key keeps its last value.

`ran(id)` (7.2) is for agents only.

### A.12 Revisions and the message text

Preset §6.2 (history) lays out a message's current text, a revision included (§9.5). Preset §9.4 (captures) and
§9.7 (reprocess) read the original text, never an agent's revision. Display transforms run on the current text.

## Annex B. Converting existing agents (informative)

How agent formats seen in December 2026 map to MORS Agents. Compiled from each project's public files and
documentation; corrections from maintainers are welcome. App names appear here as prior art only. A converter MUST
report every construct it could not convert, and SHOULD replay recorded runs of the source (§3.4) to show that the
converted agent makes the same writes.

| Source construct | MORS Agents |
|---|---|
| **Visual node graphs** (Molfar Vertep canvas agents: `nodes`, `edges`, an `agent` block) | |
| nodes in topological order; node `x`/`y` | `steps` in that order; positions under `extensions` (4.2) |
| an edge `node:port → node:port` | a reference `step.<id>.<result>` in the target step |
| signal wires and "If" cards | `when` on the steps they gate; a yes/no "If" over an answer is an `ask` with `answer: "yesno"` |
| "Merge" (fires when any input fires) | `needs: "any"`, or `ran('…') or ran('…')` in `when` |
| the Input card's sources (`lastReply`, `lastUserMessage`, `history` with `last`/`only`/`tokens`, `card`, `persona`) | `inputs` (§6) |
| host stores (facts libraries, dashboards) | `native:<engine>` inputs, or the variables of another agent through `uses` |
| "Ask the model" with `text` / `yes-no` / JSON `shape` | `ask` with `text` / `yesno` / `{json}` |
| Extract (regex), Cut, Template | `read`, `compute` with `slice`, `template` |
| Dice, Pick (weighted) | `roll`, `pick` |
| Script card (`function (input, seed)`) | `script` step (§12); limits become fuel limits |
| own state `{type, start, min, max}`; list `add`/`update`/`upsert`/`remove` | `state` variables (MORS State); `push`, `upsert`, `remove` |
| outputs `prompt-insert` (position, label), `note`, `choices`, `state-patch` log | channel outputs with `default_place`; `note`; `choices`; the trace |
| `trigger` `{when, everyN, keywords}` | `trigger` `{phase, every, keywords}`; `parallel` has no 0.1 equivalent: it becomes `after` with `this_reply` channels |
| `models` `{role: {hint}}`, `limits.maxCalls` | `models`; `max_calls` is derived |
| `derived` `{needs, maxCalls, hash}` | `derived` (§11.1); tokens are renamed, hashes recomputed |
| **In-chat agents with phases** (SillyBunny-style agent JSON) | |
| `phase: "pre"` / `"post"`; `execution: "inline"` | `trigger.phase` `before` / `after` |
| `prompt` | the `prompt` of an `ask` step; macros translated to MORS Logic over declared inputs |
| `postProcess.promptTransformMode: "rewrite"` | a `revision` output (§9.5), with the original kept |
| `promptTransformMode: "append"`, `injection` (position, depth, role, order) | a channel with `default_place` `{depth, role}` |
| `companion.contextMessages`, `includeCharacterCard`, `includePersona`, `includeWorldInfo`, … | `history`, `card`, `persona`, `lore` inputs |
| `conditions.runOnImpersonate` | `impersonate` in `trigger.on` |
| `conditions.triggerProbability` | no 0.1 equivalent (Q12); a converter warns |
| `postProcess` regex extraction into a variable | `read` and a write step |
| `connectionProfile`, `modelOverride` | dropped (§13), reported as `import.connection_dropped`; a role with a hint takes their place |
| **Phase-based agent suites** (Marinara Engine custom agents) | |
| `pre_generation` / `parallel` / `post_processing` | `before` / `after` with `this_reply` channels / `after` |
| cadence, activation keywords with scan depth | `every`, `keywords.scan` |
| a yes/no "activation question" to a decision model | a first `ask` step with `answer: "yesno"` gating the others with `when` |
| result types: context injection, prompt section | channels; a preset places them |
| text rewrite (holds the reply) | `revision` |
| trackers and game state | state variables and panels |
| lorebook and character card updates with approvals | `propose` outputs (`lore.entry`, `card.overlay`) |
| per-agent connection override, tools, native packages | dropped; tool calling is out of 0.1; native packages are host extensions, not agents |
| **Event extensions** (SillyTavern Summarize and Vector Storage) | |
| a summary every N messages, stored on a message, placed as an extension prompt | a K4 agent with `every`, a state variable, and a `live` channel named `summary` |
| vector recall at generation time | a `native:<engine>` input, or a K5 agent over its own records |
| **Inline variable updates** (MVU `_.set(path, old, new)` commands) | preset captures (Preset §9.4) when the story model writes them; a K2 agent with a JSON answer when a second model reads the reply |

## Annex C. Taxonomy with examples (informative)

Agents are told apart by when they run, what they write and how many model calls they make. One file may combine
kinds. A validator can label an agent with its kinds from its steps and outputs; the labels are informative.

| Kind | When | Calls | Writes | Labelled when the agent has | Example |
|---|---|---|---|---|---|
| K1 Tracker | after the reply | 0 | own state, a channel | `read` steps and writes, no `ask` | [Harbor Ledger](../../../examples/agents/harbor-ledger.json), [Harbor Tide Table](../../../examples/agents/tide-table.json) (Scripted) |
| K2 Reader | after the reply | 1+ | own state, a channel | `ask` and writes, phase `after` | [Tide Clock](../../../examples/agents/tide-clock.json) |
| K3 Advisor / router | before the reply; the reply waits | 1+ | a `this_reply` channel | phase `before`, an `ask` and a channel | [Lamplighter's Router](../../../examples/agents/lamplighter-router.json) |
| K4 Memory writer | every N replies | 1 per range | records in a list | `every`, an `ask`, `push`/`upsert` on lists | [Harbor Chronicle](../../../examples/agents/harbor-chronicle.json) |
| K5 Recall | at assembly | 0 | a ranked, budgeted channel | a `live` channel with `items` | [Harbor Chronicle](../../../examples/agents/harbor-chronicle.json) |
| K6 Proposer | every N replies or by hand | 1 | proposals | a `propose` output | [Ferrywoman Grows](../../../examples/agents/ferrywoman-grows.json) |
| K7 Display / sensor | after the reply | 0–1 | panels, notes, choices | a panel, note or choices output | [Tide Clock](../../../examples/agents/tide-clock.json) |
| K8 Reviser | after the reply | 1 | a revision of the reply | a `revision` output | [Harbor Proofreader](../../../examples/agents/proofreader.json) |

What the examples show, in one line each:

- **Harbor Ledger** (K1, K7): an ordinal scale, a map of bounded numbers with `max_step`, a bilingual alias table,
  normalisation of arrows and entities, two patterns for one reading, commands in the user's own message, seeding
  from the last 20 replies on the first run, a panel, a `live` hint channel, and a stored `derived` block.
- **Tide Clock** (K2, K7): one cheap call with a JSON answer; the agent keeps the clock and caps a jump at 12 hours;
  a `world_state` channel; a panel; a note at dawn; choices when a storm keeps the ferry in.
- **Harbor Chronicle** (K4, K5): a chapter and facts every 8 replies; recall with no call, ranked, pinned first,
  within 600 tokens; secrets on a narrator-only channel; the `summary` channel.
- **Lamplighter's Router** (K3): reads a catalog of lore entries, picks at most three, delivers them on
  `lore_routed` for this reply only; the reply waits at most 8 seconds.
- **Ferrywoman Grows** (K6): every 10 replies, at most one card overlay, which waits for the user's yes; accepted
  overlays reach the prompt on `growth`.
- **Harbor Proofreader** (K8): its own short editing prompt, a length guard, the original kept, impersonation
  edits the message box only.
- **Harbor Tide Table** (K1, Scripted): a rule-of-twelfths tide table with a search loop, reading the Tide Clock
  through `depends`; no trigonometry, because the profile excludes it.
