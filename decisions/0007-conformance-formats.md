# 0007. Conformance fixture formats

Status: accepted, 2026-12-23.

**Context.** The first implementation of Preset 0.1 built a case format that carries everything one generation
needs (history with per-message commits, swipes and manual commits; seed; clock; lore per anchor; the model's
reply) and a table format for MORS Logic, and wrote seven cases and 537 Logic rows by hand from the spec text.

**Decision.** `mors.preset.case` 0.1 and `mors.preset.logic-cases` 0.1 are the MORS conformance formats, described
in `tests/FORMAT.md` and maintained in this repository. The cases and the table are released here under CC0, like
all tests.

**Consequences.** Every implementation runs the same files. The formats change only through this repository. A
"MORS compatible" claim refers to these fixtures.

**Amendment, 2026-12-23.** With Lore 0.1 revision 2, `mors.lore.case` 0.1 (one lore activation) and
`mors.lore.roll-cases` 0.1 (Lore addressed rolls) join them on the same terms, as described in `tests/FORMAT.md`.
