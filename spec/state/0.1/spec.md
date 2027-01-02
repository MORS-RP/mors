# MORS State 0.1 — draft

Part of **MORS — Measurable Open Roleplay Standard**.

Status: **draft for review**, second pass of 2026-12-25 (the first draft of the same day, with the editors' answers
to its questions applied), with commits that record their capture part per capture (S-Q14, decided the same day),
and with the editors' answers to the questions that its first conformance cases raised (the same day), to those
that the second round of cases left open (the same day) and to the eleven that its first implementation raised (the
same day), with what the first draft of MORS Agents decided (2026-12-26): an agent part applies operation by
operation, and a seeding run's part is not limited by `max_step`; with locks on key paths into maps and the two host
functions that read them (the same day); and with names that grow during a chat, re-reading on edit for captures
whose tags stay in the text, manual changes that hold for every swipe of their message, and locks that a host shows
(2026-12-28, from the review of KazumaONIISAN, the author of Megumin Suite).
Not for implementation commitments yet. It generalises the state model of
[MORS Preset 0.1](../../preset/0.1/spec.md) §9 (declarations, staged writes, captures, commits, state levels, edits
and reprocessing, as of revision 15) into a module of its own, and adds what the editors decided on
2026-12-25: namespaces per owner, constraints enforced at every write, captures on user messages and greetings and in
lorebooks, lore conditions and lore effects, initial values in layers, migrations, locks, and a portable snapshot. A
Preset 0.1 document stays valid and keeps its meaning, with one exception that its next host revision takes over: a
write whose value does not fit the declared type is refused instead of stored with a warning (§5.3). Each capture
succeeding or failing on its own, recorded per capture (§6.5, §7.1), is already MORS Preset 0.1 revision 15's rule.
Companion documents: [MORS Logic 0.1](../../logic/0.1/spec.md) (the language of every condition),
[MORS Preset 0.1](../../preset/0.1/spec.md) (the reference host, §15.1), [MORS Lore 0.1](../../lore/0.1/spec.md)
(Lore 0.2 is to host State, §15.2), and the [MORS Trace 0.3](../../trace/0.3/spec.md) draft (§17.3).
Schema: [`schemas/state/0.1/schema.json`](../../../schemas/state/0.1/schema.json): the declarations, as `$defs` that
host schemas reuse, and the `mors.state` document.
Example: [`examples/state/`](../../../examples/state/) (a story ledger).
Decision records: [`decisions/`](../../../decisions/) (0002, 0003, 0008, 0009).

The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119. "Engine" means any program that keeps chat
state for MORS documents (a frontend, an agent harness, a test runner). A **host module** is a MORS module whose
documents declare, read or write state (§15).

## 1. Scope and guarantees

Chat state is the story's values: a scene clock, the facts so far, what each character wants, how far someone trusts
the user. MORS State defines how documents declare them, how the story changes them, how they stay right on swipes,
branches and edits, and how they move with a chat from one engine to another. An engine that implements it
guarantees:

1. **Declared.** Every chat variable is declared by one owner (§4). Nothing writes an undeclared variable.
2. **Bounded.** After every write, a variable's value fits its declaration (§3.4): numbers stay within their bounds,
   lists within their caps, enum values on their list.
3. **Attached.** Every change is an operation in a commit, attached to one message and swipe or to the chat's start
   (§7). The state for a history is a function of the declarations and of the commits on its path (§8).
4. **Replayable.** Commits hold resolved operations (§5.1). Replaying them never reads message text and never calls
   a model.
5. **Isolated.** A document reads another owner's variables only through a declared dependency, and writes them only
   where that owner allows it (§4).
6. **Portable.** A chat's state can be written as a `mors.state` document and read by another engine (§12).
7. **Inert.** There is no executable code ([decision 0002](../../../decisions/0002-no-executable-code.md)).
   Conditions are MORS Logic. Text from a reply, a user's message, a card or a lorebook is data and is never parsed as
   logic.

MORS State does not define where templates write during assembly (MORS Preset), which lore entries activate (MORS
Lore), how agents ask models (MORS Agents, in preparation), what a status panel looks like (a Display module,
planned), or how an engine stores anything.

## 2. Terms

- **Value**: a MORS Logic value (MORS Logic §5): `null`, a boolean, a finite number, a string, a list or a map.
- **Variable**: a declared name with a type, a default and constraints (§3). A **chat variable** belongs to the chat
  and follows its history; other scopes belong to a host (§3.1).
- **Owner**: a document that declares chat variables: the chat's preset, a bound lorebook, an enabled agent (§4.1).
  A document that declares none, and only reads or writes other owners' variables (`uses`), is not an owner, even
  when it names a namespace (§4.1).
- **Namespace**: the chat variables of one owner, named by the owner's **key**. The preset's key is `chat`.
- **Path**: where an operation writes: a namespace, a variable and the key segments after it (§5.1).
- **Operation**: one change of one variable, in resolved form (§5).
- **Writer**: what makes operations: the preset (its templates and captures), a lorebook (its entries' effects and
  its captures), an agent, a card (its seeds), the host (the recorded fallbacks of verdicts, §3.6), or the user
  through the host (manual commits). The writers other than the card and the user are the **story's writers**.
- **Commit**: the operations attached to one message (to one swipe of it) or to the chat's start, in **parts** by
  writer (§7).
- **Lock**: a switch that the user turns on and off, on a chat variable or on a key path into maps under it; while
  it is on, the story's writers do not change what it names (§10.4).
- **History**: the messages from the start of the chat to a given message, one swipe each, in order. Its messages
  are the **path**.
- **State**: for one history, the value of every chat variable of every bound owner, the pick map (MORS Preset
  §7.7) and the set of lock paths (§10.4). A **snapshot** is the state an evaluation reads; the **head** is the
  state for the whole current path.
- **Baseline** of a message: the state for the history that ends just before it.
- **Bind**: the moment an engine knows which documents a chat uses (its preset, lorebooks, agents and card) and
  resolves owners, dependencies and writers (§4.5). An engine binds again whenever that set or one of its documents
  changes.

## 3. Declarations

### 3.1 Variables

```ts
type Id = string;                     // ^[a-z][a-z0-9_]{0,63}$
type Expr = string;                   // a MORS Logic expression

type Variable = ValueType & {
  name: Id;                           // unique in its namespace
  scope?: "chat" | "turn" | "global"; // default "chat"; "turn" and "global" belong to a host (MORS Preset §9.1)
  writers?: Writer[];                 // other writers allowed to write it (§4.3)
  fallback?: unknown;                 // recorded in commits while no agent may write it (§3.6)
  instructions?: string;              // how the model should report the value (§3.9)
  examples?: string[];                // examples of a report (§3.9)
};

type ValueType = {
  type?: "text" | "number" | "bool" | "list" | "map" | "any";   // default "any"
  default?: unknown;                  // JSON value, default null
  description?: string;               // for people; a host may also show it to the model
  min?: number; max?: number;         // number: inclusive bounds. list: `max` is the largest item count
  integer?: boolean;                  // number
  max_step?: number;                  // number: the largest change in one commit (§5.4)
  enum?: string[];                    // text: the allowed values
  ordered?: boolean;                  // text: the enum is a scale, in the listed order
  ignore_case?: boolean;              // text: enum values and aliases match after lower()
  max_length?: number;                // text: in code points
  labels?: Label[];                   // number and text
  items?: ValueType;                  // list: the type of every item
  when_full?: "drop_oldest" | "ignore_new";   // list with `max`; default "drop_oldest"
  unique?: boolean;                   // list
  key?: string;                       // list: items are maps identified by this member
  keys?: "exact" | "lower";           // map: key normalisation, default "exact"
  aliases?: { [alias: string]: string };      // text: alias → enum value. map: alias → key
  names?: { nicknames?: string };    // map: the story's writers reach a key by its names (§5.5)
  fields?: { [key: string]: ValueType };      // map: named keys and their types
  values?: ValueType;                 // map: the type of every key not in `fields`
  display?: Display;                  // advisory hints for a status panel (§13)
};

type Label = { label: string; value?: string; min?: number; max?: number };
```

A **chat variable** (scope `chat`) is persisted with the chat and follows its history (§8). A host may admit other
scopes in its documents (MORS Preset: `turn`, which lives for one assembly, and `global`, the host's read-only store);
a scope the host does not define is a static error (check `scope`, §3.5). Constraints, `writers` and `fallback` apply
to chat variables only: on any other scope they are a static error (check `scope`). `type`, `default`, `description`,
`instructions`, `examples` and `display` are allowed on every variable.

A MORS Preset 0.1 variable `{name, scope, type, default, description}` is a State variable.

### 3.2 Types and constraints

| Type | Values | Constraints |
|---|---|---|
| `text` | strings | `enum`, `ordered`, `ignore_case`, `aliases`, `max_length`, `labels` (by `value`) |
| `number` | finite numbers | `min`, `max`, `integer`, `max_step`, `labels` (by range) |
| `bool` | `true`, `false` | none |
| `list` | lists | `items`, `max`, `when_full`, `unique`, `key` |
| `map` | maps | `keys`, `aliases`, `names`, `fields`, `values` |
| `any` | any value | none |

`null` fits every type: it is the value of a variable that is not set.

The constraint members are checked statically (§3.5): a member that does not belong to the type (`enum` on a number,
any constraint on `any` or on a variable without `type`) fails `constraint_type`; and these rules fail
`constraint_range`:

- `min` ≤ `max` on a number; `max_step` > 0; with `integer`, `min`, `max` and `max_step` are integers;
- `enum` is not empty and has no value twice (with `ignore_case`, no two values equal after `lower()`); `ordered` and
  `ignore_case` need `enum`; on a text, `aliases` need `enum`, and every alias target is an `enum` value;
- `max_length` is an integer ≥ 0, and is not given with `enum` (an enum value is never cut); a list's `max` is an
  integer ≥ 0; `when_full` needs `max`;
- on a map, with `keys: "lower"` every alias target equals its `lower()` (MORS Logic §6), and no alias target
  equals a key of `aliases` (compared after the map's key normalisation, §3.4 step 7);
- `key` is 1 to 64 characters of `[A-Za-z0-9_]`, and the list's `items` is absent or of type `map`; `unique` and
  `key` are not both given (a keyed list is unique by its key);
- every key of `fields`, and `names.nicknames`, is 1 to 64 characters of `[A-Za-z0-9_]`;
- on a number, a label has no `value`; on a text, every label has a `value` from `enum` and no `min` or `max`.

A **default** is the variable's starting value (§9.1). A default that does not fit its type is a load warning
(`logic.type`, as MORS Preset §9.2 has it) and the default is still used as written. The type test comes before any
conversion: a `number` whose default is the string `"3"` warns once and starts as `"3"`, while a later write of
`"3"` stores `3`, because a write is conformed (§3.4). A default that fits its type
but not its other constraints (outside the enum, the bounds, the cap or the length) is a load warning too (`state.lint`,
check `default`) and is conformed (§3.4) where it is used. Where that fails (such as for a default off its enum), the
default as written is used (§9.1), and nothing is reported beyond the load warning.

### 3.3 Labels

`labels` names values for prompts and panels. On a number, the label of a value `v` is the `label` of the first entry,
in order, with `min` ≤ `v` ≤ `max` (an absent bound is no bound). On a text, it is the `label` of the entry whose
`value` equals `v`. A value that no entry names has no label. Hosts read labels with `state_label` (§3.7).

```json
{ "name": "tension", "type": "number", "default": 2, "min": 0, "max": 10, "integer": true, "max_step": 2,
  "labels": [ { "max": 3, "label": "calm water" }, { "min": 4, "max": 6, "label": "uneasy" },
              { "min": 7, "label": "storm" } ] }
```

### 3.4 Conforming a value

Every write, seed, import and normalisation **conforms** the new value of the whole variable to its declaration. The
result of conforming value `v` to type `T`, with base `b` (§5.4; "no base" means none is used), is defined
recursively, in this order:

1. `v` is `null`: the result is `null`.
2. `any`: the result is `v`.
3. `text`: `v` must be a string, else the write fails (`not_text`). With `enum`, `v` is compared with each `enum`
   value, then with each key of `aliases`: exactly, or after `lower()` (MORS Logic §6) of both sides when
   `ignore_case` is true. The first match gives the `enum` value as declared (for an alias, its target); no match
   fails (`not_in_enum`). With `max_length` n, the result is the first n code points.
4. `number`: `v` must be a number, or a numeric string (MORS Logic §5), which gives its number; anything else fails
   (`not_numeric`). Then, in order: with `integer`, it is rounded half away from zero (MORS Logic `round`); with
   `max_step` s and a number base `b`, it is clamped to [`b` − s, `b` + s]; with `min` and `max`, it is clamped to
   them.
5. `bool`: `v` must be `true` or `false`, else the write fails (`not_bool`).
6. `list`: `v` must be a list, else the write fails (`not_a_list`). Every item is conformed to `items`, with no
   base. With `key` k, every item must be a map whose member k is present and not `null`, else the write fails
   (`not_keyed`), and an item whose k equals (MORS Logic §5) the k of an earlier item is removed. With `unique`, an
   item equal to an earlier item is removed. Then, with `max` m and more than m items, `drop_oldest` keeps the last m
   and `ignore_new` keeps the first m.
7. `map`: `v` must be a map, else the write fails (`not_a_map`). Every key is normalised: with `keys: "lower"`,
   `lower()` is applied; then a key equal to a key of `aliases` (compared after the same normalisation) is replaced by
   its target. Two keys that normalise to the same key fail (`key_collision`), and so do two keys of a structured value that expand
to the same text (§6.3). The value of a key named in `fields` is
   conformed to that field's type; the value of any other key to `values`; each with the value at the same key of
   `b` as its base when `b` is a map, else no base. A key outside `fields`, when `fields` is given and `values` is not,
   fails (`unknown_key`). Then every key of `fields` that is absent and whose type has a non-null `default` is added,
   with that default conformed (no base).

The result must be at most 1 MiB (1,048,576 bytes) in its RFC 8785 form, UTF-8 encoded, else the write fails
(`size`). A failure stops conforming; the write fails with that reason.

**Host limits.** The 1 MiB limit on every value is the floor that every engine applies. Beyond it, this
specification sets no number: a host MAY limit how large a chat's state grows (the keys of a map, the items of a list
without `max`, the size of a variable, of a namespace or of the whole state), and SHOULD let its users or developers
configure those limits. A write whose result would exceed one fails with `size`, reported as every failure of its
writer is (§5.3). A conformance run sets no host limits. A list's `max` and `when_full` are a rule of the story, not a
size limit: they shorten the list and never fail.

Conforming is a pure function of the type, the value and the base. **Normalising** constraints (bounds, rounding,
`max_step`, length, caps, uniqueness, key normalisation, aliases) change the value and never fail. **Categorical**
constraints (the type, the enum, keys and fields) fail the write. Conforming is **idempotent**: conforming a result
again, with no base, gives the same result (the rules of §3.2 make it so). Folds (§10.3) rely on it.

### 3.5 Static checks

A rule of §3–§6 or §11 that the schema cannot express is a **static check**. A host reports a violation with its own
invalid code (MORS Preset: `preset.invalid`; MORS Lore 0.2: `lore.invalid`) and the check's name in `data.check`:

| Check | Violation |
|---|---|
| `duplicate_variable` | two declarations of one name in one namespace; the later is skipped (MORS Preset §9.2) |
| `scope` | a scope the host does not define; a constraint, `writers` or `fallback` on a variable that is not a chat variable |
| `constraint_type` | a constraint that does not belong to the variable's type (§3.2) |
| `constraint_range` | a rule of §3.2 on the values of constraint members |
| `fallback` | a `fallback` that does not fit the declaration, or on a variable that no agent may write (§3.6) |
| `writer` | a `writers` entry that names the owner itself |
| `namespace` | a missing, reserved or malformed key (§4.1) |
| `uses` | a dependency on the document's own key, or two dependencies on one key |
| `migration` | a migration that breaks a rule of §11.1 |
| `capture_var` | a capture operation that writes an undeclared variable of the document's own namespace, or a namespace the document neither owns nor lists in `uses` (MORS Preset §9.4) |
| `bracket_target` | a bracket segment where the type at that place is neither `map` nor `any` (§6.2) |
| `capture_not_portable`, `regex_pattern` | a capture pattern that is not portable, or does not compile (MORS Preset §10.4) |
| `on_edit` | `on_edit` on a capture whose `strip` is not `false` (§6.1) |
| `effect_var` | a lore effect that writes an undeclared variable of the book's own namespace, or a namespace the book neither owns nor lists in `uses` (§15.2) |

A declaration that fails a check other than `duplicate_variable` is skipped too: its namespace has no such variable.
An item that holds an operation failing `capture_var`, `bracket_target` or `effect_var` is disabled (a capture whole,
the effects of a lore entry whole). Reads of a namespace that a document neither owns nor lists in `uses` are load
errors of MORS Logic (`logic.parse`, §4.2).

Lints are load warnings that leave the declaration valid: `state.lint` with `data.check` `default` (§3.2),
`unbounded` (a list chat variable without `max` that a capture or a lore effect writes with any operation, `remove`,
`pop`, `shift` and `replace` included; reported once per variable, however many operations write it), `enum_alias`
(an alias equal to an enum value) and `migration_value` (§11.1).

### 3.6 Verdicts and `fallback`

A chat variable with `fallback` is a **verdict**: a value that an agent decides, such as "does she trust the user
yet?" (MORS Agents, in preparation). Its owner is an agent, or its `writers` name an agent (`agents` or
`agent:<key>`); otherwise the declaration fails `fallback`. `fallback` must fit the declaration (`fallback`).

