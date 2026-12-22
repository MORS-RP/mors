# 0003. Chat state is defined by history, levels by behaviour

Status: accepted, 2026-12-22.

**Context.** Variables that persist for a chat go wrong after swipes, regenerations, deletions and forks when an
engine keeps one mutable store. Authors work around this by resetting everything every turn or by re-emitting state
in every reply.

**Decision.** Each accepted reply carries a **commit** (its state changes). The state for a history is the defaults
plus the commits of its messages in order. Engines declare a level: S0 (no state), S1 (persistent, not
history-correct, declared as such), S2 (history-correct by any mechanism: checkpoints, replay, recomputation).
Editing a message keeps its commit; S2 engines offer an explicit reprocess action and record manual changes as
commits.

**Consequences.** Presets can rely on state without reset blocks. The level is a behaviour that tests can check,
not an implementation choice.
