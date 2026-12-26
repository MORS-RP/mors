# 0011. Code in agents: an optional, sandboxed pure function

Status: draft, 2026-12-23 (published 2026-12-26 with the first draft of MORS Agents 0.1); not yet accepted.

**Context.** Decision 0002 keeps executable code out of MORS content: presets, lorebooks and cards travel through hubs
and chat servers and are opened casually, like documents. Agents are different in two ways. They are installed
deliberately and run only after the user enables them (Agents §11.2). And some game rules are awkward to state
without code: a combat round with exploding dice, a tide table, a search over time. Engines already ship agents with
sandboxed scripts, and authors use them. Most agents need no code: trackers, readers, memory writers, routers,
proposers and revisers are declarative once state has ordinal scales, bounded numbers, alias tables, normalisation,
several patterns per reading, captures on user messages and initial values from history (Agents Annex A; most of
them are now in MORS State 0.1).

**Decision.**

1. MORS content (presets, lorebooks, cards, traces) still contains no executable code. Decision 0002 is unchanged.
2. A MORS agent MAY contain `script` steps under the optional **Scripted** profile. A script is the body of a pure
   function `(input, seed)` that returns a plain object: strict ECMAScript 2023 without I/O, clock, `Intl`, `eval`,
   the `Function` constructor, async code, `Proxy`, `WeakRef`, locale-dependent functions and the Math functions
   engines may approximate; `Math.random` is seeded per step. Its inputs and outputs are declared and typed, so it
   has no capabilities of its own.
3. Script limits are counted, not timed: fuel (operations) plus memory, input, output and code size, with minimums
   every engine allows. A wall-clock stop is only a traced safety net. Replaying state never runs a script again:
   its results are stored as resolved operations.
4. MORS defines the script contract. It is **not** a security gatekeeper for engines. Each engine is responsible
   for its own sandbox. MORS offers a reference sandbox (QuickJS in WebAssembly) and an open set of hostile-script
   tests as tools an engine MAY use, and certifies nothing about security. Scripted conformance tests check only the
   functional contract: the same results, no clock, seeded randomness, limits that trigger.
5. An engine without the Scripted profile reports a scripted agent as unsupported and never runs it partly.
6. Script code is part of the agent's derived manifest: a `script` capability and a code digest. A changed digest
   means the user enables the agent again before it runs.

**Consequences.** Authors can express real game rules once, portably, and the declarative core stays the default.
Engines that do not want an interpreter still run every declarative agent. Determinism, replay and conformance hold
for scripts within their limits. The burden of sandbox safety sits with the engine that runs the code, where it can
be met; MORS helps with tools and makes no promise it cannot keep.