**The fallback is recorded.** When a host makes the commit of an assistant message (a reply, or a greeting swipe),
it records in the commit's `fallbacks` part (§7.1) one `set` of each verdict of a bound owner that no enabled agent
may write at that moment (§4.3) to its `fallback`, verdicts in owner order, then declaration order. Reads give the
stored value, as for every variable. So conditions read verdicts deterministically, replaying state never calls a
model (§15.3), and turning judges on or off changes only the commits made afterwards: old messages keep the values
they recorded. An engine without MORS Agents records every verdict's fallback this way. Until the first commit that
records it, a verdict holds its initial value (§9). Recorded fallbacks are not limited by `writers`; a lock stops
them (§10.4).

### 3.7 Host functions

Every host whose expressions read state (§15) provides five functions to MORS Logic (MORS Logic §6, §11). The first
three look up declarations; the last two read the locks (§10.4). Their first argument is a string literal naming a
**declaration path**: `chat.<name>` or `state.<key>.<name>`, followed by
`.<field>` for a key of `fields` and `[]` for the items of a list or the values of a map:
`'chat.cast[].mood'`.

| Function | Result |
|---|---|
| `state_label(path, value)` | the label of `value` under the labels of the type at `path` (§3.3), or `null` when it has none |
| `state_rank(path, value)` | the 0-based position of `value` in the `enum` of the type at `path`, which must be `ordered`; `value` is matched as conforming matches it (§3.4 step 3); `null` when it is not on the scale |
| `state_instructions(path)` | a map with two members: `instructions`, the variable's `instructions` (`""` without them), and `examples`, its `examples` (`[]` without them) (§3.9) |

A first argument that is not a string literal, or that names no declared path the expression may read (§4.2), is a
load error (`logic.parse`); for `state_rank`, so is a path whose type is not an ordered enum, and for
`state_instructions`, a path with `.<field>` or `[]` segments (it names a variable). A `null` value gives `null`; a
`value` of another type than the path's (a number for a text) gives `null` with `logic.type`. These functions look up
declarations, not state: the read is the `value` argument, as for `choice_label` (MORS Preset §7.5).

```
{{ state_label('chat.tension', chat.tension) }}                        → "uneasy" when chat.tension is 5
{{#if state_rank('chat.odile_trust', chat.odile_trust) >= 2}}…{{/if}}   → true from "friendly" up
```

The two lock functions read state, not declarations. They see the state the expression reads: the snapshot, or for an
agent's steps its working copy (§4.2, MORS Agents §8.2). A host that records reads records each call as a read of the
variable at `path`.

| Function | Result |
|---|---|
| `state_locked(path, key…)` | `true` when the variable `path`, or the key path made of it and the keys `key…`, or a key path between the two, is a lock path (§10.4): the story's writers cannot change the value there; `false` otherwise |
| `state_unlocked_keys(path, key…)` | the keys of the map at that key path, in ascending order of UTF-16 code units, without the keys whose entry is a lock path; `[]` when `state_locked` would be `true` for the map itself, or when the map is absent or `null` |

Their first argument names a variable, as for `state_instructions` (no `.<field>` or `[]` segments). The other
arguments are keys computed when the call runs, normalised as §5.2 step 1 normalises them. A key that is not a string,
or a key path through a type that is not `map` or `any`, gives `null` with `logic.type`. With the entry `n7` locked:

```
{{#each k in state_unlocked_keys('state.tracker.notes')}}{{ k }} {{/each}}   → "n2 n4 n5 "
{{#if state_locked('state.tracker.notes', 'n7')}}(pinned){{/if}}           → "(pinned)"
```

An agent that may retire notebook entries can offer the model only the keys the user hasn't pinned (MORS Agents, a
closed list computed for the run).

### 3.8 `state_version`

A declaring document may name the version of its declarations with `state_version`, an opaque string; a document
without one has version `""`. Authors SHOULD change it whenever they change declarations in a way that affects chats
already in progress (a rename, a new type, a narrower constraint), and add a migration where one applies (§11). The
version is recorded with a chat's state (§11.4, §12).

### 3.9 Instructions for the model

`instructions` is text that tells the model how to report a variable, and `examples` lists sample reports, each a
text. A preset reads them with `state_instructions` (§3.7) to build its tracker's instructions from the declarations
they describe, so the two stay together. They reach the model only where a document puts them; a host MAY also show
them to people (in an editor, or as help on a panel).

```json
{ "name": "clock", "scope": "chat", "type": "text", "max_length": 40,
  "instructions": "When time passes, end the reply with the new time as [CLOCK: Day N · HH:MM].",
  "examples": ["[CLOCK: Day 1 · 06:40]", "[CLOCK: Day 2 · 21:15]"] }
```

```
{{ state_instructions('chat.clock').instructions }}
{{#each ex in state_instructions('chat.clock').examples}}Example: {{ ex }}
{{/each}}
```

## 4. Owners, namespaces and access

### 4.1 Owners and keys

One store per chat, partitioned by owner:

- the chat's preset owns the namespace `chat` (MORS Preset, §15.1);
- a bound lorebook that declares chat variables owns the namespace its `book.state.namespace` names (MORS Lore 0.2,
  §15.2); a lorebook that names a namespace but declares no variables is not an owner, as for agents: it has no
  namespace, no member in `head.namespaces` (§12.1), and claims no key;
- an enabled agent that declares chat variables owns the namespace named by its key (MORS Agents, §15.3); an agent
  that declares only `uses` (no variables) is not an owner and has no namespace: no member in `head.namespaces`
  (§12.1);
- a character card owns no namespace; it supplies seeds (§9.2).

A key is an `Id`. `chat` is the preset's; `global`, `turn`, `state` and `picks` are reserved. Any other document that
claims one of these keys fails `namespace` (§3.5).

**Owner order** is: the preset, then lorebooks in binding order (MORS Lore §6.5: rank, then binding id), then agents
in binding order (MORS Agents). It orders captures (§6.6), lore parts (§15.2) and conflicts.

**Conflicts.** When two owners of a chat claim one key, the earlier in owner order keeps it. The later is refused at
bind with `state.namespace_conflict` (error): its declarations are not used, and its document runs as it would in an
engine without State (MORS Lore 0.2: its conditions are unsupported and its effects are not followed, §15.2). A
document bound twice claims its key twice and is refused the second time.

### 4.2 Reading

Every host expression that may read state (§15) reads it through two roots:

| Root | Names |
|---|---|
| `chat` | the preset's namespace: `chat.<name>` |
| `state` | any other namespace: `state.<key>.<name>`; `state.chat` is not a path (write `chat`) |

A path names the same variable wherever it is written: `chat.tension` in a preset and in a lorebook is one variable.

A document may read its own namespace and the namespaces it lists in `uses`:

```ts
type Dependency = {
  namespace: Id;           // a key; "chat" for the preset's namespace
  variables?: Id[];        // when given, only these variables may be read or written
  optional?: boolean;      // default false
};
```

**At load**, a read of `chat` or `state.<key>` in a document that neither owns that key nor lists it in `uses` is a
load error (`logic.parse`, at the root name, MORS Logic §10), and so is a read of a variable outside a dependency's
`variables` when the name is literal, and a read of the whole `state` root. A preset owns `chat`, so every Preset 0.1
expression stays valid.

**At bind**, a dependency that is not `optional` on a key that no bound owner holds is `state.missing_dependency`
(warning, `data.namespace`); so is a listed variable that its owner does not declare (`data.namespace`, `data.var`),
optional or not. Reads of a namespace that no bound owner holds, or of a variable its owner does not declare, give
`null`.

Reads give the stored value; a verdict's fallback is a recorded write, not a read (§3.6). A lock does not change
reads (§10.4).

### 4.3 Writing

A document writes the variables of its own namespace. It writes a variable of another namespace only when it lists
that namespace in `uses` (and the variable, when `variables` is given), and the variable's declaration lists the
document's writer in `writers`:

```ts
type Writer = "preset" | "lore" | `lore:${Id}` | "agents" | `agent:${Id}`;
```

`preset` is the preset's templates and captures (all capture sources, §6.4). `lore` is the effects and captures of
every bound lorebook, and `lore:<key>` those of the lorebook whose namespace is `<key>`. A lorebook that names a
namespace but declares no variables has no namespace (§4.1), so it writes as `lore`, which a `lore` entry of `writers`
admits and a `lore:<key>` entry never does: an author who wants to allow that one book gives it variables. `agents`
and `agent:<key>` are the agent parts of every agent, or of the agent with that key. Card seeds (§9.2), recorded
fallbacks (§3.6) and manual commits (§10.2) are not limited by `writers`.

```json
{ "name": "heron_seen", "type": "bool", "default": false, "writers": ["lore"] }
```

The namespace and the variable of every write are literal (§5.1, §6.2), so an engine checks every write target at
bind. A target whose owner is bound but does not declare the variable is `state.missing_dependency` (with `var`); a
target whose owner does not allow the writer is `state.denied` (warning, `data.var`, `data.writer`). Both disable the
item that holds the write, as `capture_var` does (§3.5): a capture whole, a lore entry's effects whole. These are
bind diagnostics, reported once per bind (§4.5), one for each operation whose target fails, each with the `path` of
its own operation (§14), so an item with two failing targets reports two. A template write is skipped each time it
runs instead, and its `state.denied` at its target is reported each time it runs, not at bind, as is its
`logic.type` (not `state.missing_dependency`) for a target that its owner does not declare (§5.3). A write to a
namespace that no bound owner holds is not an error: its operation is recorded and has no effect until an owner holds
the key (§4.4).

### 4.4 Documents added or removed in a chat

State is derived from the declarations and the commits (§8), so a document bound in the middle of a chat starts from
its defaults and the seeds recorded for it (§9.2), and later commits write it. Nothing else changes. A document that
is unbound leaves its namespace unreadable; the commits keep their operations on it, replay skips them without a
diagnostic while no owner holds the key, and they apply again when an owner holds it again.

### 4.5 Bind

At bind, an engine determines the owners and their keys (§4.1), refuses conflicts, checks dependencies (§4.2) and
write targets (§4.3), and compares each owner's `state_version` with the recorded one (§11.4). It reports
`state.namespace_conflict`, `state.missing_dependency`, `state.denied` (of captures and lore effects; a template
write's is reported each time it runs, §4.3) and a version change (`state.migrate` with `data.kind` `version`) once
per bind where it keeps chats, else once per assembly (as MORS Preset §9.6 reports `state.level`). These are the
**bind diagnostics**; their ids and paths are in §14.

## 5. Operations

### 5.1 Resolved form

Commits hold operations in **resolved** form: values, never templates, so replaying a commit reads no text.

```ts
type Op =
  | { op: "set"; var: Path; value: unknown }
  | { op: "unset"; var: Path }
  | { op: "add"; var: Path; value: number }
  | { op: "append"; var: Path; value: string }
  | { op: "push" | "remove"; var: Path; value: unknown }
  | { op: "pop" | "shift"; var: Path }
  | { op: "replace"; var: Path; value: unknown; with: unknown }
  | { op: "upsert"; var: Path; value: { [member: string]: unknown } }
  | { op: "delete"; var: Path; value: string }
  | { op: "merge"; var: Path; value: unknown; key?: string }
  | { op: "patch"; var: Path; value: JsonPatchOperation[] }    // RFC 6902
  | { op: "lock" | "unlock"; var: Path };                      // manual commits only (§10.4)
```

A **path** is `chat.<name>` or `state.<key>.<name>`, followed by key segments. A segment is `.<key>`, 1 to 64
characters of `[A-Za-z0-9_]`, or `[<string>]`, where `<string>` is a non-empty JSON string in its RFC 8785 form:
`chat.cast["Aqua"].outfit`. Two paths are equal when their namespaces, names and key lists are equal; `.k` and
`["k"]` name the same key. These are the resolved operations of MORS Preset §9.5, with five more operations
(`replace`, `upsert`, `delete`, `lock`, `unlock`), the member `with`, the `state` root and bracket segments.

### 5.2 Applying an operation

An operation is applied to a state by a writer, with a base (§5.4):

1. **Target.** When no bound owner holds the namespace, the operation has no effect (§4.4). Otherwise the variable
   must be declared (else it fails, `undeclared`) and the writer allowed (§4.3; else `denied`). Each key segment is
   normalised as the map at that place normalises its keys (§3.4 step 7), so `chat.cast["AQUA"]` writes `aqua` under
   `keys: "lower"`. When the writer is one of the story's writers and the map at that place declares `names`, the
   normalised key is then resolved as a name (§5.5). A value in the way that is neither a map nor `null` fails
   (`path`); a `null` or absent value in the
   way becomes `{}`.
2. **Lock.** When the writer is one of the story's writers (§2) and the operation's path is a lock path or lies under
   one (§10.4), the operation is **skipped**: the state is unchanged and the operation does not fail. When the operation is being made (not
   replayed), the engine reports `state.locked` (info, `data.var`, `data.writer`).
3. **Effect.** The new value at the path is computed as the table below says. `null` at the path counts as `0` for
   `add` on a number (an ordered enum starts from its default, as the table says), `""` for `append`, `[]` for the
   list operations and `{}` for `merge`.
4. **Conform** the variable's whole new value to its declaration (§3.4), with the base.
5. **Locks below.** When the writer is one of the story's writers and a lock path lies under the operation's path, the
   operation is skipped as in step 2 if its conformed new value differs from the old one at that lock path (JSON
   equality; a key that appears or disappears differs). `state.locked` then also carries `data.lock`, that lock path.

If step 1, 3 or 4 fails, the operation fails with that reason and the state is unchanged. `lock` and `unlock` change
the set of lock paths only: they skip steps 2, 4 and 5, and fail with `denied` when their writer is not the user, and
with `path` when their path steps through a type that is not `map` or `any` (§10.4).

| Op | Effect | Fails with |
|---|---|---|
| `set` | the value replaces the old one | — |
| `unset` | `null` | — |
| `add` | a number: adds `value`. A text whose type is an `ordered` enum: moves `value` steps along the enum, stopping at its ends; the current position is that of the value, or for `null` that of the default when the default is on the scale, else 0 | `not_numeric` (a current value that is not a number, a numeric string included, such as `"5"` held by an `any` variable; a step that is not an integer; a sum that is not finite), `not_in_enum` (a current text not on the scale) |
| `append` | concatenates `value` to the text | `not_text` |
| `push` | appends `value` to the list | `not_a_list` |
| `remove` | removes every element equal (MORS Logic §5) to `value` | `not_a_list` |
| `pop`, `shift` | removes the last or the first element; an empty list stays empty | `not_a_list` |
| `replace` | replaces every element equal to `value` with `with`, in place; with none equal, nothing changes | `not_a_list` |
| `upsert` | on a list whose type has `key` k: the first item whose k equals `value`'s k takes every member of `value` (its other members stay, its position stays); with none, `value` is appended | `not_keyed` (no `key` declared, or `value` not a map with a non-null k), `not_a_list` |
| `delete` | on a map: removes the key `value`, normalised as in step 1; on a list whose type has `key` k: removes every item whose k equals `value`; on `null`: nothing; on any other value (a text, a number, a boolean, a list without `key`) it fails; to clear a value, `set` it to `null` | `not_keyed` |
| `merge` | JSON deep merge, as MORS Preset §9.4 defines it | `not_a_map` |
| `patch` | JSON Patch, all or nothing, as MORS Preset §9.4 defines it | `patch` |
| `lock`, `unlock` | adds the lock path to the set of lock paths, or removes it; one already in (or not in) the set stays so; each path on its own (§10.4) | `denied`, `path` |

The **type at a path** is the variable's type, then for each key segment k (normalised): `fields[k]` when the type is
a map that names k, else its `values`, else `any`. The type at a path of a value that is not a map is not defined:
writing there fails at step 1 (`path`) or step 4.

```json
{ "op": "replace", "var": "chat.facts", "value": "The toll is two coins.", "with": "The toll is one silver." }
{ "op": "upsert", "var": "chat.threads", "value": { "id": "heron", "open": false } }
{ "op": "delete", "var": "chat.wants", "value": "Odile" }
```

### 5.3 Failure, by writer

| Writer | When one of its operations fails at the time it is made |
|---|---|
| capture | that capture fails alone: none of its operations is applied and its matched text is not stripped, `capture.error`; the message's other captures still apply (§6.5) |
| template (MORS Preset `#set`) | the write is skipped, and is not recorded in the template part (§7.1): `logic.type` at its target (MORS Logic §10), also for a variable that the target's owner does not declare (`undeclared`), `logic.limit` (`size`), or `state.denied` |
| lore effect | the entry's effects are skipped whole, `state.effect_error` (§15.2) |
| agent | that operation alone is skipped and is not recorded in the agent part (§7.1), as a template write is; the agent's other operations still apply; its diagnostic is MORS Agents' (§15.3), and State reports nothing of its own |
| recorded fallback | the `set` is skipped with `state.replay`, as on replay (a fallback fits its declaration, so only a host limit can refuse it) |
| manual commit | the whole manual commit is refused, `state.manual_refused` (§10.2) |

An operation that fails when a recorded commit is replayed is `state.replay` (§8.1). An operation that a lock stops
(§5.2 steps 2 and 5) has not failed: the other operations of its capture, its lore entry or its agent
part still apply.

A write whose value does not fit the declared type fails like any categorical constraint. MORS Preset 0.1 §9.2 stored
such a value with a `logic.type` warning; a host of State refuses it (§17.1).

### 5.4 The base and `max_step`

The **base** of a variable for a commit is its value in the baseline of the commit's message (for the chat's start,
its initial value). For a key path, it is the value at the same path in the baseline; where that is not a number, no
step limit applies.

