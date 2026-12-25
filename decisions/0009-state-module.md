# 0009. MORS State is its own module

Status: accepted, 2026-12-25 (the draft of the module is for review; its second pass, the same day, applies the
editors' answers to its questions, a third change the same day records the capture part per capture, and a fourth
replays every opening greeting of a group chat before the start-state manual commits).

**Context.** Chat state was defined in MORS Preset 0.1 §9 ([decision 0003](./0003-state-defined-by-behaviour.md)):
declared variables, writes staged during assembly, captures from model replies, one commit per reply and swipe, the
levels S0, S1 and S2, edits and reprocessing. In practice state is declared and read outside presets too: lorebooks
declare and initialise it, lore entries are switched on and off by it, cards carry starting values, and second
models write the same values a preset captures. MORS Lore 0.1 §9 already reserves `book.state` and
`activation.when` for a state module, and the agents draft needs the same state model. Each would otherwise depend on
Preset for it, or copy it. The research behind the module (18 systems, two private cases) found that what Preset §9
lacks lies around its core: captures on user messages, typed values with constraints, lore conditions and effects,
initial values, several writing documents with versions, a portable snapshot, and display hints.

**Decision.** MORS State 0.1 is a module of its own (`spec/state/0.1/spec.md`), as MORS Logic became one
([decision 0008](./0008-logic-module.md)). It defines declarations with constraints enforced at every write;
namespaces per owner in one store per chat, with declared dependencies and writers; the resolved operations; captures
from replies, user messages and greetings; commits in parts and their replay order; the levels and replay; initial
values in layers and a rebuild action; edits and reprocessing; migrations and normalisation; the `mors.state`
snapshot document with an optional log; display hints; and what a host module must define.

- **MORS Preset 0.1 is the reference host.** The preset owns the namespace `chat`, read as `chat.*` as before. Preset
  §9 keeps its subsection numbers, each pointing to State, and keeps what only presets need: the `turn` and `global`
  scopes, staged template writes and picks, generation types, the reply text and the continue. A Preset 0.1 document
  stays valid: its `variables` are State declarations in the preset's namespace. Two behaviours change: a write whose
  value does not fit the declared type is refused instead of stored with a warning, to be applied in the host revision
  that adopts State; and each capture succeeds or fails on its own instead of with all the captures of its reply,
  which MORS Preset 0.1 revision 15 has already applied.
- **MORS Lore 0.2 hosts State** for lorebooks: `book.state` declarations and captures; `activation.when` on entries,
  `when` on books and groups, evaluated at eligibility on the snapshot before the turn's writes, with the stop reason
  `state_condition`; entry `effects`, committed with the reply as its lore part; activation counts derived from the
  activation history, never stored.
- **Agents** write state through the same operations, as an agent part of a message's commit attached to the message
  and swipe they read. A model-judged condition is an agent's job: the judge writes an ordinary typed verdict
  variable, which conditions read deterministically; while judges are off, the verdict's declared `fallback` is
  recorded in each commit, so replaying state never calls a model and turning judges on later does not change old
  messages. MORS Agents (in preparation) defines the rest.
- Character cards supply seeds for variables that others declare; card-side declarations wait for a card host.

**Second pass (2026-12-25).** The editors confirmed the first draft's own choices: `chat` is the preset's namespace
in every document; a write of the wrong type is refused, with typed resolution so that `"$1"` still fills a number;
answers given before the chat apply after the greeting's commit; migrations apply to operations on replay. They
answered its questions: each capture is all or nothing on its own, because type checks and constraints make
refusals common and existing trackers apply each write independently; deleting a message that is not the last
folds its commit into the message before, so readers who trim old messages keep the story; a lock is a property of a
variable that the user switches, recorded as a manual operation so that it follows swipes and branches; "S2 within
window N" is a level; lorebooks may hold captures; a continue runs agents again as MORS Agents defines; a verdict's
fallback is recorded, not read live; hosts set size limits, with no number in the specification; a variable may carry
instructions and examples for the model. Scoped captures and re-parsing on edit are planned for 0.2.

**Per-capture records (2026-12-25).** The editors then decided how a commit records its capture part: per capture.
`captures` is a list of records `{capture, binding?, ops}`, one for each capture that applied, in capture order, with
`binding` for a lorebook's capture (which replaces the separate `lore_captures` part); the failed captures are listed
in `capture_errors`. On replay each record applies all or nothing, as lore entries and agent parts do, so a capture
stays whole when the declarations change, and the record says which capture made each operation. MORS Preset 0.1
revision 15 adopts the same shape and the per-capture rule, with the Trace 0.3 draft and the conformance cases. A lock
names a whole variable only; key-path locks are not part of 0.1.

**Group greetings (2026-12-25).** With the MORS Chat 0.1 draft (its question C-Q1), the editors decided that every
greeting that opens a chat, one per member that greets in a group chat, replays before the start-state manual
commits, not only the first message: each carries its own seeds, and answers given before the chat should come after
all of them. Deleting such a greeting while a later one stays folds it before the start's manual commits.

**Consequences.** Presets, lorebooks and agents share one state model and one snapshot format, and a chat's state can
move between engines. Preset 0.1 implementations of revision 15 keep passing their cases, except where a case stores a
value of the wrong type. State gets its own conformance format, `mors.state.case`, written with the first cases
(decision 0007). Changes to the state model are State revisions;
changes to what a preset adds are Preset revisions. Lore 0.2 and the State host sentences in Preset follow once the
draft has been reviewed.
