# 0012. Updating agents with compatible Memory

Draft for review, 2027-01-01. No acceptance or release is implied.

**Problem.** An author improves how a tracker recognizes a missed deadline.
The owner wants to keep promises from earlier turns, including an alternate
reply on which the key never arrived. Importing the same ID cannot establish
that the file can read those records safely or that the owner trusts it.

**Proposal.** Keep the operation in the host. Require an exact ID and key
match, review changed access and controls, and obtain a separate choice for
each proposed copy. Compare record readers, their dependencies, editor fields
and privacy. Existing destinations take priority over new copies. Preserve
each patch on its original path and allow later edits to diverge.

**Alternatives.** Replaying the whole chat would incur calls and could change
the story's records. Saving only the currently visible list loses alternate
swipes and deletions. A recipe-supplied migration would require a separate
trust decision before running new logic against existing private data.

**Experience.** Uzvar copies records in local story storage. RoleCall uses
snapshots with independent writes in a chat and preset binding. Both use a
shared planning library, so this is evidence for two storage strategies only.
See the [draft rules](../spec/agents/0.2/spec.md#22-updating-an-installed-agent) and
[conformance cases](../tests/agents/0.2/README.md#updating-an-installation).