`max_step` limits the automatic parts of one message's commit taken together: the lore, template, capture,
fallback and agent parts of an assistant message, and the capture part of a user message. Each of their writes is
conformed with the base, so after any number of writes in those parts the variable is within `max_step` of its
baseline value. Seeds, greeting commits, manual commits (folds included, §10.3), migrations and imports conform with
no base, and so do the operations of an agent part marked `seed` (§7.1): a first run that sets values from the
earlier history (MORS Agents §8.5), which `max_step` would otherwise hold back. During an assembly, a host conforms
staged writes with the same base, which is the snapshot's value (MORS
Preset §9.3).

### 5.5 Names

Stories keep inventing people, and a reply rarely names someone the same way twice: "Resha", "Resha Helios", "the
captain". A map that holds one record per person (or place, or ship) declares `names`, and the story's writers then
reach a record by any of its names. Only the story's writers resolve names: manual commits, folds, seeds, migrations
and imports address keys as written.

A key `k`, normalised as the map normalises its keys (§3.4 step 7), resolves against the map's value `M` in the state
the operation applies to, in this order:

1. **Key.** `k` is a key of `M`: the result is `k`.
2. **Nickname.** With `names.nicknames` n: the keys of `M` whose value is a map whose member n is a list holding a
   text equal to `k`, normalised the same way. When there is one such key, the result is that key.
3. **Prefix.** When step 2 found none: the keys `K` of `M` such that `K` starts with `k` followed by whitespace (MORS
   Logic §2), or `k` starts with `K` followed by whitespace. When there is one such key, the result is that key.
4. **New.** Otherwise the result is `k`: the operation writes a new key (a `delete` deletes nothing).

So a step that finds two or more keys ends the search: the engine never guesses. When an operation is made (not
replayed), a key resolved by step 2 or 3, or one that step 4 keeps after step 2 or 3 found two or more keys, is
reported as `state.name` (info): `data.by` is `nickname`, `prefix` or `ambiguous`, with the resolved key in `data.to`
or, when ambiguous, the keys found in `data.candidates` (§14). A host MAY then offer the user to merge the new record
into one of them.

Resolution reads the state the operation applies to, so replaying a commit resolves each key again at the same point
of the history and gets the same result (§8.1). Nicknames are ordinary values and grow like any other: a capture, an
agent or a manual commit pushes a name to a record's list. A **merge** of two records is an ordinary manual commit:
for example, `merge` the new record's values into the other one, `push` its key to that record's nicknames, and
`delete` it. A template can list the known names for the model (`#each` over the map's keys), which keeps most new
records from being made at all.

```json
{ "name": "cast", "type": "map", "names": { "nicknames": "aka" },
  "values": { "type": "map", "fields": { "aka": { "type": "list", "items": { "type": "text" } },
                                         "mood": { "type": "text" } } } }
```

With `cast` holding `{"Resha Helios": {"aka": ["the captain"]}, "Tobin": {}}`, the capture targets
`chat.cast["the captain"].mood` and `chat.cast["Resha"].mood` write to `Resha Helios` (a nickname, a prefix),
`chat.cast["Tobin Marsh"].mood` writes to `Tobin` (a prefix the other way) and `chat.cast["Odile"].mood` makes a new
record. Once `Resha Moon` has joined, `chat.cast["Resha"].mood` makes a new record `Resha` and reports `state.name`
with the candidates `Resha Helios` and `Resha Moon`.

## 6. Captures

Captures turn structured text that the model, the user or a greeting wrote into state.

### 6.1 Shape

```ts
type Capture = {
  id: Id;
  source?: "reply" | "user" | "greeting";   // default "reply"
  pattern: string;                // ECMAScript regex source, portable (MORS Logic §7, MORS Preset §10.4); no {{ }} tags
  flags?: string;                 // a subset of "imsu", each at most once; matching is always global
  when?: Expr;                    // reads the state of §6.4 and what the host allows
  matches?: "all" | "first" | "last";   // which matches apply their operations; default "all"
  ops: CaptureOp[];
  strip?: boolean;                // remove every match from the stored text; default true
  on_edit?: boolean;              // strip false only: run again when the stored text is edited (§10.1); default true
};

type CaptureOp = {
  op: "set" | "unset" | "add" | "append" | "push" | "remove" | "pop" | "shift"
    | "replace" | "upsert" | "delete" | "merge" | "patch";
  var: string;                    // a capture target (§6.2)
  value?: unknown;                // a capture value (§6.3); required except for unset, pop and shift
  with?: unknown;                 // a capture value; replace only, and required there
  as?: "text" | "number" | "bool" | "json";   // set, push, remove, replace, upsert; string values only
  key?: string;                   // merge only (MORS Preset §9.4)
};
```

A MORS Preset 0.1 capture is a State capture with `source` `reply` and `matches` `all`. Captures MUST be portable; a
capture that is not is invalid (`capture_not_portable`). `on_edit` belongs to a capture whose `strip` is `false`, whose
tags stay in the text; on any other capture it is a static error (check `on_edit`, §3.5).

### 6.2 Targets

`var` is a path (§5.1) whose key segments may also be `[<capture template>]`: `chat.cast[$1].outfit`,
`state.reach.tolls[$<who>]`. The template inside the brackets holds no `[` or `]`. When the operation is resolved, it
is expanded (§6.3) and trimmed (MORS Logic §2 whitespace), and the result is the key, written as a JSON string
segment in the resolved operation (`chat.cast["Aqua"].outfit`). A segment already written as a JSON string (§5.1),
such as `chat.cast["$1"]`, is a literal key and is not expanded. An empty key, or one longer than 256 code points,
fails the operation (`path`). The key is normalised when the operation is applied (§5.2 step 1), so the resolved
operation keeps the text as captured. A bracket segment is allowed only where the type at that place is `map` or
`any` (check `bracket_target`). The namespace and the variable are always literal.

```json
{ "id": "outfit", "pattern": "\\[OUTFIT\\s{1,4}([^:\\]\\n]{1,40}):\\s{0,4}([^\\]\\n]{1,80}?)\\s{0,4}\\]",
  "ops": [ { "op": "set", "var": "chat.cast[$1].outfit", "value": "$2" } ] }
```

### 6.3 Values

`value` and `with` are **capture values**:

- a string is a **capture template**: `$0` (the whole match), `$1`…`$99`, `$<name>` and `$$`, exactly as MORS Preset
  §9.4 defines them; nothing else is interpreted;
- a list or a map is a **structured value**: every string in it, map keys included, is a capture template, and
  numbers, booleans and `null` stay as written. Two map keys that expand to the same text fail the operation
  (`key_collision`) instead of one silently replacing the other: in `{"$1": "first", "$2": "second"}` with both
  groups `Aqua`, neither is written. No JSON is built from captured text, so a quote or a backslash in a
  name cannot break it;
- a number, a boolean or `null` is a literal.

Captured text is data: it is never parsed as MORS Logic, now or when read later.

Each operation of an applying match is resolved in three steps:

1. **Expand** the templates.
2. **Convert.** With `as` (a string value only), as MORS Preset §9.4 defines it: `text`, `number`, `bool`, `json`,
   failing `not_numeric`, `not_bool` or `json`; on a `replace`, `as` converts `with` too, when it is a string.
   Without `as`, **typed resolution**: every text that a template produced becomes a number when the type at its
   place is `number` (it must be a numeric string, else `not_numeric`), or a boolean when that type is `bool` (one of
   the words of `as: "bool"`, else `not_bool`), and stays text otherwise. The place of a `set` or `merge` value is
   the target; of a `push`, `remove`, `replace` or `upsert` value, an item of the target list; of a value inside a
   structured value, its key or item within that place. While no bound owner holds the target's namespace, every text
   stays text. `add` takes a numeric string (`+5` included) and gives a number, else `not_numeric`; `append` takes
   text; `delete` takes the key as text; `merge` and `patch` with a string value parse it as JSON (MORS Preset §9.4),
   else `json`.
3. The result is the resolved operation (§5.1).

Typed resolution is new: a Preset 0.1 capture that sets a `number` variable from `"$1"` stored the text and warned;
under State it stores the number (§17.1).

```json
{ "op": "merge", "var": "chat.voices", "value": { "$1": "$2" } }
{ "op": "upsert", "var": "chat.threads", "value": { "id": "$1", "title": "$2", "open": true } }
```

### 6.4 Sources

| `source` | Runs on | Text | Its `when` reads, and its operations apply to | Its operations form |
|---|---|---|---|---|
| `reply` | each accepted assistant reply (the host defines acceptance: MORS Preset §9.3) | the reply text (MORS Preset §9.4) | the message's baseline, then its lore part, template part and picks | the reply's capture part |
| `user` | each user message the host accepts: sent by the user, including a generated impersonation the user sends as their own | the text as sent, before `stored` transforms | the message's baseline | the user message's capture part |
| `greeting` | each greeting swipe, when the host creates it | the greeting's text after name substitution (MORS Preset §6.4) | the greeting's baseline, like any message's (§2, §8.1: the earlier greetings and the chat start's manual commits included), then its seed part | the greeting swipe's capture part |

Captures never run on stopped or failed generations, quiet generations, history rendering or display.

A user capture does only what its author declared, on declared variables, through a pattern its author wrote: the
user's text is matched, never executed. A capture with `source: "user"` and the user's `[CLOCK= Day 4 · 09:00]`
sets the clock; a `{{ … }}` in the user's text stays text. Regenerating or swiping the reply keeps the user message's
commit; deleting the user message rolls its commit back when it is the last message, and otherwise folds it into the
message before (§10.3).

### 6.5 Algorithm

**Each capture is all or nothing on its own.** One capture's failure cancels that capture only: none of its
operations is applied and its matched text is not stripped, so its tags stay visible. The message's other captures
still apply, in order, and strip their text (step 4). For one message, with the captures of its source in capture
order (§6.6):

1. **Match.** For every capture whose `when` is truthy, find all non-overlapping matches in the text, with ECMAScript
   global matching (after an empty match, advance one code point with `u`, one code unit without). Every `when` reads
   the state that §6.4 names, before any capture of the message applies. All captures read the same text: one
   capture's `strip` never hides text from another. A capture whose `when` is false finds nothing, applies nothing
   and strips nothing. A capture whose matching exceeds its time budget (MORS Preset §10.4) or cannot run **fails**
   (`timeout`, `regex_error`).
2. **Apply, one capture at a time.** Start a working copy of the state that §6.4 names. For each capture in capture
   order that has not failed, take its **applying matches**: all of them (`matches: "all"`), the first, or the last.
   Resolve (§6.3) and apply (§5.2), with the message's base (§5.4), the operations of the applying matches, in text
   order, each match's operations in listed order, to a copy of the working copy. When every operation applies (an
   operation skipped for a lock, §5.2 step 2, counts as applied), the copy becomes the working copy and the capture
   **applied**: its resolved operations, in that order, form its **capture record** in the commit's `captures`
   (§7.1), an operation skipped for a lock included. A capture that applied with no operation (its `when` was false,
   or it matched nothing, so its applying matches resolve to no operation) gets no record. When an operation fails,
   the copy is discarded and the capture **fails**, at that operation. Each later capture starts from the working copy
   as it stands, without any write of a capture that failed.
3. **Errors.** For each capture that failed, in capture order, the commit lists a record in `capture_errors` (§7.1)
   and the engine reports one `capture.error`, both with `capture` (its id), `match` (the 0-based index of the failing
   match among all of that capture's matches) and `op` (the 0-based index of the operation in the capture's `ops`;
   both absent for a matching failure), `reason`, and for a lorebook's capture `binding` (its book's binding id, MORS
   Lore §6.5). `reason` is one of the failure reasons of §3.4 and §5.2 (`not_text`, `not_numeric`, `not_bool`,
   `not_a_list`, `not_a_map`, `not_in_enum`, `not_keyed`, `unknown_key`, `key_collision`, `size`, `path`), or
   `json`, `patch`, `timeout`, `regex_error`. The user sees the failed capture's tags, can fix the text and reprocess
   (§10.1).
4. **Strip.** Remove from the text the matched text of every match, applying or not, of every capture that applied
   and has `strip: true` (the union of their ranges), except any such range that overlaps the range of a match of a
   capture that failed, by as little as one code unit; such a range is left out whole before the union is taken, so a
   failed capture's matched text stays whole while the other ranges are still removed. Then tidy as MORS Preset §9.4 step 4 says.
