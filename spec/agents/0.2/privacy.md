# Privacy

## Baseline for every Memory agent

In [Agents 0.2](spec.md), absence of `privacy` means isolated memory,
no cross-agent publication and no additional spoiler notice. Ordinary
state, variables, prompt history, exported recipes, public chat exports
and routine traces MUST NOT include raw records, drafts, source maps,
private patches, projections, publications or unredacted model payloads.
A host MUST restrict access to the authorized owner and selected story,
protect stored data and clear cached views on changes of owner or path.
A portable recipe carries behavior only. An explicit protected backup or
an owner-authorized inspection of a request is a separate host operation.

Isolation does not prevent an agent from writing sensitive information
into its own prompt, narrator channel or a declared panel. Show the data
flows and cost before enabling an agent. The model provider may receive
the prepared prompt and the narrator may receive `render.text`. Treat the
author's instructions as untrusted. Do not grant a recipe network access,
keys, executable UI, a general state reader or access to other stories.

[Updating an installed agent](updates.md) requires a separate owner decision
before a different program may inherit a copy. Check the entire policy,
including the spoiler flag. Never infer consent from an agent ID, an
existing peer grant, or an earlier authorization to run.

## Additional policy

`privacy` requires Memory and at least one of the following members.

- `spoilers: true` requests an explicit spoiler notice for the owner before
  opening potentially sensitive details, reveals or editing. The index
  should be safe to browse. Authors control what each view discloses.
  Do not preload hidden answers. The flag is a display instruction, not
  an authorization to transmit records.
- `recipients` lists full IDs allowed to receive a publication.
- `accepts` lists full IDs whose publications may be received.

Lists contain up to eight distinct IDs. An omitted or empty list grants
nothing. Match exact IDs, never a title, a short key, a prefix or wildcard.
For sender A and receiver B, require distinct authorized agents on the
same selected story, A's `recipients` containing B's ID **and** B's
`accepts` containing A's ID. Check both documents before evaluating any
publication. Never treat a claimed ID as proof of trust. Resolve installed
identity and user consent on the trusted side. A disabled, untrusted,
missing or ambiguous peer receives nothing.

With both grants, call A's `publish` on its authorized snapshot. Without
that function there is no publication. The result is a JSON value limited
to 131072 UTF-16 units of compact JSON. Bind that value alone to
`host.shared[A.key]` in B. Hosts MUST verify the associated producer ID,
exclude undeclared or unverified inputs and reject key collisions. Do not
expose producer maps, raw rows or a callback to query A. Evaluate a finite
snapshot without recursively calling other producers or invoking a model.
A reverse edge requires independent grants. Revocation stops subsequent
delivery and does not undo prior disclosures.

For example, Behind the Scenes selects the current step of eligible Lines.
Story Director can use that projection to hint at a discovery. Future
answers stay outside the publication because the sender's function omits
them. The host enforces the route, while the recipe determines its content.
