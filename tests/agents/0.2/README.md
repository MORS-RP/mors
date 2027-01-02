# Agents 0.2 test cases

Use the [Promises document](../../../examples/agents/0.2/Promises.mors.agent.json)
unless a case names another example. No API key, network connection or stochastic sampling is needed.

## Memory expressions

The paired cases in [expressions.json](expressions.json) compare
[Logic 0.1 revision 2](../../../spec/logic/0.1/spec.md) with
[ME in Agents 0.2](../../../spec/agents/0.2/spec.md#19-mors-memory-expressions-mors-me). They describe
current results. The [draft migration plan](../../../docs/reference/memory-migration.md)
does not change either set of expected values.

For each case, use a fresh copy of `context` as the JSON object named `ctx`.
Preserve the order of object members in the input, including `ordered-keys`.

- **Logic** — evaluate `logic.source` as a standalone expression with
  read-only root `ctx`, no writes, no random functions and no custom
  functions. Compare the typed result to `logic.expect`. Expect no diagnostics.
- **ME** — add a helper `probe` with `params: ["ctx"]` and `body` equal
  to `me.body` to a fresh copy of Promises. Validate the document. Invoke
  `probe` with the one context object. Compare the result to `me.expect`.
  When `me.absent` is true the result must be missing, distinct from null.
  An isolated interpreter can instead supply equivalent bindings directly.
- Compare each result to **its own** expectation using JSON types and
  values, with arrays in order. Never use a language's coercive equality
  to judge the result. The test ID names the behavior under inspection.
  The two expressions can intentionally differ, for example `default`
  and `coalesce` treat empty text differently.

No test makes a model call or reads a saved chat. `tools/validate.py`
checks the shape, IDs and example documents. A language runner is needed
to verify evaluation. The cases supplement the Logic test table and the
profile and story tests below.

## Profile negotiation

For each item in [profiles.json](profiles.json), start with a fresh document.
An empty path means no change. Otherwise follow the object keys and zero-based
array positions in `path` and set the last member to `value`. Expect `accept`
for the original, `schema` for structural rejection and `semantic` for a
structurally valid document refused by the interpreter. No rejected case may
invoke a model or change storage. `python3 tools/validate.py` checks the
structural boundary. An implementation must also execute the semantic cases.

## Two turns and a fork

Start [the scene](Promises.story.json) with no records, scene_clock set to
06:00, context capacity 8192 and recall set to always. For each turn append
the user and assistant texts under the player and character names. Run the
after phase with that exchange and the previous patches. The fixed model
output is a JSON object containing the supplied `changes` array. Commit
the returned patch to the selected assistant swipe.

1. After each turn the index contains Open, Overdue and Resolved in that
   order. Only the zero-based `tab` from the fixture has a row. Its key is
   P1. Its cells are Bring back the brass key, Ada, Lea, at dawn and `state`.
   Neither quote is present in the index. Explicit reveal of P1 includes
   the current supporting quote.
2. Render with empty recent history. The task is present only after turn
   one. The second update fulfills P1 without creating P2.
3. Switch to an alternate second swipe containing “All was quiet.” and
   supply the same second model output. Unmatched evidence yields an empty
   patch. P1 stays Open there. Switching back restores Kept. Forking at
   turn one yields Open. Replaying a saved choice makes no additional call.
4. On a fresh branch after turn one, protect P1 using the form and submit.
   An automatic update must preserve the protected record. A stale edit or
   a form containing an extra property must fail without writing.

## Exchange

Use the other [example documents](../../../examples/agents/0.2/). Behind
the Scenes can publish to Story Director. Reversing the direction, deleting
either grant or substituting Promises yields no delivery. Only the eligible
current step of a Line is made available, never the later ending or a
one-step mystery. With no source ID, even an apparently valid short key
must yield no data in a 0.2 receiver.

## Updating an installation

Use [updates.json](updates.json) with the [update rules](../../../spec/agents/0.2/spec.md#22-updating-an-installed-agent).
For each case, make **two independent copies** of the named 0.2 example
(default `Promises`). Apply `before`, if present, only to the installed copy
and `after` only to the candidate. Each edit assigns `value` at `path` as in
the profile cases, or deletes the named member when `remove` is true.
Validate both documents. For `update-no-change` also reverse the order of the
candidate's top-level members and change indentation. Preserve array order.

Supply `selections` (default `{}`) and whether a separate destination has
history (`existing`, default false). Compare only the fields in `expect`.
`mismatch` refuses replacement, `unchanged` performs no write and `update`
offers review. `changed` names changed top-level fields, `options` contains
only retained explicit choices and `reset` lists dropped keys. Compare key
lists as sets. These are test labels. An implementation can expose the same
decisions through its own interface. An implementation that declines the
optional copy operation must still isolate history. The repository validator
checks fixture construction and schema validity. A runner must check the
decisions and the following storage behavior independently.

### Storage, authorization and replay

Use `update-history` with the two turns and alternate swipe above. Install
the six-message version first. Save the original recipe separately. Use
fresh installations for independent cases. Review, commit, rollback and
inspection must log zero model calls. No preview includes a quote or row.

1. Cancel the review. The installation, selection and both histories stay
   unchanged. Repeat and confirm replacement alone. The eight-message
   version has no P1. Restoring the six-message file reopens P1 as Kept on
   the original second swipe and Open on the alternate.
2. With a fresh destination, explicitly copy instead. Keep the alternate
   unloaded during the update. The new version projects Kept on the original
   swipe and Open on the alternate and on a fork at turn one. Only authorized
   reveal gives the matching evidence. The narrator still gets the task on
   the Open path with `recall` set to `always`.
3. Edit and pin P1 on the new alternate. Restore the earlier file. The
   original task and protection flag survive. Edit that original, restore
   the newer file and check that its separate edit and pin survive too.
   A copy request into either existing destination must fail. A different
   story or owner cannot see either version's P1.
4. In a separate run, store `{"P1":null}` on one later swipe and leave its
   sibling without a patch. After copying, only the sibling shows P1.
   Switching paths and returning reproduces the same result. A pending
   manual run and an old delivery marker never become a run or delivery
   for the candidate.
5. Change the installed document, target story, permissions or destination
   between preview and confirmation. Separately simulate a failed write.
   In each case reject the stale or failed operation, preserve the current
   state and never silently retry without a copy. Submitting `copy=true`
   for an incompatible case must fail even if the client claims a match.
6. Verify a format-only conversion per §3 of the draft. It may keep the
   same program history. Compare with `update-spoilers-only`, where the
   same exchange lists do not establish an unchanged disclosure policy.
   With two Core-only recipes, an instruction edit yields `none` and offers
   no Memory copy. A higher call ceiling requires renewed authorization.

## Local projection and optional questions

Load [Lucien](../../../examples/agents/0.2/Lucien.mors.agent.json) with no
provider or roles. Replay [local.json](local.json) from an empty path.
Append each nonempty user message and the assistant reply. Run after the
reply and compare the entire patch including omitted keys. Append that patch
to the selected swipe before the next turn. Expect six local steps and zero
model calls, including no fitting or provider setup. Rerunning from the same
prefix MUST reproduce the same patch. After turn three the first two widgets
read B and 22. Replace the third turn with an unrelated exchange and those
widgets must read C+ and 17. Discarding editor metadata must not change results.

For a hybrid implementation, insert an ask before the final step. Prepare
a skip when no candidate exists. Check that the answer key is absent,
a valid negative Boolean remains false, and a malformed or truncated answer
returns no patch. No intermediate value may appear in ordinary trace data.