5. The host stores the result (MORS Preset: `stored` transforms, its §9.4 step 5).

Positions and ranges are counted in UTF-16 code units of the text, start inclusive, end exclusive; two ranges overlap
when they share a code unit. Values that must change together belong in one capture: its operations apply all or
nothing, when it is made and when it is replayed (§8.1).

### 6.6 Captures of several documents

The captures of one source are those of every bound document that holds captures of that source (the preset and
lorebooks, §15), in owner order (§4.1), each document's in document order: the **capture order**. §6.5 runs over all
of them at once, and the same rule holds for each capture whatever document holds it: one document's failed capture
cancels nothing of another's, and a later document's captures start from the working copy that the earlier ones left.
The records of the captures that applied form one list, the commit's `captures`, in capture order: the preset's
first, then each lorebook's, a lorebook's record carrying its book's binding id (MORS Lore §6.5) as `binding` (§7.1).
A capture's operations are applied by its document's writer (§4.3).

## 7. Commits

### 7.1 Parts

```ts
type Commit = {
  seeds?: Op[];                        // greeting: the card's seeds for this greeting (§9.2)
  lore?: LorePart[];                   // assistant: the effects of admitted lore entries (§15.2)
  template?: Op[];                     // assistant: template writes, one `set` per write that did not fail (§7.2)
  picks?: { [key: string]: unknown };  // assistant: the picks it staged (MORS Preset §7.7)
  captures?: CaptureRecord[];          // the captures that applied (§6.5), in capture order (§6.6)
  capture_errors?: CaptureError[];     // the captures that failed (§6.5 step 3), in capture order
  fallbacks?: Op[];                    // greeting and assistant: recorded fallbacks of verdicts (§3.6)
  agents?: AgentPart[];                // assistant: agent parts (§15.3)
};
type LorePart = { ref: { binding: string; entry: string }; ops: Op[] };
type CaptureRecord = { capture: Id; binding?: string; ops: Op[] };   // `binding`: a lorebook's capture only
type CaptureError = { capture: Id; binding?: string; match?: number; op?: number; reason: string };
type AgentPart = { agent: Id; phase?: Id; seed?: true; ops: Op[] };   // `phase`: as MORS Agents names it; `seed`: §5.4
type ManualCommit = { ops: Op[]; scope?: "message" | "swipe";     // `scope` (§10.2): absent means "swipe"
                      picks?: { [key: string]: unknown } };         // `picks`: a fold's only (§10.3)
type StartCommit = { base?: State; seeds?: Op[]; manual?: ManualCommit[] };   // the chat's start (§9, §12.3)
```

An absent member is an empty part: an absent `captures` is `[]`, and `capture_errors` is absent when no capture
failed. Together, `captures` and `capture_errors` are the message's **capture part**, recorded **per capture**: one
record for each capture that applied with operations (§6.5 step 2), holding its resolved operations in the order they
were applied, and one item of `capture_errors` for each capture that failed. `binding` is present exactly for a
lorebook's capture (§6.6). A MORS Preset 0.1 commit (revision 15) `{template, picks, captures, capture_errors}` is a
State commit; there is no `null` capture part and no single `capture_error`.

The lore part holds one item for each admitted entry that staged at least one operation (an operation that a lock
skipped counts, §7.2), and no other: an entry without effects, one whose effects are disabled at bind (§4.3) and one
whose effects failed (§5.3) have no item, and no item has empty `ops`. Each greeting swipe, user message and accepted
reply has a commit, which is empty when nothing wrote: a user message on which no capture applied has the empty commit
`{}`. A generation that fails or is stopped commits nothing (§7.2).

| Where | Parts, in replay order | Made when |
|---|---|---|
| the chat's start | `base` (an import only, §12.3), then the start `seeds` | the chat is created (an import: when it is imported) |
| a greeting swipe | `seeds`, `captures`, then `fallbacks` | the swipe is created |
| a user message | `captures` | the host accepts the message |
| an assistant message (one swipe) | `lore`, `template` with `picks`, `captures`, `fallbacks`, then `agents` in the order they were made | the reply is accepted; each agent part when its agent finishes |
| any message, and the chat's start | then its manual commits: those of scope `message`, then the active swipe's, each in the order made (§10.2) | when the user makes them |

Other messages (a system or narrator message) have manual commits only. §8.1 places the chat's start-state manual
commits after the commits of the greetings that open the chat. An agent part made again for the same agent and phase, by a continue or a
re-run (MORS Agents, in preparation), takes the place of the part it replaces: it keeps that part's position in
`agents`, which otherwise lists agent parts in the order they were made.

### 7.2 Making a commit

A host makes each part when the table says and attaches it to its message (to its swipe). A part made later, an agent
part or a manual commit, is attached to the message and swipe it belongs to, even when another swipe or message is
active by then. Operations are recorded resolved and **as requested**: constraints are applied whenever an operation
is applied (§8.1), not stored, so a recorded `add` stays an `add` and replays correctly when an earlier commit
changes. A template write is recorded as one `set` of the value the block computed, never of the value conformed to
the declaration: conforming happens each time the operation is applied. A template write that fails when it is made
is not recorded (§5.3). Locks are checked the same way: an operation that a lock skipped is recorded like any other (a
capture's, in its capture record), and on replay it is skipped exactly when a lock stops it at that point of the history
(§10.4).
When a generation fails, is stopped, or is `quiet` or `impersonate`, its staged lore part, template writes and picks
are discarded and nothing is committed (MORS Preset §9.3).

### 7.3 Replacing a part

A host action that makes part of a commit again says which parts it replaces; the parts still replay in the order of
§7.1. Reprocess and rebuild replace the capture part whole, `captures` and `capture_errors` together (§10.1, §9.4). A
**continue** replaces the lore part and the capture part, and the agent parts of the agents that run again for it: as MORS Agents (in preparation) defines, an
agent whose trigger includes `continue` (it does by default) runs again, and its new part takes the place of the
target's part for that agent and phase, at that part's position in `agents` (§7.1); an agent whose trigger leaves
`continue` out keeps its part. Everything else of the target's commit stays: its template part and picks, to which
the continue appends its own (MORS Preset §9.4), its recorded fallbacks, the other agent parts and its manual
commits (§15.1).

## 8. History and levels

### 8.1 The state for a history

The state for a history `H = m1 … mn`, with the documents bound now, is:

1. the **initial values**: for every bound owner, each chat variable's default (§9.1); or, where an import recorded
   one (§12.3), the chat start's `base`, normalised against the current declarations (§11.3); and an empty pick map
   and no locks (the base's picks and locks, with a base);
2. the chat's start `seeds`;
3. the commits of the **opening greetings**, the greetings `m1 … mk` that start the path, up to its first message
   that is not a greeting (one greeting in a solo chat, one per member that greets in a group chat; none when `m1` is
   not a greeting): for each in path order, the commit of its active swipe, in the part order of §7.1;
4. the chat's start-state manual commits, in the order made;
5. the opening greetings' manual commits, in path order; then, for every following message in path order, its commit
   (the active swipe's, for messages with swipes), in the part order of §7.1, then its manual commits, in the order
   of §10.2.

So answers given before the chat (start-state manual commits) come after the seeds of every opening greeting, and
switching a greeting swipe keeps them. A greeting later in the path, after a message that is not one, replays in
step 5 like any other message. A Preset 0.1 greeting has no commit, so for Preset 0.1 chats this order is MORS
Preset §9.6's.

Every operation is applied as §5.2 says: by the writer of its part (the preset for the template part, the lorebook of
the binding for a lore part, for a capture record the preset or, when the record has a `binding`, the lorebook of that
binding, the agent for an agent part, the host for `fallbacks`, the card for seeds, the user for manual commits), with
the base of its commit (§5.4), under the current declarations, after the owner's migrations (§11.2).
A message that the host excludes from the prompt but keeps on the path keeps its commit; only messages off the path
lose theirs. A fork's path is the source path up to the fork point, with the commits of its messages, so a fork
starts from the state at the fork point.

**Operations that no longer apply.** An operation that fails on replay (the declarations changed, the history was
edited) is skipped and reported as `state.replay`, which carries the message's id (none for the chat's start) and a
`path` to the operation in the host's record. Template operations, the operations of an agent part, recorded fallbacks and seeds are skipped
one by one; the operations of one capture record, one lore entry and a manual commit are skipped whole (the
path names the first operation that does not apply, such as `…/captures/<i>/ops/<j>` for operation j of capture
record i). So each capture record replays as its capture applied, all or nothing on its own: the other records of the
message still apply, in order, and a declaration change never splits one capture's operations. An operation that a
lock skips (§5.2 step 2) has not failed and does not skip its record. An operation on a namespace that no bound owner
holds is skipped without a diagnostic (§4.4) and does not skip its record either. An operation that a migration drops is reported as `state.migrate`, not `state.replay`
(§11.2). Within one run, each state the run derives reports its own skips (MORS Preset §9.6).

### 8.2 Levels

- **S0, no state.** Every read gives the variable's default, conformed with no base (as written, when that fails),
  also inside an assembly. Writes, picks, effects, seeds, capture operations, recorded fallbacks and manual commits
  (locks included) are ignored with `state.unsupported`, once per item that tried: per block and per capture, as MORS
  Preset §9.6 counts them (a capture tries when its pattern matches, even if it resolves to no operation; one that
  does not match does not try), and likewise per lore entry, per seed part, per fallbacks part and per manual commit;
  captures still match and strip, except a capture whose matching fails (`timeout`, `regex_error`), which strips
  nothing and reports `capture.error` (MORS Preset §9.6); `pick` draws on every call. A message's commit is MORS
  Preset §9.6's empty commit, `{template: [], picks: {}, captures: []}`, with `capture_errors` when a capture's
  matching failed.
- **S1, chat state.** State persists across turns, but the engine does not guarantee §8.1 after swipes,
  regenerations, deletions, edits or forks: writes from discarded replies may remain. An engine at S1 MUST say so.
- **S2, history-correct state.** For every history the user can reach (choosing a swipe, regenerating, deleting,
  forking, continuing, editing, reprocessing, rebuilding, changing a document), the snapshot used next equals §8.1. How
  is up
  to the engine: checkpoints per message, replaying commits, or recomputing.
- **S2 within window N**, for an engine that keeps §8.1 only near the end of the path (N an integer ≥ 1). Let `w`
  be the N-th assistant message from the end of the current path, greetings not counted (the path's first message
  when it holds fewer). For every history that keeps the path before `w` as it is and that the user reaches by acting
  on `w` and the messages after it (choosing a swipe, regenerating, continuing, reprocessing, editing, deleting,
  making manual commits), the snapshot used next equals §8.1. For other changes (a message before `w`, a fork before
  `w`, a rebuild, a document changed) it guarantees only what S1 does. An engine at this level MUST name N.

A level covers every namespace of a chat. A host says how a document names the lowest level it supports (MORS
Preset `requires.state`; MORS Lore 0.2 `book.state.level`); an engine below it runs the document and reports
`state.level`. The level is `"S0"`, `"S1"` or `"S2"`, or, for a document that a window is enough for, the object
`{ "level": "S2", "window": N }` (N an integer ≥ 1): history-correct state for the last N assistant replies. An
engine at S2 meets every requirement; an engine at S2 within window M meets `{ "level": "S2", "window": N }` when
M ≥ N, and S1 and S0; for a document that names plain `"S2"`, or a larger window, such an engine reports
`state.level`. A library that is history-correct for whatever history it is given, but not yet wired into a
product's chats, may say "S2, library only" (MORS Preset §9.6).

An engine claims "MORS State 0.1" with its level and the host parts it implements, for example "MORS State 0.1:
S2; Preset host; Lore 0.2 host (conditions, effects)" or "MORS State 0.1: S2 within window 20; Preset host".

## 9. Initial values

### 9.1 Defaults

A chat variable's initial value is its `default` conformed with no base, or the default as written when that fails
(§3.2). An owner bound in the middle of a chat starts from its defaults (§4.4).

### 9.2 Card seeds

A character card may carry **seeds**: starting values for variables that a preset, a lorebook or an agent declares.
MORS does not own the card format; State fixes the object and where a card carries it:

```ts
type CardSeeds = {
  seeds?: Seed[];                            // for every chat with this card
  greetings?: { [index: string]: Seed[] };   // per greeting: "0" is the card's first message, "1", "2"… its
                                             // alternate greetings in order (as MORS Lore `greetings` counts them)
};
type Seed = { var: Path; value: unknown };   // a literal path (§5.1) and a JSON value; applied as a `set`
```

A card carries `CardSeeds` as its extension `mors_state` (in a Character Card V2 or V3 file,
`data.extensions.mors_state`). When a chat is created, the host records the card's `seeds` as the chat's start
seeds, one `set` per seed, in order. When it creates a greeting swipe for greeting `i`, it records `greetings["i"]`
as that swipe's seed part. Seeds are then operations like any other: conformed when applied, skipped with
`state.replay` where they do not apply, and waiting in the record while no bound owner holds their namespace (§4.4).
Editing the card later does not change the seeds a chat recorded; a rebuild records them again (§9.4).

```json
{ "seeds": [ { "var": "chat.clock", "value": "Day 1 · 05:40" } ],
  "greetings": { "1": [ { "var": "chat.tension", "value": 5 }, { "var": "chat.odile_trust", "value": "wary" } ] } }
```

**Group chats (a provisional 0.1 rule).** In a group chat the chat's start seeds are the `seeds` of every member's
card, in the group's member order, one `set` per seed. When two cards seed the same path (§5.1), the first member's
seed is kept and the later one is not recorded; within one card, seeds keep their listed order, as above. Greeting seeds stay with their greeting: each member's greeting swipe
records the `greetings` of that member's card, and the opening greetings replay in path order (§8.1 step 3), a later
one overwriting an earlier one as any later message does. This rule is provisional: it is to be replaced by a more
deliberate one (S-Q17).

### 9.3 The greeting commit

Each greeting swipe has its own commit: its seed part, then its capture part, made by the captures with `source:
"greeting"` over its text (§6.4), then its recorded fallbacks (§3.6). Switching the greeting swipe switches the
commit (§8.1). A chat that does not open with a greeting has no greeting commit; a group chat that opens with one
greeting per member that greets has one greeting commit for each, replayed in path order (§8.1 step 3).

### 9.4 Rebuild from history

An engine at S2 SHOULD offer a **rebuild** action for chats that already have messages. Rebuilding the current path:

1. removes the chat start's `base` (an import's, §12.3) and records the start seeds again from the current card (in a
   group chat, from the members' current cards, §9.2);
2. for each message of the path, in order, with the state derived so far: for a greeting, records its seed part again
   from the current card (of its member, in a group chat); then runs all the captures of the message's source (§6.5
   steps 1–3) over its raw text, when the host kept it, else its stored text, against the message's baseline and its
   parts before the capture part (§6.4), and replaces the capture part whole with the result: the records of the
   captures that applied in `captures`, and the captures that failed in `capture_errors`.

The other parts and every manual commit are kept. Each capture that fails is reported (`capture.error`) and the
rebuild goes on. Nothing is stripped and no text changes. Only the active swipes of the path are rebuilt. An engine
SHOULD offer a rebuild when a document that holds captures is attached to a chat that has messages, and when an
owner's `state_version` changes (§11.4). A trace records it (§17.3). Hosts SHOULD keep the raw text of messages that
captures ran on, so that a rebuild sees the tags.

### 9.5 The layers, in order

The initial values (or an import's base) → the card's seeds → the greeting commits of the opening greetings' active
swipes, in path order → answers given before the chat (start-state manual commits) → the opening greetings' own
manual commits → the story.

## 10. Edits and reprocessing

### 10.1 Edits and reprocess

Editing a message's text **does not change its commit**, except through its re-read captures (below; MORS Preset
§9.7). An engine at S2 MUST offer an explicit
**reprocess** action on every assistant message (MORS Preset §9.7), and on every user message and greeting swipe when
the bound documents hold captures with `source` `user` or `greeting`. Reprocess runs the captures of the message's
source (§6.5 steps 1–3) over the message's current stored text, against its baseline and its parts before the capture
part (assistant: lore, template, picks; greeting: seeds), and replaces the whole capture part with the result: it
recomputes every capture, so the new `captures` holds the records of the captures that apply now and the new
`capture_errors` lists the captures that fail now (absent when none does), each reported with `capture.error`. No text is stripped and the message
text does not change, so the text of a capture that fails stays where the user can fix it and reprocess again. At S0
the capture part is empty.

**Re-reading on edit.** A capture of the message's source whose `strip` is `false` keeps its tags in the stored text,
so editing a tag is the user saying what the value is. Such a capture is a **re-read capture** unless its `on_edit`
is `false`. When the user edits the stored text of a message's active swipe, an engine at S2 runs the message's
re-read captures (§6.5 steps 1–3) over the edited text, against the message's baseline and its parts before the
capture part, as reprocess does, and replaces only their entries in the capture part: each re-read capture's record
and its item of `capture_errors` are removed, and its new record or item takes its place in capture order. The
records of the other captures and every other part are kept, so an update that an agent wrote stays until the user
reprocesses, which recomputes every capture. A re-read capture that fails is reported (`capture.error`), and its tags
stay where the user can fix them. Re-reading strips nothing and changes no text; an edit that changes no re-read
capture's result leaves the commit as it was.

### 10.2 Manual commits

A host MAY let users change chat variables directly. Each change is a **manual commit**: resolved operations, all or
nothing, on declared chat variables of bound owners, not limited by `writers`. Its operations are conformed with no
base. When one fails, the whole manual commit is refused with `state.manual_refused` (warning, `data.op` and
`data.reason`). A manual commit is attached to the message that was last when it was made, whatever its role, with a
**scope**: `message`, so that it holds whichever swipe of the message is active, or `swipe`, so that it belongs to the swipe
that was active (an absent `scope` means `swipe`). With an empty history it is attached to the chat's start, without
a scope. A message's manual commits replay after its commit: those of scope `message` in the order made, then the
active swipe's in the order made, so a change made for one swipe wins on it. When a message without swipes gets its
first alternative, its manual commits of scope `swipe` stay with its first version, now swipe 0, and those of scope
`message` stay with the message. A host SHOULD let the user choose the scope of their changes and SHOULD default to
`message`: a correction that disappears when the user swipes looks like a bug, while one of scope `message` still
goes when the user rewinds to before it, because it belongs to its message.
A host MAY attach a manual commit made before the
user's first message to the chat's start instead, for answers to questions asked before the chat, so that a change of
greeting swipe keeps it (§8.1). Switching a lock on or off is a manual commit too (§10.4). A host SHOULD NOT offer
direct changes or a lock for a variable whose `display.editable` is `false`.

### 10.3 Deleting messages

Deleting the last messages of the path **rolls their state back**: they leave the path with their commits (§8.1).
Deleting a message that is not the last **folds** its commit into the message before it, so the story keeps its
state. Precisely, for each run of consecutive deleted messages `mi … mj` that a kept message `mj+1` follows:

1. Let `T` be the state, before the deletion, for the history that ends with `mj` (its manual commits included): the
   baseline of `mj+1`.
2. Let `U` be the state, after the deletion, for the history that ends with `mi-1`, or for the empty history (§8.1
   steps 1, 2 and 4) when `mi` is the first message.
3. The **fold** is one manual commit of scope `swipe`, appended to the manual commits of the active swipe of
   `mi-1`, or to the chat start's manual commits when `mi` is the first message. Its `ops` are: for each chat variable of a bound owner, in
   owner order and then declaration order, whose stored value in `T` differs from its value in `U` (JSON equality),
   one `set` to its value in `T` (an `unset` when that is `null`); then a `lock` or an `unlock` for each variable
   whose lock differs, in the order that `locked` uses (§12.1); then, as recorded and in replay order, the operations
   of the deleted messages' active swipes on namespaces that no bound owner holds (§4.4), which keep waiting for
   their owner. Its `picks` are the entries of `T`'s pick map that `U`'s lacks or holds with another value.

A run that a kept greeting follows lies among the opening greetings (§8.1 step 3), whose commits all replay before
the chat start's manual commits. Its fold is made the same way from the deleted greetings' commits alone, with `T`
the state before the deletion after §8.1 step 3 and `U` the state after the deletion after §8.1 step 3; it goes
**first** among the chat start's manual commits; and the manual commits of the deleted greetings move, in order, to the end of the manual commits of the
greeting before the run, or of the chat's start when the run begins the path.

Applied to `U`, the fold gives `T` for every bound owner: its values already conform, conforming is idempotent
(§3.4), a manual commit is applied with no base and is not stopped by locks (§10.4), and a fold's `picks` join the
pick map, replacing entries of the same key. So the state of every kept message after the run, and the head, are the
same as before the deletion. Only the active swipe of a deleted message is folded; its other swipes are deleted with
it. A fold belongs to the swipe of `mi-1` it is attached to, so choosing another swipe there leaves it behind, as
any manual commit. When the deleted messages include the last one, the run that ends the path rolls back and every
earlier run folds.

### 10.4 Locks

A **lock** keeps a value the user corrected from being undone by the story. The user switches it on and off, and
while it holds, the story's writers (§2: templates, captures of every document, lore effects, agent parts and recorded
fallbacks) leave the locked value alone. A lock names a **lock path**: a variable (`chat.odile_trust`), or a key path
into maps under it (`state.tracker.notes["n7"]`, `chat.cast["aqua"].mood`), each key segment normalised as §5.2 step 1
normalises it. A key path steps only through types that are `map` or `any`. An item of a list has no path, so a list
is locked whole: records that a user should be able to pin one by one belong in a map, keyed by an id.

