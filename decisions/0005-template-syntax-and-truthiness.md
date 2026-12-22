# 0005. `{{ }}` syntax, truthiness, read-only global state

Status: accepted, 2026-12-22.

**Decision.** MORS Logic uses `{{ … }}` tags with a formal grammar, the syntax preset authors already write. `null`,
`false`, `0`, `""`, `"0"`, `"false"`, empty lists and maps are falsy, because state captured from text is text.
Global (cross-chat) state is read-only in Preset 0.1, because it can't follow a chat's history.

**Consequences.** Familiar to authors; engines that treat every non-empty string as true need a conformance fix.
