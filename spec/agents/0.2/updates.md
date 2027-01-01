# Updating an installed agent

This chapter is normative for [Agents 0.2](spec.md). A host MAY offer
replacement from a file and MAY support copying compatible [Memory](memory.md).
If it offers either operation, the corresponding rules below apply. No new
profile, file member, migration function or storage format is required.

An **update** replaces a selected installation. A **copy** lets a different
program start with a snapshot of that installation's accepted Memory patches.
The owner chooses these operations separately. For example, two releases of
Promises can both use format 0.2 and still have different rules for deadlines.

## 1. Identify and validate the replacement

1. Resolve the current installation on the trusted side. Identify the owner,
   the installed revision and the affected stories or bindings. A library
   update can affect several stories. A per-chat installation affects only
   its own binding. A file MUST NOT supply the source of a copy.
2. Validate the candidate as for a new installation, including the supported
   format, profiles, expressions, bindings, limits, conflicts with other
   agents and derived capabilities. Apply [§3 of the draft](spec.md#3-compatibility)
   before comparing a supported legacy conversion. A failure leaves the
   installation unchanged.
3. For an in-place update both `id` and `key` MUST exactly match the
   selected installation. This tightens [Agents 0.1 §4.1](../0.1/spec.md#41-identity-and-updates).
   A changed key requires a separate installation decision and supplies no
   path to old Memory. A duplicate import MAY direct the owner to the
   existing installation. It MUST NOT silently replace or enable it.
4. Compare the parsed documents. Ignore whitespace between JSON tokens and
   object member order. Compare strings exactly and arrays in order. Equal
   documents are a no-op, including for grants, records and pending actions.
   Neither the file name, display name, `version` nor `agent_version`
   establishes equivalence, trust or an upgrade order.

## 2. Review and consent

Before applying an update, the host MUST offer a review of the affected
installations, the changes and their consequences. Identify the changed
parts of the recipe, activation state, selected inputs, model use, timing,
possible calls and cost, access to the narrator, disclosures and sharing.
Show settings that will reset, pending actions that will be cleared and
the Memory outcome for each affected scope. Equivalent outcomes MAY be
grouped if the scope remains clear.

For each explicit Memory control selection, keep the value only if its
control key and selected option key are both still defined. Drop removed
selections. Resolve new and reset controls to the candidate's declared
defaults. Labels do not identify controls. Keep stories' selections separate.

- Review MUST use the documents and trusted installation metadata. It MUST
  NOT expose record contents, evaluate candidate rules on the owner's stored
  data, invoke a model or write to the installation.
- Replacement requires confirmation. Copying MUST require an explicit,
  initially unselected choice covering the specific source, candidate and
  affected scopes. Accepting a replacement alone never requests a copy.
- Neither choice grants permission to run. Apply [Agents 0.1 §11.2](../0.1/spec.md#112-what-engines-must-do)
  and [Privacy](privacy.md) afresh. A disabled installation stays disabled.
  New access, a higher call ceiling or a changed code digest requires renewed
  authorization before use. A host MAY collect this decision during review
  or leave the installation disabled until the owner enables it again.

## 3. Determine the Memory outcome

Apply the first matching row **separately for each authorized scope**. A
scope includes the owner, installation and story, with any narrower host
boundaries such as a preset binding. Preserve all path boundaries within it.
These names describe outcomes and do not add fields to the agent file.

| Outcome | Condition | Result on confirmation |
| --- | --- | --- |
| `none` | Neither document uses Memory. | Apply ordinary Core rules. There is nothing to copy. |
| `same` | Both use the same verified Memory program and privacy policy. | Continue the same history without making a copy. |
| `existing` | The destination already owns a separate history or reserved snapshot in this scope. | Reopen that history. Never merge into or overwrite it. |
| `compatible` | Both have Memory and pass §4. | Start separately unless the owner chooses a copy. |
| `incompatible` | All remaining cases, including adding or removing Memory. | Keep old records separate. If the candidate uses Memory it starts empty. |

Determine program identity independently of the comparison in §4. Equal
readers alone never justify `same`. A verified format-only conversion may
retain identity. A host that stores a generation limit separately MAY retain
identity for a change confined to that limit. A host MUST NOT ignore a
changed instruction, binding, rule, data flow or privacy policy when deciding
identity. A storage key that omits any such difference is insufficient.

Check for an existing destination across its history, including unselected
swipes. An empty panel, a tombstone or a short model window does not prove
that a destination is empty. A host that cannot establish a fresh destination
MUST refuse the copy. A previous version can therefore be restored from its
file without importing newer records back into it.

## 4. Check compatibility for copying

Compare the following parts of both validated programs using the JSON
comparison in §1. All must match. If a host cannot establish compatibility
it MUST NOT offer or perform a copy. It MAY decline to copy for stricter
local requirements.

1. **Readers.** Each program must define `memory.functions.project` or
   `panels.editor.source`. Compare the presence of both entry points,
   the editor source name, and the complete named definitions they use,
   including parameters and bodies. Follow every `@name` call recursively
   through all branches. Compare the resulting map by function name.
2. **Constants.** Within those definitions, a reference to `$data.k`
   or any descendant includes the entire top-level constant `k`. A reference
   to `$data` itself includes the entire constants object, including when
   used for a computed lookup. Distinguish an absent key from a JSON null.
3. **Editor.** Compare the ordered [editor fields](panels.md#editor) after
   resolving indirect `max`, `count` and `options` and applying field
   defaults. Include keys, types, required flags, limits, list references
   and complete option maps. Ignore only field labels, help text and the
   `add` and `item` captions. A changed option map can affect both this
   check and the constants check.
4. **Privacy.** Compare the complete privacy objects, treating an omitted
   object as `{}`. Include `spoilers` even when the exchange lists are
   unchanged. A change to either list or to the spoiler notice prevents
   copying. Recheck both sides of any later publication.

For example, increasing the history input from six to eight messages can
leave these readers unchanged. Changing a helper called by the editor's
lookup can make copying unsafe even if both files display the same form.
Compatibility only establishes this structural check. Changed preparation,
reduction or rendering rules can still use the records differently. The
owner must be able to decline the copy.

## 5. Commit, replay and rollback

Recheck ownership, revision, candidate, scope, access and destination at
commit. Bind confirmation to the reviewed choice. Reject a stale decision
and require a fresh review if its assumptions changed. Serialize or reject
conflicting writes, including late results from an earlier revision. Never
trust a file or client assertion of compatibility or storage identity.

For an approved copy, preserve the effect of every accepted patch **at its
original position**, including the order of records, IDs, manual edits,
protected values, evidence, hidden-source rules and null tombstones. Include
each alternate swipe in its own path, even if it is unloaded. A branch
inherits only its selected prefix. Recreate [projection](memory.md#projection)
from that path when needed. Copying the current rows or duplicating a selected
swipe's display mirror would lose these semantics.

A host MAY copy patches eagerly or use immutable snapshots with independent
writes. Later edits to either version MUST NOT alter the other's records.
Ordinary edits, visibility, deletion and path selection still apply to the
underlying story. No update may rewrite conversation text or change the
selected swipe.

Never carry pending runs, uncommitted drafts, request receipts, delivery
markers, channel outputs or model answers into the new program as part of
a copy. Clear queued runs for a replaced program. Leave historical results
attached to their original turns. Ordinary State remains subject to
[Agents 0.1 §8](../0.1/spec.md#8-state-agent-parts-and-agent-records).
Installing, copying, switching paths and restoring a version make **zero
model calls**.

Commit the recipe, selections, permissions and chosen Memory outcomes as
one observable change. Invalidate affected cached views. On cancellation,
stale review, invalid data, a failed copy or storage failure, preserve the
previous installation and all histories. A failed copy MUST NOT silently
become an empty start. Keep the source history available for rollback,
subject to the owner's ordinary retention and deletion choices. A recipe
export MUST NOT contain records, grants or snapshot references.

See the [update cases](../../../tests/agents/0.2/README.md#updating-an-installation)
for the observable results.