A lock stops an operation of the story's writers (§5.2 steps 2 and 5) when:

- the operation's path is the lock path, or lies under it; or
- the lock path lies under the operation's path, and the operation would change the value there: the value itself, or
  whether the key is present at all.

An operation above a lock that leaves the locked value as it was applies. A `merge` that adds `notes["n8"]` is not
stopped by a lock on `notes["n7"]`; a `set` of the whole map that drops or changes `n7`, or a `delete` of the key
`n7`, is. A lock on a key that is absent holds the absence: the story's writers cannot create it.

A stopped operation is skipped, with `state.locked` when it is made. A skipped operation is not a failure: the rest of
its capture, lore entry or agent part applies. Manual commits (folds included) still write a locked path, and so do
seeds, which set the chat up from the card (§9.2) and replay before the chat's manual commits (§8.1).

Switching a lock is a manual operation, `{"op": "lock", "var": …}` or `{"op": "unlock", "var": …}`, recorded in a
manual commit attached as §10.2 says, so locks follow swipes, branches and edits like every other change. Each lock
path is switched on its own: unlocking a variable leaves the locks on key paths under it, and the other way round. A
state carries the set of lock paths (`locked`, §12.1). A lock switched on a message holds from its manual commit on:
the message's own parts replay before its manual commits (§7.1), also after a continue or a reprocess, so a
correction meant to win on that message is made as a manual change of the value. Migrations move or change operations
and keep their writers (§11.2), so a lock stops a migrated operation as it would have stopped the original;
normalising a snapshot (§11.3) is not a write, and a lock does not stop it.

**Showing locks.** A lock that the user forgot looks like a story that stopped updating. A host that shows a locked
value, or lets the user change it, SHOULD show its lock next to it, and SHOULD let the user see when a lock stopped
a write (`state.locked`), for example as a note on the message. A lock follows the scope of the manual commit that
switched it (§10.2).

```json
{ "ops": [ { "op": "set", "var": "chat.odile_trust", "value": "friendly" },
           { "op": "lock", "var": "chat.odile_trust" } ] }
{ "ops": [ { "op": "set", "var": "state.tracker.notes[\"n7\"].text", "value": "Maren suspects someone took the key." },
           { "op": "lock", "var": "state.tracker.notes[\"n7\"]" } ] }
```

## 11. Versions and migrations

### 11.1 Migrations

A declaring document may list **migrations**, small declarative changes from earlier versions of its declarations:

```ts
type Migration = {
  version: string;                         // the state_version that introduced it (informative)
  op: "rename" | "drop" | "map";
  var: Id;                                 // a variable name in this document's namespace
  to?: Id;                                 // rename: the new name
  values?: { [old: string]: unknown };     // map: an old text value and its new value
};
```

Static checks (`migration`): `rename` names a `var` that is not declared now and a `to` that is; `drop` names a `var`
that is not declared now; `map` names a `var` that is declared now; `to` is given only for `rename`, and `values`, not
empty, only for `map`. A `values` key that is a current `enum` value of the variable is a lint (`state.lint`, check
`migration_value`).

### 11.2 Migrating operations

When an operation on a namespace is applied (§8.1), it first passes through the owner's migrations, in list order:

- `rename`: an operation on variable `var` is moved to variable `to`, its key segments kept;
- `drop`: an operation on variable `var` is removed;
- `map`: in an operation on variable `var` (`set`, `push`, `remove`, `replace`), a `value` or `with` that is a string
  equal to a key of `values` becomes the mapped value; in a list `value`, so does every such string item.

Each operation that a migration moves, removes or changes is reported as `state.migrate` (info, `data.namespace`,
`data.kind`, `data.var`, and for a `rename` `data.to`, §14), once per migration and derived state. The recorded commit
itself never changes. A migrated operation keeps the writer of its part, and a lock applies to it as to any operation of
that writer (§10.4); a `lock` or `unlock` is moved by `rename` and removed by `drop` like the others (a lock on a key path moves or goes
with its variable). A current writer
cannot write an undeclared variable, so `rename` and `drop` only meet operations recorded under an earlier version.

### 11.3 Normalising a snapshot

A state taken without its commits (an imported head, §12.3; the state of an engine that keeps no commits, such as
one at S1) is **normalised** against the current declarations, owner by owner:

1. its migrations, in order: `rename` moves the value of `var` to `to` when `to` has none; `drop` removes `var`;
   `map` changes a string value of `var`, or each such string item of a list value;
2. every declared chat variable with a value is conformed with no base; if that fails (a wrong type, a value outside
   the enum), the variable takes its initial value; a variable without a value takes its initial value;
3. values of variables that are not declared, and their locks, are left out of the normalised state: they are
   unreadable. Locks follow their variables through step 1 (`rename` moves a lock, the key paths under the variable included;
   `drop` removes them).

Normalising never changes the snapshot it reads. An importer records the snapshot as it came, undeclared values
included (§12.3), and normalises it each time it derives a state from it (§8.1 step 1), so values left out in step 3
come back when a later version declares their variables again, and a later migration applies to the snapshot as it
came. Existing values that fit are kept, so new variables get their defaults while the old ones keep their values.
Each variable that step 1 or 2 changed is reported as `state.migrate`, with `data.kind` `rename`, `drop`, `map`,
`normalise` (conformed to another value) or `default` (a value that does not conform, replaced by its initial value),
each time the snapshot is normalised for a derived state. A variable that the snapshot lacks, which takes its initial
value, is not reported, and neither is a `rename` whose `to` already has a value, which moves nothing: the old value
is left out as undeclared (step 3).

### 11.4 Version changes

An engine records with each chat the `state_version` of every owner it last derived the chat's state under (a
`mors.state` document carries it in `owners`). When a bound owner's `state_version` differs from the recorded one,
the engine reports `state.migrate` with `data.kind` `version`, `data.namespace`, `data.from` and `data.to`, derives
the state as §8.1 says (S2) or normalises it (§11.3), and SHOULD offer a rebuild (§9.4). An owner with no recorded
version (bound to the chat for the first time) reports no version change; its version is recorded from then on.

## 12. Snapshot and export: `mors.state` 0.1

### 12.1 The document

```ts
type StateDocument = {
  $schema?: string;                 // the URL of the schema, for editors; engines ignore it
  format: "mors.state";
  version: "0.1";
  owners: Owner[];                  // in owner order (§4.1)
  level: "S0" | "S1" | "S2";        // the level of the engine that wrote it
  window?: number;                  // with level S2: the N of "S2 within window N" (§8.2)
  position: Position;               // the history the head belongs to
  head: State;                      // REQUIRED: the state for that history
  log?: Log;                        // OPTIONAL: the commits that produce it
  producer?: { name: string; version?: string };
  created?: string;                 // RFC 3339 date-time with an offset
  extensions?: { [key: string]: unknown };   // "<vendor>.<name>"; preserved on re-export
};
type Owner = { key: Id; kind: "preset" | "lore" | "agent"; id: string; name?: string; state_version?: string };
type State = {
  chat: { [name: string]: unknown };                         // the preset's namespace; {} without a preset
  picks: { [key: string]: unknown };                         // the pick map (MORS Preset §7.7)
  namespaces?: { [key: string]: { [name: string]: unknown } };   // every other owner's namespace, by key
  locked?: Path[];                  // the lock paths (§10.4); absent: none
};
type Position = {
  messages: number;                 // messages on the path, the greetings and hidden messages included
  last?: { id?: string; swipe?: number; sha256?: string };   // the last message of the path
};
type Log = { start?: StartCommit; messages: LogMessage[] };
type LogMessage = {
  id?: string;
  role: "user" | "assistant" | "system";
  greeting?: boolean;               // default false
  active?: number;                  // the active swipe, 0-based; default 0
  manual?: ManualCommit[];          // the message's manual commits of scope "message" (§10.2)
  swipes: Array<{ commit?: Commit; manual?: ManualCommit[]; sha256?: string } | null>;
};
```

- `owners` lists every owner whose namespace the document holds. `head.chat` belongs to the owner with key `chat`
  (`{}` when there is none); `head.namespaces` has one member for each other owner, by key, and no other. An `id` is
  the document's own identifier: the preset's `id`, the book's `book.id` (else its name), the agent's key.
- `head` holds the stored value of every declared chat variable of every listed owner, verdicts included (§3.6).
  Variables hidden from panels are included (§13). Global values are never in a `mors.state` document.
- `locked` lists each lock path (§5.1; key segments normalised, in bracket form) once, in ascending order of UTF-16
  code units, as RFC 8785 orders member names; it is absent or empty when nothing is locked.
- With `log`, `log.messages` lists every message of the exported path, in order, and their number equals
  `position.messages`. A message without swipes has one entry in `swipes`. A message's manual commits of scope
  `message` are in its `manual`; those of scope `swipe` in the entry of their swipe.
  An entry `null` is a swipe whose commit is
  not exported; the active swipe's entry is never `null`. `head` equals the state that §8.1 derives from the log
  under the writer's declarations.
- A `sha256` is the SHA-256 of the swipe's stored text, UTF-8 encoded, as 64 lowercase hexadecimal digits;
  `position.last.sha256` is that of the last message's active swipe.

A trimmed example, the head of the chat in [`examples/state/`](../../../examples/state/):

```json
{
  "format": "mors.state", "version": "0.1",
  "owners": [
    { "key": "chat", "kind": "preset", "id": "org.mors-rp.examples.ferry-ledger", "state_version": "2" },
    { "key": "reach", "kind": "lore", "id": "org.mors-rp.examples.the-reach", "state_version": "1" }
  ],
  "level": "S2",
  "position": { "messages": 4, "last": { "id": "m3", "swipe": 0 } },
  "head": {
    "chat": { "clock": "Day 1 · 06:40", "tension": 3, "odile_trust": "friendly",
              "wants": { "odile": "to see the open sea" } },
    "picks": {},
    "namespaces": { "reach": { "crossed": true, "heron_revealed": false, "river": "slack", "tolls_paid": 1 } },
    "locked": ["chat.odile_trust"]
  }
}
```

### 12.2 Writing

