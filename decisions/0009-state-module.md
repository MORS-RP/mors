# 0009. MORS State is its own module

Status: accepted, 2026-12-25 (the first draft of the module is for review).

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
  stays valid: its `variables` are State declarations in the preset's namespace. One behaviour changes, to be applied
  in a Preset host revision: a write whose value does not fit the declared type is refused instead of stored with a
  warning.
- **MORS Lore 0.2 hosts State** for lorebooks: `book.state` declarations; `activation.when` on entries, `when` on books
  and groups, evaluated at eligibility on the snapshot before the turn's writes, with the stop reason
  `state_condition`; entry `effects`, committed with the reply as its lore part; activation counts derived from the
  activation history, never stored.
- **Agents** write state through the same operations, as an agent part of a message's commit attached to the message
  and swipe they read. A model-judged condition is an agent's job: the judge writes an ordinary typed verdict
  variable, which conditions read deterministically, with a declared `fallback` while judges are off, so replaying
  state never calls a model. MORS Agents defines the rest.
- Character cards supply seeds for variables that others declare; card-side declarations wait for a card host.

**Consequences.** Presets, lorebooks and agents share one state model and one snapshot format, and a chat's state can
move between engines. Preset 0.1 implementations keep passing their cases, except where a case stores a value of the
wrong type. State gets its own conformance format, `mors.state.case`, written with the first cases (decision 0007).
Changes to the state model are State revisions; changes to what a preset adds are Preset revisions. Lore 0.2 and the
State host sentences in Preset follow once the draft has been reviewed.
