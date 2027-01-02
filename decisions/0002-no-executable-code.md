# 0002. No executable code in MORS content (D-JS)

Status: accepted, 2026-12-22.

**Context.** Some engines evaluate general-purpose code inside presets and cards (EJS/JavaScript, scripting
languages). Such files travel through hubs and chat servers and are opened casually, like documents.

**Decision.** MORS content contains no executable code. The only logic is MORS Logic: a closed grammar that always
terminates, is deterministic and has no I/O. A conforming engine MUST NOT evaluate any other template language in
MORS content; foreign syntax such as `<% … %>` stays literal text and validators report it. Converters translate the
expressible subset of foreign logic or refuse with a diagnostic. Display output is sanitised; interactivity is only
possible through declared actions.

**Consequences.** Files are safe to open. Termination, determinism, static analysis, tracing and equivalence proofs
for converters remain possible. Executable extensions belong to host applications, installed deliberately.

**Later clarification.** [Decision 0013](0013-memory-expression-values.md)
clarifies the scope of the single template language for Agents 0.2 and
sets the direction for sharing value rules in a future Agents format.
The original decision above records the scope at adoption.