An engine at S2 writes `head` and MUST write `log`: it holds every commit of the exported path. An engine at S2 within
window N writes `level` `S2` with `window` N, and writes `log` only when it holds every commit of the exported path. An
engine at S1 or S0 writes `head` only. A chat export that carries state carries a `mors.state` document, never global
values.

### 12.3 Reading

An importer compares the document with the chat it imports into: the number of messages (`position.messages`), the
last message's active swipe (`position.last.swipe`), and every `sha256` it can check against the stored texts.

1. **Log.** An importer at S2 uses `log` when it is present, the counts are equal, the last message's active swipe
   matches and every `sha256` given for an active swipe matches. Messages and swipes are aligned by position, and
   the active swipes are the receiving chat's; a `sha256` given for another swipe is not compared. It attaches each commit and manual commit to its
   message and swipe (a swipe the chat does not have is left out, and a swipe whose entry is `null` keeps the commit
   and the manual commits the chat holds for it), records `log.start` as the chat's start, and derives the state
   (§8.1), migrating operations (§11.2).
2. **Head.** Otherwise, or without `log`, it takes `head`: it records `head`, as it came, as the chat start's `base`
   (§7.1), undeclared values and their locks included, without an empty `locked` or `namespaces`, and normalises the
   base against the current declarations each time it derives a state from it (§8.1 step 1, §11.3). So every history
   of the imported chat starts from it; the changes made inside the imported history are not known. The base already
   holds the effect of the chat's start and of the imported messages, so the importer removes the start's seeds and
   manual commits and any commits and manual commits those messages had: each of those messages keeps the empty commit
   `{}`. Values of owners the chat does not bind are kept in the base and become readable when the owner is bound
   (§4.4), and values of variables that their owner no longer declares come back when it declares them again (§11.3).
   An engine at S1 loads the normalised head as its state.
3. A difference in the count, the swipe or a hash is `state.import` (warning, `data.reason` `count`, `swipe` or
   `hash`), and the importer falls back to the head. Each reason found gives its own `state.import` (`swipe` and
   `hash` both, when both differ; `hash` once, however many hashes differ), and after a difference in the count the
   swipe and the hashes are not compared. A document that fails the schema, or whose `head` does not match
   its `owners`, is not imported (`state.import`, `data.reason` `format` or `owners`).

An import, by its log or by its head, records the `state_version` of each owner the document lists in `owners` as the
version the chat's state was last derived under (§11.4; an owner listed without one, `""`). So a bound owner whose
`state_version` differs from the document's reports a version change (`state.migrate` with `data.kind` `version`),
and an older document gives one for each owner it lists at an older version. A document that is not imported records
nothing.

### 12.4 Carrying a `mors.state` document (informative)

A host whose chat files are JSON Lines, with a first line of chat metadata, can carry the document as the metadata
member `mors_state`; one whose messages keep per-swipe extra data can also carry each swipe's
`{commit, manual}` there as `mors_commit`, from which an importer builds the log. Otherwise a sidecar file next to the
chat, named after it with `.mors-state.json` appended, carries the document. MORS Trace 0.3 records states and
commits in the same shapes (§17.3).

## 13. Display hints

```ts
type Display = {
  label?: string;          // a display name; plain text
  hidden?: boolean;        // not on the status panel; default false
  order?: number;          // ascending; then declaration order
  group?: string;          // a group label on the panel
  widget?: "meter" | "number" | "text" | "badge" | "flag" | "list" | "table" | "clock";
  unit?: string;           // shown after a number
  color?: string;          // "#rgb" or "#rrggbb"
  editable?: boolean;      // default true: whether the host offers direct changes and a lock (§10.2, §10.4)
};
```

Display hints are **advisory**: an engine MAY ignore them, and how it renders them is its own choice. They hold no
markup: a `label`, `group` or `unit` is plain text, never HTML or Markdown. `meter` suits a number with `min` and
`max`; `badge` a short text or an enum value; `flag` a boolean; `table` a map or a keyed list; `clock` a text that
holds an in-story time or date. `labels` (§3.3) give the words a panel shows for values.

**"Hidden" is not secret.** A hidden variable is left off the status panel only. It is still in exports and traces,
expressions read it, and a preset may put it in a prompt. Full panel layouts belong to a later Display module.

## 14. Diagnostics

| Code | Level | When | Normative `data` |
|---|---|---|---|
| host invalid code (`preset.invalid`, `lore.invalid`) | error | a static check (§3.5) | `check` |
| `state.lint` | warning | a load-time finding that leaves the declaration valid (§3.5) | `check`: `default`, `unbounded`, `enum_alias`, `migration_value` |
| `logic.parse` | error | a read of a namespace the document may not read (§4.2); a bad first argument of `state_label`, `state_rank` or `state_instructions` (§3.7) | (MORS Logic §10) |
| `logic.type` | warning | a template write that fails (§5.3); a default that does not fit its type (§3.2) | (MORS Logic §10) |
| `capture.error` | error | a capture failed (§6.5 step 3); one per capture that failed | `capture`, `match`, `op`, `reason`; `binding` (a lorebook's capture) |
| `state.locked` | info | a write of the story's writers that a lock stopped (§5.2, §10.4), when it is made | `var`, `writer`; `lock` when the lock path lies under the operation's path |
| `state.name` | info | a key that one of the story's writers reached by a nickname or a prefix, or that stayed new because two or more keys fitted (§5.5), when it is made | `var`, `key`, `by`; `to` (`nickname`, `prefix`); `candidates` (`ambiguous`) |
| `state.unsupported` | warning | an item that tried to write at S0 (§8.2) | — |
| `state.level` | warning | a document needs a higher level than the engine's; S2 within window N counts as S1 (§8.2) | — |
| `state.replay` | warning | an operation that no longer applies (§8.1) | — |
| `state.migrate` | info | a migration or a normalisation changed something (§11.2–§11.4) | `namespace`, `kind`; `var` (except `version`); `to` (`rename`, `version`); `from` (`version` only) |
| `state.namespace_conflict` | error | two owners claim one key (§4.1) | `namespace` |
| `state.missing_dependency` | warning | a dependency or a write target its owner does not provide (§4.2, §4.3) | `namespace`, `var` |
| `state.denied` | warning | a write target whose owner does not allow the writer (§4.3) | `var`, `writer` |
| `state.effect_error` | warning | a lore entry's effects failed and were skipped (§15.2) | `op`, `reason` |
| `state.manual_refused` | warning | a manual commit was refused (§10.2) | `op`, `reason` |
| `state.import` | warning | §12.3 | `reason`: `count`, `swipe`, `hash`, `format`, `owners` |

`kind` of `state.migrate` is one of `rename`, `drop`, `map`, `normalise`, `default`, `version`. `reason` of
`state.effect_error` and `state.manual_refused` is a failure reason of §3.4 or §5.2 (`undeclared` and `denied`
included; `size` also for a host limit, §3.4), and their `op` is the 0-based index of the operation that failed, in
the entry's `effects` or in the manual commit's `ops`. `writer` of `state.locked` and `state.denied` names the writer
as §4.3 does (`preset`, `lore:<key>`, `lore` for a book without a namespace, `agent:<key>`); for `state.locked` it is
`fallback` for a recorded fallback.

`var` is a path (§5.1) or, for a dependency, a variable name:

- for `state.locked`, the path of the skipped operation with its key segments normalised (§5.2 step 1 comes before
  the lock check), each written as a bracket segment: a capture's `chat.debts["Maren"]` under `keys: "lower"` gives
  `chat.debts["maren"]`; `lock`, when present, is the lock path below it, written the same way;
- for `state.name`, the path of the map, written as for `state.locked` (`chat.cast`); `key` is the key as the
  operation gives it, normalised (§3.4 step 7), and `candidates` lists keys in ascending order of UTF-16 code units;
- for `state.migrate`, the path of the variable that the migration or the normalisation changed, without key
  segments; for a `rename`, the old variable, with the new one in `to` (`chat.harbour_time`, `to` `chat.clock`);
- for `state.missing_dependency`, the variable name that a dependency lists, or the path of a write target.

**Ids.** Diagnostics carry the id the host gives them (MORS Preset §14; for a lorebook, §15.2 item 6), and:

- `state.replay` carries the message's id, and none for the chat's start;
- the bind diagnostics (§4.5) carry a namespace key: `state.namespace_conflict` the contested key;
  `state.missing_dependency` the key of the namespace that the dependency or the write target names; `state.denied`
  the key of the target's namespace (the writer is in `data.writer`); `state.migrate`, of every kind and also when
  replay or normalisation reports it, the key of its owner;
- `state.locked`, `state.name` and `state.unsupported` carry the id of the item that made the operation: a block's id, a preset
  capture's id, a lore entry's ref, a lorebook capture's binding id, an agent's key; they carry none for recorded
  fallbacks, seeds and manual commits;
- `state.level` carries a lorebook's binding id, and none for a preset (MORS Preset §14: a finding in `requires`);
- `state.effect_error` carries the entry's ref, and a lorebook capture's `capture.error` the book's binding id, which
  `data.binding` repeats;
- a lorebook's `state.lint` carries the book's binding id; a preset's, the id MORS Preset §14 gives (a variable's
  `name`);
- `state.manual_refused` and `state.import` carry none.

**Paths.** `path` is a JSON pointer to the member that holds the mistake in the host document: `/variables/3/max`,
`/captures/1/ops/0/var`, `/book/state/variables/2/enum`. In particular:

- `state.lint` with check `default`: the default (`/variables/<i>/default`, `/book/state/variables/<i>/default`);
  with check `unbounded`: the variable's declaration (`/variables/<i>`, `/book/state/variables/<i>`); with check
  `enum_alias`: the alias (`/variables/<i>/aliases/<alias>`); with check `migration_value`: the `values` key
  (`/migrations/<i>/values/<key>`), each inside `book.state` for a lorebook (keys escaped as RFC 6901 says);
- `state.denied`, and `state.missing_dependency` for a write target: the operation that writes the target
  (`/captures/<i>/ops/<j>`, `/book/state/captures/<i>/ops/<j>`, `/entries/<i>/effects/<j>`; for a template write, the
  block's content, as MORS Preset §14 points at it);
- `state.missing_dependency` for a dependency: the dependency (`/uses/<i>`, `/book/state/uses/<i>`), or, for a listed
  variable that its owner does not declare, that item of its `variables` (`/book/state/uses/<i>/variables/<j>`);
- `state.namespace_conflict`: the member of the refused document that claims the key (a book's
  `/book/state/namespace`);
- `state.effect_error`: the operation that failed (`/entries/<i>/effects/<j>`);
- a lorebook capture's `capture.error`: the pointer MORS Preset §14 gives a preset capture's, inside `book.state`
  (`/book/state/captures/<i>/ops/<j>` for a failed operation, the capture's `pattern` for a matching failure);
- `state.replay`: the operation in the host's record (§8.1).

A diagnostic that points at no mistake in a document has no `path`: `state.locked`, `state.name`, `state.unsupported`,
`state.level`, `state.migrate`, `state.manual_refused` and `state.import`.

Load diagnostics are reported once when a document is loaded; bind diagnostics once per bind (§4.5); the others when
they occur. Conformance compares the members listed as normative here and no others.

## 15. Hosts

A host module embeds MORS State as a host of MORS Logic embeds the language (MORS Logic §11). It MUST define:

1. which of its documents **declare** state, where the declaration members sit (`state_version`, `variables`,
   `captures`, `uses`, `migrations`), and the key each one owns (§4.1);
2. its **writers**: which of its items write state, which commit part each fills (§7.1), when the part is made, and
   what is discarded when a generation fails;
3. which of its expressions **read** state, through which roots (§4.2), and which state each reads: a snapshot, or a
   working state with staged writes; State's host functions (§3.7) are available to all of them;
4. for each capture **source** its documents hold, the messages it runs on and its text (§6.4);
5. how its **messages** and generation types map onto §7.1: which messages are greetings, user and assistant
   messages, and what a regenerate, a swipe or a continue replaces (§7.3);
6. the **id** each diagnostic of this module carries in its documents, and the code of its static checks (§3.5,
   §14).

### 15.1 MORS Preset 0.1, the reference host

1. **Declarations.** The preset owns `chat`. The declaration members sit at the top level: `variables` (State
   variables; the Preset schema keeps `scope` required), `captures`, and the new `state_version`, `uses` and
   `migrations`.
2. **Writers.** Templates: `#set chat.<name>…`, and `#set state.<key>.<name>…` where §4.3 allows it, staged (MORS
   Preset §9.3) into the template part; `pick` into the picks (MORS Preset §7.7); captures of every source. A failed,
   stopped, `quiet` or `impersonate` generation discards the staged lore part, template writes and picks (MORS Preset
   §9.3).
3. **Reads.** Every expression of MORS Preset §7.8's table that may read `chat` may also read `state`, as §4.2 allows.
   Block `when` reads the snapshot (MORS Preset §8.1 step 2) and never staged writes. Block content reads the working
   state: the snapshot, then the lore part staged after lore activation (MORS Preset §8.1 step 3), then the template
   writes staged so far. Capture `when` reads the state of §6.4. Transforms read the state for the history that ends
   at their message (MORS Preset §10.3).
4. **Capture sources.** `reply`: the reply text of MORS Preset §9.4 (prefill and continue rules included). `user`:
   the user message as sent; then the host runs `stored` transforms on the stripped text (MORS Preset §10.1).
   `greeting`: the greeting swipe's text after name substitution, when the swipe is created.
5. **Messages.** A greeting is a history message of kind greeting (the card's first message or one of its alternate
   greetings). A regenerate or a swipe makes a new swipe with its own commit. A **continue** keeps the target's
   template part and picks and appends its own (MORS Preset §9.4), replaces the target's lore part with its own (as
   MORS Lore §6.4 replaces the activation history), re-runs the captures and replaces the capture part, keeps the
   target's recorded fallbacks, and replaces the agent parts of the agents that run again for it (§7.3). Its lore
   conditions read MORS Preset §8.2's snapshot; its block content reads, in this order, the target's baseline, the
   continue's lore part, the target's template part and picks, the target's manual commits and then its own staged
   writes, which is the replay order of §7.1 and §8.1. Its template writes themselves meet locks where they replay,
   in the target's template part before the target's manual commits (§7.1): a lock switched on in those manual
   commits does not skip them, and no `state.locked` is reported for them (§10.4).
6. **Diagnostics.** Static checks are `preset.invalid` with State's check names; ids as MORS Preset §14 gives them.

What stays in MORS Preset §9: the `turn` and `global` scopes (§9.1); staging, picks, generation types and stopped
replies (§9.3); the reply text, prefills and the continue (§9.4); the `when` roots and step 5 of the capture algorithm.
What moves to State: declarations (§9.2 → §3), the operations and steps 1–4 of the capture algorithm (§9.4 → §5, §6),
the commit (§9.5 → §7), levels and replay (§9.6 → §8), edits and reprocessing (§9.7 → §10). Preset §9 keeps its
subsection numbers, each pointing here, as MORS Preset §7 points to MORS Logic.

### 15.2 MORS Lore 0.2

1. **Declarations.** A lorebook declares state in `book.state`: `namespace` (required when it declares variables),
   `level` (the lowest state level it supports), `state_version`, `variables`, `captures`, `uses`, `migrations`.
2. **Writers.** An entry's `effects` is a list of operations in resolved form (§5.1; never `lock` or `unlock`), with
   JSON values as written, on the book's namespace or on variables that allow the book (§4.3). When an entry is
   **admitted** (MORS Lore §6 step 8; an entry later dropped at placement included, the same set as the activation
   history of MORS Lore §6.4), its effects are staged into the generation's **lore part**: admitted entries in binding
   order (rank, then binding id), then by entry id in code point order (as MORS Lore §6 orders ids); each entry's
   effects in listed order, conformed with the message's base (§5.4); all or nothing per entry (`state.effect_error`
   when one fails). An entry that stages no operation has no item in the lore part (§7.1). Staged effects are visible
   to the assembly's templates (MORS Preset: block content) but not to lore activation in the same generation, nor to
   block `when`. They are committed with the reply as its lore part and discarded with it. The book's **captures**
   write as the writer `lore:<key>` (`lore` for a book without a namespace) and join the capture order after the
   preset's, books in owner order (§6.6); each applies or fails on its own (§6.5), and each that applied is a capture
   record in the commit's `captures` with the book's binding id as `binding` (§7.1).
