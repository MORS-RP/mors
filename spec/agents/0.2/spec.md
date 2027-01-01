# MORS Agents 0.2 — draft for review

This draft defines how an agent carries its record logic, an optional interface
and a disclosure policy between hosts. A host needs no code specific to a
character, product, or agent ID. A file describes behavior. Installing it
does not transfer records from someone else's story.

[Agents 0.1](../0.1/spec.md) remains the base for identity, consent, inputs,
triggers, steps, ordinary State, outputs, replay and failures. The changes
below take precedence for 0.2. The words MUST, SHOULD and MAY have the same
force as in the base specification. The [JSON Schema](../../../schemas/agents/0.2/schema.json)
checks document structure. The static and runtime checks in this document
are also required.

## 1. Document and negotiation

The file is UTF-8 JSON with `format: "mors.agent"` and `version: "0.2"`.
The suffix remains `.mors.agent.json`. Version 0.2 of the file format is
independent of the author's revision of any one recipe. Core-only agents
remain valid with their original outputs, including ordinary panel outputs.

| Required profile | Top-level member | Responsibility | Depends on |
| --- | --- | --- | --- |
| `memory` | [Memory](memory.md) | Constants, record rules, settings, evidence and prompt selection | Core |
| `panels` | [Panels](panels.md) | Bindings to standard widgets, staged disclosure and optional forms | Memory |
| `privacy` | [Privacy](privacy.md) | Spoiler notices and directed exchange between agents | Memory |

The three linked chapters, [MORS Memory Expressions (MORS ME)](expressions.md) and
[Updating an installed agent](updates.md) are normative. The update chapter
defines the conditions for optional replacement and Memory copying.
Each new member MUST occur exactly when its lower-case profile name occurs in
`requires.profiles`. A host MUST check the schema, all bindings and executable
rules before activation. It MUST refuse execution if a required profile,
isolation, permission or input cannot be provided. It MUST NOT silently run
a Memory file as a plain ask, discard a privacy rule or treat a newer
version as 0.1. Unknown profiles may be stored for later use while disabled.

For example, Promises declares the following requirements.

```json
{"profiles":["core","memory","panels"]}
```

Privacy defaults apply even when `privacy` is absent. A host MUST disclose
which model receives which inputs, the timing and possible cost of calls,
the creation of per-story memory, the use of live narrator text and any
authorized sharing. A changed document requires fresh validation and a new
consent decision for changes to access. Matching an ID alone never authorizes
overwriting an installed document or inheriting its history.

## 2. Execution and replay

1. Select the authorized document, story, branch and swipe. Project the
   stored record versions on that path. Bind only declared inputs and grants.
2. Apply the ordinary trigger. If eligible, run the Memory gate. A declared
   skip may checkpoint without a call. Otherwise fit the prepared request
   and run the single ask. Apply the reducer to its accepted result.
3. Render the live channel when building the narrator prompt. A before
   agent may use its pending update for that prompt. Settle delivery against
   what actually reached the narrator. Commit only to the matching swipe.
4. Panels query an authorized snapshot on demand. A read or manual edit
   MUST NOT trigger inference. A manually requested agent run remains a
   separate action subject to consent and billing.

Apply sections 5.6 and 8 of the base to the selected path. Replaying a
recorded turn MUST NOT call a model. Reuse committed patches or replay with recorded
answers, inputs, scene values, settings, delivery flags, authorized publications
and manual changes from that turn. Compare projected records, channels,
skips and requested panel data, excluding layout and host-specific IDs.
A host that cannot retain sensitive inputs MUST report the limits of its
replay and MUST NOT put those inputs into a public record to obtain parity.

## 3. Compatibility

A 0.1 Core document remains a 0.1 document. Hosts MAY implement a separate
reader for the experimental 0.1 `extensions["mors.private"]` revision 1.
That member is forbidden in 0.2. A converter first validates the original,
preserves its ID, key, triggers, inputs, instructions, outputs and unrelated
extensions, drops the inner revision marker, then moves the fields as follows.

| Preview member | Destination |
| --- | --- |
| `data`, `functions`, `controls`, `scene`, `reasons`, `errors` | `memory` |
| `panels` and `editor` | `panels` and `panels.editor` |
| `recipients` and `accepts` | `privacy.recipients` and `privacy.accepts` |

Preserve the preview spoiler warning with `privacy.spoilers`, add the matching
profile names and validate the resulting 0.2 document. Reject unsupported
preview revisions. Do not silently drop fields. Hosts MAY reuse earlier
storage for a verified format-only migration. Preserve all branch and swipe
boundaries. Never grant a changed program access based on ID alone.

For a new revision of a recipe, follow [Updating an installed agent](updates.md).
A change to the author's rules can require separate storage even when the
file format stays at 0.2. Review and copying are host operations. A recipe
cannot request access to a previous revision's records.

## 4. Conformance material

The [four examples](../../../examples/agents/0.2/) exercise different
combinations. Behind the Scenes offers a limited publication to Story Director.
Meanwhile uses scene data and a roster. Promises uses no exchange permissions.
The [conformance cases](../../../tests/agents/0.2/README.md) include a fixed
model transcript, [ME cases](../../../tests/agents/0.2/expressions.json)
and negative cases. A host claiming one of these profiles
MUST implement its semantics for arbitrary valid documents within its
declared limits, including failures, without a list of known examples.
