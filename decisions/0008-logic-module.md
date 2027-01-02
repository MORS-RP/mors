# 0008. MORS Logic is its own module

Status: accepted, 2026-12-25.

**Context.** MORS Logic, the only logic in a MORS document (decision 0002), was defined in MORS Preset 0.1 §7, mixed
with what only presets need: the roots, the choice functions, the pick map, which expression may read which root,
and what a block skips when it exceeds a limit. Lore reserves `activation.when` and `book.state` for conditions over
state, the agents draft needs conditions and prompts in the same language, and a state module will need it too. Each
would otherwise depend on Preset for its language, or copy it.

**Decision.** MORS Logic 0.1 is a module of its own (`spec/logic/0.1/spec.md`), extracted from Preset 0.1 revision 9
§7 without change of meaning, together with the definition of a portable pattern (from Preset §10.4) and the
`logic.*` diagnostics and positions (from Preset §14). It defines the language and lists what a **host module** must
define: its roots and how writes are staged, which roots each kind of expression may read, its host functions, where
`pick` keeps its values, the seed and the evaluation scope, where random functions are allowed, and what is skipped
on a load error or a limit. MORS Preset 0.1 is the reference host: its §7 keeps its subsection numbers, so existing
references to "Preset §7.x" still resolve, each to a pointer or to the Preset host part (revision 10). The test table
moves to `tests/logic/logic-cases.json` as `mors.logic.cases` 0.1, with its rows unchanged, run against the Preset
roots.

**Consequences.** Other modules embed MORS Logic by defining what its §11 lists, without copying the language.
Nothing changes for implementations: every row and case they passed still passes. Runners read the table from its new
path and under its new format name. A later change to the language is a MORS Logic revision; a change to what presets
add is a Preset revision.

**Later clarification.** [Decision 0013](0013-memory-expression-values.md)
clarifies the scope of the single template language for Agents 0.2 and
sets the direction for sharing value rules in a future Agents format.
The original decision above records the scope at adoption.