3. **Reads.** Three conditions, MORS Logic expressions: `activation.when` on an entry, `book.when` on the book, and
   `when` on a group, declared in a new top-level list `groups: [{name, when}]`. They may read `chat` and
   `state.<key>` (own and `uses`, §4.2), `global`, and `history.count`, `history.user_count` and
   `history.assistant_count` (the message count of MORS Lore §6's input, and its user and assistant messages), and
   call the host function `activations(entry)`: the number of generations on the path whose activation history (MORS
   Lore §6.4) contains `entry`, a string literal naming an entry of the same book. No random functions, no `turn`, no
   message text. Each condition is evaluated at most once per run, on the snapshot the assembly starts from (MORS
   Preset §8.1 step 2; §8.2 for a continue), before any write of the turn. A capture's `when` may read the same
   roots, `activations()` excepted, on the state that §6.4 names.
   **Eligibility.** An entry whose book's `when`, own `activation.when`, or a group's `when` is falsy stops at
   eligibility with the new reason `state_condition`, on every route: triggered, `always`, sticky, evidence and
   requests. A group's condition counts for every member of the group in its scope (MORS Lore §6.6); when several
   books of a namespace give `when` for one group, all must hold. In MORS Lore §6.9's step-3 rows, `state_condition`
   comes after `unsupported_condition` and before `manual_not_requested`.
   **Without State.** An engine that does not implement State treats a condition as one it does not implement (MORS
   Lore §4.2): the entry is suppressed (`unsupported_condition`, `lore.unsupported` with feature `when`). It does not
   follow effects and reports `lore.unsupported` with feature `effects` without suppressing the entry, and it does
   not run the book's captures (`lore.unsupported` with feature `captures`). A book whose namespace is refused (§4.1)
   runs the same way.
4. **Capture sources.** `reply`, `user` and `greeting`, on the messages and texts that the host of replies gives
   them (§6.4, §15.1 item 4).
5. **Messages.** Lore runs once per generation. A continue replaces the target's lore part (§15.1).
6. **Diagnostics.** Static checks are `lore.invalid` with State's check names; a condition with a load error is
   `logic.parse` and makes its entry invalid (`book.when` and a group's `when`: every entry they cover); a capture
   that fails a static check is disabled (§3.5). `state.effect_error`, and the `state.locked` and `state.unsupported`
   of an entry's effects, carry the entry's ref; a book capture's `capture.error` (which repeats it in
   `data.binding`), `state.locked` and `state.unsupported` carry the book's binding id, and so does the book's
   `state.level` (§14).

```json
{ "id": "heron_truth", "content": "The heron on the bow is carved from the door of the old toll house.",
  "activation": { "mode": "triggered", "triggers": [ { "type": "keyword", "keys": ["heron"] } ],
                  "when": "state_rank('chat.odile_trust', chat.odile_trust) >= 2" },
  "effects": [ { "op": "set", "var": "state.reach.heron_revealed", "value": true } ] }
```

Counting activations needs no stored state: an entry that may fire at most N times has
`when: "activations('<its id>') < N"`. Lore 0.2 also adds `timing.max_activations`, the same limit as a field that an
engine without State can honour (§17.2).

### 15.3 MORS Agents

[MORS Agents 0.1](../../agents/0.1/spec.md) (first draft) is the host for agents. An agent declares State's members in
its `state` (variables, `uses`, `migrations`, `state_version`) and owns the namespace named by its `key` (§4.1). It
defines: the **agent part**: resolved operations an agent makes for a message, attached to that message and swipe
even when they arrive later, one per agent and phase (`phase`), replayed after the capture part and the recorded
fallbacks and before manual commits, operation by operation (§5.3, §8.1), with `seed` on the part of a first run that
sets values from the earlier history (§5.4); everything else a run produces (channels, notes, proposals) is kept
outside State, in the agent's record (MORS Agents §8.3); which agents run again for a continue (§7.3); when an assembly waits for pending agent
parts; and **verdicts** (§3.6): a judge's answer is written to an ordinary typed variable (a `bool`, an `enum`, or a
`number` from 0 to 1 that conditions compare with a threshold), so conditions read it deterministically and replay
never calls a model, with the `fallback` recorded in the commit while judges are off. An agent's output enters state
only through declared operations (decision 0002), and a lock stops it like any writer of the story (§10.4).

## 16. Conformance

The conformance format `mors.state.case` 0.1 is defined in `tests/FORMAT.md`
([decision 0007](../../../decisions/0007-conformance-formats.md)), and its cases are in `tests/state/cases`. In
outline:

- **Inputs**: the declaring documents, inline or by path (the State members of a preset, Lore 0.2 books, agent stubs
  that name their key and writers), card seeds, the engine's level, the documents bound and whether agents are
  enabled, and the chat: its start, and its messages with id, role, kind, swipes, the active swipe, raw and stored
  text, commits and manual commits.
- **Steps**, applied in order: `send` (a user message's text), `reply` (an assistant reply's text, with the template
  writes and admitted lore entries the assembly staged, since assembly is MORS Preset's), `greeting` (a greeting swipe
  created), `select_swipe`, `edit`, `reprocess`, `manual` (locks included), `delete`, `fork`, `rebuild`, `bind`
  (documents or versions changed), `import` (a `mors.state` document) and `export`.
- **Expectations** per step: the commit made (for `delete`, the fold), the state (the whole head, by JSON equality),
  the stored text, the captures (as `mors.preset.case` lists them), the exported document, and diagnostics, compared as
  `tests/FORMAT.md` compares them.

The cases cover: each operation with each constraint; typed resolution, bracket targets, structured values and
`matches`; the three capture sources, captures in lorebooks, and captures that fail on their own beside captures that
apply; replay over swipes, regenerations, deletions (rollback and fold), forks and edits; locks; recorded fallbacks;
the layers of §9; migrations and normalisation; namespaces, dependencies, writers and conflicts; export and import
with and without a log; and, with `mors.lore.case`, lore conditions and effects.

## 17. Changes this module needs in other modules (informative)

Nothing in this list is applied by this draft; each is a proposal for the editors, except the items marked as done in
MORS Preset 0.1 revision 15 (2026-12-25), which also changed the MORS Trace 0.3 draft and `tests/FORMAT.md`.

### 17.1 MORS Preset 0.1 (a host revision)

1. §9.1–§9.7 point to State, keeping their numbers (§15.1); §2 and §11.3 name the new writers (lore effects and
   captures, agent parts, recorded fallbacks, seeds, manual commits) next to `#set` and captures.
2. §9.2: variables are State variables (§3.1), with constraints, `writers`, `fallback`, `instructions`, `examples`
   and `display`; `scope` stays required. **Behaviour change** (decided 2026-12-25: made in the host revision that
   adopts State): a write whose value does not fit the declared type is refused (§5.3): a template write is skipped
   with `logic.type`, a capture operation fails. A default that does not fit still only warns.
3. §3: top-level `state_version`, `uses` and `migrations`; the schema reuses the State `$defs` for `variables`,
   `captures`, `uses` and `migrations`, and widens the capture `var` pattern (the `state` root and bracket segments).
4. §7.3: a `state` root (reads by `uses`; writable and staged where §4.3 allows); §7.5: the host functions
   `state_label`, `state_rank` and `state_instructions`; §7.8: `state` wherever `chat` may be read.
5. §9.4: capture `source` (`reply`, `user`, `greeting`), `matches`, bracket targets, structured values, typed
   resolution (a behaviour change for captures without `as` that write `number` or `bool` variables), the operations
   `replace`, `upsert` and `delete`, and the new failure reasons. The sentence "Captures run only on completed
   assistant replies, never on user messages" becomes the table of §6.4.
6. **§9.4 steps 2–4: each capture is all or nothing on its own** (decided 2026-12-25). **Done in MORS Preset 0.1
   revision 15**, with its `capture.error` cases: a capture that fails cancels its own operations and keeps its own
   tags; the others apply, in order, and strip (§6.5). Staged template writes still commit, as before.
7. §9.5: the commit parts of §7.1. **Done in MORS Preset 0.1 revision 15:** `captures` holds one capture record per
   capture that applied (`{capture, ops}`), is never `null`, and `capture_errors` lists failed captures in place of
   `capture_error`. Still to do: `binding` on the records of lorebook captures, the `fallbacks` part, and a fold's
   manual commit holding `picks`. §9.6: the replay of §8.1 with owners, writers, migrations, locks and the
   start-state order; at S0 a capture whose matching fails strips nothing of its own; "S2 within window N" (§8.2);
   deleting a message that is not the last folds its commit (§10.3). **Done in revision 15:** each capture record
   replays all or nothing, the other records still apply, and S0's per-capture stripping. §9.7: reprocess on user and
   greeting messages (still to do) and over every capture, replacing `captures` and `capture_errors` whole (done in
   revision 15, for assistant messages); locks (§10.4).
8. §8.1 step 3: Lore 0.2 conditions read the snapshot; the lore part is staged after step 3 and is visible from step
   5, never at step 4. §8.2 and §9.4: the continue of §15.1 item 5.
9. §13: the State profile means MORS State 0.1 at a declared level, with the Preset host. §14: the State codes of §14
   here (`state.locked` among them), `capture.error` once per failed capture (done in revision 15), and its new
   reasons; `preset.invalid` gains State's checks.
10. `tests/FORMAT.md`, `mors.preset.case`: history commits may hold the new parts; greetings may carry commits.
    Revision 15 reshaped every commit of the cases into capture records and `capture_errors`.
11. §3 and §9.6: `requires.state` takes `"S0"`, `"S1"`, `"S2"` or `{ "level": "S2", "window": N }` (§8.2), and
    §9.6 names the level "S2 within window N" (decided 2026-12-25).
12. §9.7: an edit re-reads the captures whose tags stay in the text (§10.1), a capture takes `on_edit`, and a manual
    commit has a scope (§10.2) (decided 2026-12-28).

### 17.2 MORS Lore 0.2

1. `version: "0.2"`; `book.state` (§15.2) replaces the reserved member, with `captures` among its members (decided
   2026-12-25); `book.when`, `activation.when` and a top-level `groups` list with `name` and `when`; entry `effects`.
2. §6 step 3 and §6.9: the eligibility stop `state_condition` on every route (§15.2).
3. §4.2: `when`, `effects` and `captures` as features for `lore.unsupported`; an entry with `when` is suppressed by an
   engine without State, effects are only not followed, and a book's captures do not run.
4. §4.1: conditions and effects belong to no Lore profile; a claim names them ("Keyword + State").
5. A Lore host function `activations(entry)` and the `history` counts for conditions (§15.2), and **an entry field
   `timing.max_activations`** (decided 2026-12-25): an entry stops at eligibility once its activation history on the
   path (MORS Lore §6.4) holds it that many times, which an engine without State can honour, as Marinara Engine's
   "Ephemeral" count needs.
6. §3.1: static checks for conditions (load errors make the entry invalid) and State's checks inside `book.state`;
   §3.2: no reserved-name check inside `book.state`, condition strings or effect values.
7. §7 and §7.1: mappings, such as Marinara Engine's activation conditions to `activation.when` and its "Ephemeral"
   count to `activations()`; Saucepan's per-book switches to `book.when` and its per-chapter switches to each
   entry's `activation.when` (a Lore group selects one member, so it can't stand for a chapter: MORS Lore 0.2 L2-Q1).
8. §8 and `tests/FORMAT.md`, `mors.lore.case`: a `state` input (the snapshot) and expected effects.
9. §9 ("Reserved: state module") is replaced by a pointer to MORS State.
10. `book.state.level` takes the same values as MORS Preset `requires.state`, the window form included (§8.2).

### 17.3 MORS Trace 0.3

1. `State` gains `namespaces` (the namespaces of owners other than the preset, by key), in every role (`snapshot`,
   `staged`, `state_after`, `run.start_state`).
2. `Commit` gains `seeds`, `lore` (`{ref, ops}` items), `fallbacks` and `agents` (`{agent, phase, ops}` items), and
   `binding` on the capture records of lorebook captures; a manual commit may hold a fold's `picks`. **Done with MORS
   Preset 0.1 revision 15:** `captures` holds capture records (`{capture, ops}`) and is never `null`, and
   `capture_errors` replaces `capture_error`. `Op.op` gains `replace`, `upsert`, `delete`, `lock` and `unlock`; `Op`
   gains `with`; `var` may start with `state.` and hold bracket segments. `State` gains `locked`.
3. The `send` event gains the user message's `captures` and `commit`; a new `greeting` event records a greeting swipe
   made (its text, captures and commit); `reprocess` applies to user and greeting messages; new events `rebuild`
   (each message's captures, commits before and after) and `import` (the document's position, whether the log
   was used, and its diagnostics).
4. `manual` events key `before` and `after` by path (`chat.mood`, `state.reach.crossed`) once namespaces exist.
5. `run.start_state` is the state before the first message: the initial values (or an import's base) and the start
   seeds. Start-state manual commits are listed as `manual` events with `message_id: null`, which §3.6 replays after
   the commits of the opening greetings (§8.1). The S2 check of Trace §3.6 follows §8.1.
6. The lore part: decisions gain the reason `state_condition` (stage eligibility); a turn records the reads of lore
   conditions and the effects of admitted entries (the lore part of the commit).
7. `run.owners` lists the bound owners (key, kind, id, `state_version`); `producer.implements` gains `state`: the
   level (with its window, §8.2), "library only" and the host parts; whether agents were enabled is an input (recorded
   fallbacks, §3.6).
8. Diagnostics: bind codes (`state.namespace_conflict`, `state.missing_dependency`, `state.denied`) go in
   `run.diagnostics`; `state.migrate` in the stage whose state it derives, as `state.replay`; `state.locked` in the
   stage that made the skipped operation.
9. The commit stage's `captures` lists every capture of every document in capture order (a lorebook's with its
   binding id), and the commit's `capture_errors` holds each failed capture's error (for the preset's captures, done
   in revision 15); a `delete` event records each fold it made (the manual commit and the
   message it is attached to) and the messages rolled back.
