# 0004. Regex transforms as used today, with a portable profile

Status: accepted, 2026-12-22.

**Context.** Popular presets depend on large regex packs for display, prompt trimming and stored-text fixes. Each
engine names the stages differently and limits patterns differently, so packs are ported by hand.

**Decision.** MORS Preset 0.1 supports regex transforms close to today's practice (ECMAScript patterns, display /
prompt / stored effects, depth windows), plus a **portable profile** of pattern limits calibrated on real packs. A
declarative output protocol may be offered later as an option, never as a requirement.

**Consequences.** Existing packs map with a table, not a rewrite. Patterns outside the profile remain usable as
`native`.
