# Agents 0.2 test cases

Use the [Promises document](../../../examples/agents/0.2/Promises.mors.agent.json)
for both files. No API key, network connection or stochastic sampling is needed.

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