10. A `manual` event records the manual commit's `scope` (§10.2, an input), and an `edit` event that re-read captures
    records their results (`captures`, and the message's commit before and after), as reprocess does (§10.1).

## Annex A. Mapping from existing practice (informative)

For converters. Compiled from the research behind this draft (December 2026); corrections welcome from maintainers.

| Existing practice | MORS State |
|---|---|
| Chat variables kept as one map of strings per chat (SillyTavern `chat_metadata.variables`, RisuAI `scriptstate`) | the `chat` namespace of a `mors.state` head; declarations inferred (numeric text → `number`), reported by the converter |
| Macros typed into a user message that set variables (`{{setvar::x::5}}`) | a capture with `source: "user"` and a declared tag; arbitrary macros in user text are not run |
| A regex script that turns a reply tag into a variable write | a capture with `source: "reply"` |
| Per-message, per-swipe variable snapshots (Tavern Helper message variables, MVU `stat_data`) | commits per swipe; the differences between consecutive snapshots become operations in a `mors.state` log |
| Lorebook-declared starting values merged into a chat, existing values winning (MVU `[InitVar]`) | `book.state` defaults; a book bound mid-chat starts from its defaults (§4.4) |
| An initial-values block in a greeting (MVU `<initvar>`, `{{setvar}}` in a greeting) | card seeds per greeting (§9.2), or greeting captures (§6.4) |
| Starting values on the card (RisuAI `defaultVariables`, Molfar Vertep "Soul", Marinara Engine persona bars) | card seeds (§9.2) |
| Starting scenarios matched to starting messages by position (Saucepan) | card seeds keyed by greeting index |
| Lore activation conditions as field, operator and value (Marinara Engine `activationConditions`, Talemate pin conditions) | `activation.when` as an expression (`chat.location == 'docks' and chat.hour >= 18`) |
| Lore activation limited to N activations (Marinara Engine "Ephemeral") | `when: "activations('id') < N"`, or Lore 0.2 `timing.max_activations` (§17.2) |
| Bounded numbers with clamping and a step limit (Molfar Vertep `clamp {min, max, maxStep}`, Talemate `minimum`, `maximum`) | `min`, `max`, `max_step` |
| Capped lists that drop the oldest or refuse new items (Megumin Suite threads and notebook) | list `max` with `when_full` |
| Names resolved when a reply is read: a known nickname, then the one name that starts with it or that it starts with, a merge offered when two fit (Megumin Suite World State) | a map with `names` (§5.5) |
| A tracker block that stays in the message and is read again when the user edits it (Megumin Suite) | a capture with `strip: false` (`on_edit`, §10.1) |
| A number range with names ("0-10 strangers, 11-50 friends", Saucepan) | `labels` |
| A variable hidden from the status line but seen by rules and the model (Saucepan) | `display.hidden` |
| A model-judged condition whose answer gates content (Saucepan LLM conditionals, Marinara Engine Decision activation) | an agent writes a verdict variable with `fallback`; conditions read it (§3.6) |

## Planned for 0.2 (informative)

1. **Scoped captures** (S-Q5, MG-6), first: a capture that runs inside each match of another (`within`), so one
   block of a reply can hold a record per character. Re-reading on edit for captures with `strip: false` moved into
   0.1 (S-Q19, §10.1).

## Open questions

- ~~**S-Q1. Deleting older messages** (MG-7).~~ **Decided (2026-12-25): fold.** Deleting a message that is not the
  last folds its commit into the manual commits of the message before it (or of the chat's start), so the story keeps
  its state; deleting the last messages rolls their state back (§10.3).
- ~~**S-Q2. Manual changes that stick** (MG-9, R14).~~ **Decided (2026-12-25): a lock is a property of a variable**
  that the user switches on and off, recorded as a `lock` or `unlock` operation in a manual commit, so it follows
  swipes and branches; while it holds, the story's writers skip the variable with `state.locked` (§10.4). Manual
  changes are ordinary changes. (Since 2026-12-26 a lock may also name a key path into maps: S-Q15.)
- ~~**S-Q3. A bounded history window** (MG-10).~~ **Decided (2026-12-25): yes**, as the level "S2 within window N"
  (§8.2).
- ~~**S-Q4. Captures in lorebooks.**~~ **Decided (2026-12-25): yes.** A lorebook's captures join the capture order by
  owner order, each on its own (§6.6, §15.2).
- ~~**S-Q5. Scoped captures and edits** (MG-6, MG-8).~~ **Decided (2026-12-25): in 0.2**, first in "Planned for 0.2".
- ~~**S-Q6. Rounding and matching.**~~ **Decided (2026-12-25): as drafted.** `integer` rounds; enum matching folds
  case only with `ignore_case` and otherwise relies on `aliases`; look-alike letters are not normalised (§3.4).
- ~~**S-Q7. Activation counts without State.**~~ **Decided (2026-12-25): yes**, Lore 0.2 adds
  `timing.max_activations` (§17.2).
- ~~**S-Q8. A continue and agent parts.**~~ **Decided (2026-12-25): a continue runs agents again** as MORS Agents (in
  preparation) defines: an agent whose trigger includes `continue` runs again and its new part takes the place of
  the old one for that phase; the others keep theirs (§7.3).
- ~~**S-Q9. Start-state manual commits after the greeting** (§8.1, decision S8).~~ **Decided (2026-12-25): after
  the greeting's commit**, as §8.1 has it; Trace 0.3 changes `run.start_state` as §17.3 item 5 says. In a group
  chat, after the commits of every opening greeting, one per member that greets (decided 2026-12-25 with the MORS
  Chat 0.1 draft, its question C-Q1).
- ~~**S-Q10. Verdict fallback at read time** (§3.6).~~ **Decided (2026-12-25): recorded in the commit** (`fallbacks`),
  so turning judges on later does not change old messages.
- ~~**S-Q11. Size limits** (R8).~~ **Decided (2026-12-25): no number in the specification** beyond the 1 MiB limit on
  a value: the host sets size limits, which its users or developers configure, and a write that would exceed one
  fails with `size` (§3.4). A list's `max` stays, as a rule of the story.
- ~~**S-Q12. Instructions for the model** (R20).~~ **Decided (2026-12-25): yes, minimal:** `instructions` and
  `examples` on a variable, read with `state_instructions` (§3.9).
- ~~**S-Q13. Type mismatch now fails** (§5.3).~~ **Decided (2026-12-25): it fails**, and the Preset 0.1 host revision
  that adopts State applies it (§17.1 item 2); typed resolution keeps `"$1"` into a number working (§6.3).
- ~~**S-Q14. A capture's operations on replay** (§8.1).~~ **Decided (2026-12-25): per capture.** The capture part is
  a list of capture records, `{capture, binding?, ops}`, one per capture that applied, in capture order, with the
  failed captures in `capture_errors` (§7.1). On replay each record applies all or nothing, as lore entries do (agent
  parts did too until 2026-12-26; they now apply operation by operation, §5.3), so a declaration change never splits a
  capture's operations (§8.1). MORS Preset 0.1 revision 15 records
  its commits the same way.
- ~~**S-Q15. Locks on key paths** (§10.4).~~ **Decided (2026-12-25): whole variables only.** A lock names a variable,
  never a key path, and stops writes to any key path under it; there are no key-path locks in 0.1. **Reversed (2026-12-26):** a lock may name a key path into maps, so a user can pin one record (a
  notebook entry an agent keeps rewriting) without freezing the whole variable. An operation above a lock is stopped
  only when it would change the locked value (§5.2 step 5, §10.4). Two host functions let templates and agents read the
  locks (§3.7). This came from designing an agent-heavy app for small on-device models.
- ~~**S-Q16. A window that a document needs** (§8.2).~~ **Decided (2026-12-25): yes.** A document may name
  `{ "level": "S2", "window": N }`; an engine at S2 within window M meets it when M ≥ N (§8.2). Plain `"S2"` still
  means the whole history.
- **S-Q17. Seeds in a group chat** (§9.2). 0.1 takes the start seeds of every member's card, in member order, and
  when two cards seed the same path keeps the first member's seed. This is a provisional rule, chosen for want of a
  better one, and is to be replaced by something more deliberate. Candidates: seeds that the group itself declares,
  the user choosing at chat creation, or a group scenario.
- ~~**S-Q18. Names that grow** (KazumaONIISAN's review, 2026-12-27).~~ **Decided (2026-12-28): yes.** A map may
  declare `names`: the story's writers reach a record by its key, by a nickname the record lists, or by the one key
  that starts with the name or that the name starts with, and never guess between two (§5.5). Nicknames are ordinary
  values, so they grow during the chat, and a merge is a manual commit.
- ~~**S-Q19. Re-reading on edit.**~~ **Decided (2026-12-28): in 0.1** (planned for 0.2 until then, S-Q5). An edit
  runs again the captures whose tags stay in the text (`strip: false`, `on_edit` true by default there) and keeps
  every other part (§10.1): users who fix a value in the reply expect the state to follow.
- ~~**S-Q20. Manual changes and swipes.**~~ **Decided (2026-12-28): the user chooses.** A manual commit has a scope,
  `message` or `swipe`, and a host SHOULD default to `message`, so that a correction holds when the user swipes
  (§10.2). Until then every manual commit belonged to its swipe; an absent `scope` keeps that meaning.
- ~~**S-Q21. Forgotten locks.**~~ **Decided (2026-12-28):** locks stay, since agents need them to leave a pinned
  record alone, and a host SHOULD show a lock next to its value and say when it stopped a write (§10.4): users
  forget the locks they switched on.

## Changelog

- **2026-12-28, KazumaONIISAN's review.** KazumaONIISAN, the author of Megumin Suite (a SillyTavern preset and
  extension with a state journal), answered the editors' questions, and the editors adopted the answers; thanks to
  him. **Names** (S-Q18, §5.5): a map may declare `names`,
  so that the story's writers reach a record by its key, a nickname it lists or the one key that a prefix fits either
  way, and a name that fits two records makes a new one with `state.name` (§14) instead of a guess. **Re-reading on
  edit** (S-Q19, §10.1): a capture with `strip: false` runs again when the stored text is edited (`on_edit`, §6.1,
  with the static check `on_edit`, §3.5) and replaces only its own entries; S2 covers editing (§8.2). **Manual
  commits have a scope** (S-Q20, §7.1, §10.2): `message` holds for every swipe of its message, `swipe` (also when
  absent) for the swipe that was active; a message's `message` commits replay before the active swipe's, a fold has
  scope `swipe` (§10.3), a `mors.state` log keeps the `message` ones on the message (§12.1), and a host SHOULD let
  the user choose and default to `message`. **Locks a host shows** (S-Q21, §10.4). The definition of a lock (§2)
  names key paths, as §10.4 has since 2026-12-26. §17.1 and §17.3 list what MORS Preset and MORS Trace take over.
- **2026-12-25, the questions an implementation raised.** The editors' answers to eleven questions that the first
  implementation of this draft, the MORS Playground's engine, raised. A lorebook that names a namespace but declares
  no variables writes as `lore`, never as `lore:<key>` (§4.3). A greeting's captures read its baseline like any
  message's, the earlier greetings and the chat start's manual commits included (§6.4). The place of a `merge` value
  is the target, and `as` converts a `replace`'s `with` too (§6.3). `add` on a numeric string fails with
  `not_numeric` (§5.2). Normalising reports neither a variable that the snapshot lacks nor a `rename` that moves
  nothing (§11.3). An import reports one `state.import` per reason and compares no swipe or hash after a count
  difference (§12.3 step 3), and a `null` swipe entry of its log keeps the chat's own commit (§12.3 step 1). A bind
  reports one diagnostic per operation whose target fails (§4.3). A continue's template writes meet locks where they
  replay, before the target's manual commits (§15.1 item 5). A template write to a variable that its owner does not
  declare is skipped with `logic.type` (§5.3, §4.3).
- **2026-12-25, the questions the case fixes left open.** Eight editorial decisions on the questions of the second
  round of `mors.state.case` cases. A failed agent part is not recorded in `agents`, and its diagnostic is MORS
  Agents' (§5.3). `state.lint` paths for `unbounded`, `enum_alias` and `migration_value`, and a lorebook's lint
  carries its binding id (§14). An import records the document's versions, so an older document gives a version
  change (§12.3). `null` counts as `0` for `add` on a number only; an ordered enum starts from its default (§5.2
  step 3). The log is used only when the last message's active swipe matches too (§12.3 step 1). `unbounded` counts
  every list write and is reported once per variable (§3.5). A lorebook that names a namespace but declares no
  variables is not an owner (§2, §4.1). Entry ids in the lore part are in code point order, as MORS Lore orders ids
  (§15.2); a denied template write is reported each time it runs, the other denials once per bind (§4.3, §4.5); and
  §16 points at the format, which exists now.
- **2026-12-25, answers to the conformance cases' questions.** The editors' answers to the questions that the first
  `mors.state.case` cases raised. A template write that fails is not recorded, and one that applies records the value
  the block computed (§5.3, §7.2); the lore part lists only the entries that staged an operation (§7.1, §15.2); a
  re-made agent part keeps its position (§7.1, §7.3); an owner bound for the first time reports no version change
  (§11.4); an agent that declares only `uses` is not an owner (§2, §4.1); an import without a usable log records its
  head as it came and normalises it on each use, so undeclared values come back (§11.3, §12.3); an engine at S2 MUST
  write `log` when it exports (§12.2); a message accepted with nothing to record has the empty commit `{}`, also after
  an import removes its commits (§7.1, §12.3); the commit at S0, and what "once per item" counts (§8.2); a default off
  its enum warns at load only (§3.2). §14 now fixes the id, the `path` and `data.var` of every State diagnostic, with
  `data.to` for a rename and `op` for `state.effect_error` and `state.manual_refused`, and the version change joins the
  bind diagnostics (§4.5). New and **provisional**: in a group chat the start seeds are the seeds of every member's
  card, in member order, the first member's seed kept where two cards seed the same path (§9.2); S-Q17 asks for a
  more deliberate rule.
- **2026-12-25, group greetings.** Every greeting that opens the chat replays before the start-state manual commits,
  not only the first message: a group chat opens with one greeting per member that greets, each with its own seeds
  (§8.1 step 3, §9.3, §9.5; decided with the MORS Chat 0.1 draft, C-Q1). Deleting greetings that a kept greeting
  follows folds them before the start's manual commits (§10.3), so the state of the kept messages stays the same.
- **2026-12-25, per-capture records.** The capture part of a commit is recorded per capture (S-Q14): `captures` is a
  list of capture records `{capture, binding?, ops}` in capture order, a lorebook's capture carrying its `binding`, so
  `lore_captures` is gone; `capture_errors` lists the failed captures, without the informative `message` (§7.1). On
  replay each record applies all or nothing and an operation that fails skips its whole record, with `state.replay`
  at `…/captures/<i>/ops/<j>` (§8.1); reprocess and rebuild replace `captures` and `capture_errors` whole (§9.4,
  §10.1). Locks name whole variables only (S-Q15). MORS Preset 0.1 revision 15 adopts the same commit shape and the
  per-capture rule, so §17 marks those items as done. The schema and the Ferry Ledger example follow.
- **2026-12-25, second pass.** The editors' answers to the first draft's questions
  ([decision 0009](../../../decisions/0009-state-module.md)). Confirmed as drafted: `chat` is the preset's namespace
  everywhere; a write of the wrong type is refused, with typed resolution for captures; answers given before the chat
  apply after the greeting's commit; migrations apply to operations on replay. Changed: **each capture is all or
  nothing on its own** (§6.5), with failed captures listed in `capture_errors` and one `capture.error` each, and
  reprocess and rebuild recomputing every capture (§9.4, §10.1); deleting a message that is not the last **folds**
  its commit into the message before (§10.3), with conforming made idempotent by three new static rules (§3.2);
  **locks** as `lock` and `unlock` manual operations and a `locked` set in the state (variables, and since
  2026-12-26 key paths into maps), with `state.locked` (§10.4);
  the level "S2 within window N" (§8.2, `window` in a `mors.state` document); **captures in lorebooks**, recorded in
  `lore_captures` (§6.6, §15.2); a continue runs agents again as MORS Agents defines, so agent parts carry a
  `phase` (§7.3); a verdict's fallback is **recorded** in a `fallbacks` part instead of read live (§3.6); host size
  limits with no number in the specification (§3.4); `instructions`, `examples` and `state_instructions` (§3.9). An
  import without a log also clears the start's seeds and manual commits, which its base already holds (§12.3). S-Q5
  moves to "Planned for 0.2"; S-Q14 to S-Q16 are new.

- **2026-12-25, first draft.** Generalised from MORS Preset 0.1 revision 13 §9 after the editors' decisions S1–S12
  of 2026-12-25 ([decision 0009](../../../decisions/0009-state-module.md)): a module of its own with Preset as the
  reference host (S1); presets, lorebooks and agents declare state and cards supply seeds (S2); one store per chat,
  partitioned by owner, with declared dependencies and writers (S3); lore conditions (S4) and lore effects, with
  activation counts derived from history (S5); captures on user messages (S6); constraints enforced at every write
  (S7); initial values in layers and a rebuild action (S8); normalisation, small migrations and a version per
  document (S9); the `mors.state` snapshot with an optional log (S10); display hints (S11); verdicts with a fallback,
  the agent part reserved (S12); and the order of commit parts.
