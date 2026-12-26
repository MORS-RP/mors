# Ferry Ledger: a MORS State example

A synthetic story ledger for [MORS State 0.1](../../spec/state/0.1/spec.md) (draft). Written for the spec; free to copy
(CC0 1.0). The user plays a passenger on the Wren, a small ferry on a misty river called the Reach; Odile pilots it,
Brann keeps the toll post.

| File | What it is | Checked against |
|---|---|---|
| [`ferry-ledger.preset-state.json`](ferry-ledger.preset-state.json) | the State members of a preset (`org.mors-rp.examples.ferry-ledger`): the members that sit at a preset's top level (spec §15.1) | `$defs/HostDeclarations` |
| [`the-reach.lore-fragment.json`](the-reach.lore-fragment.json) | a lorebook fragment in the shape the spec proposes for MORS Lore 0.2 (§15.2, §17.2): `book.state`, group and entry conditions, entry effects | `book.state` against `$defs/BookState`, each `effects` against `$defs/Effects` |
| [`ferry-ledger.card-seeds.json`](ferry-ledger.card-seeds.json) | the seeds a character card carries as its extension `mors_state` (§9.2) | `$defs/CardSeeds` |
| [`ferry-ledger.state.json`](ferry-ledger.state.json) | a `mors.state` document: the head of the short chat below, with its log (§12) | the schema's root |

`tools/validate.py` checks all four. The preset and the lorebook are fragments: they hold only what State adds, so
they are not complete MORS documents.

## What the preset declares

- `clock`: a text with `max_length`. The model moves it with `[CLOCK: …]` (only the last tag of a reply counts,
  `matches: "last"`); the user can set it with `[CLOCK= …]` in their own message (a capture with `source: "user"`).
  Its `instructions` and `examples` tell the model how to report it; a preset block puts them in the prompt with
  `state_instructions('chat.clock')` (spec §3.9).
- `facts`: a list capped at 6 items, `drop_oldest`, `unique`. `[FACT+ …]` pushes; `[FACT~ old -> new]` replaces in
  place and pushes the new fact, which `unique` drops again when the replace found the old one.
- `wants`: a map with keys folded to lower case and aliases (`the ferrywoman` → `odile`). `[WANT+ who | what]` writes
  `chat.wants[$1]`, a key taken from the reply; `[WANT- who]` deletes it.
- `voices`: a map written with a structured value, `{ "$1": "$2" }`, so a quote in a name cannot break any JSON.
- `tension`: a number from 0 to 10, integer, at most 2 per commit (`max_step`), with labelled ranges.
- `odile_trust`: an ordered scale; `[TRUST Odile: +1]` moves it one step, and `[TRUST Odile = friendly]` sets it
  (the `trust_set` capture), which fails when the word is not on the scale.
- `heron_seen`: written by the lorebook (`writers: ["lore"]`); `trusts_heron`: a judge's verdict with `fallback: false`.
  No judge runs in this chat, so every greeting and reply commit records the fallback in its `fallbacks` part (§3.6).
- A migration from version 1, which called the clock `time` and had trust values `cold` and `warm`.

## The lorebook

The Reach owns the namespace `reach` (`crossed`, `heron_revealed`, `tolls_paid`, `river`) and reads four of the
preset's variables (`uses`). It keeps the river with a capture of its own: `[RIVER: slack]` sets `state.reach.river`.
Its captures run after the preset's, each on its own, and the commit records each one that applied as a capture
record with the book's `binding` (§6.6, §7.1). `first_crossing` fires once (it is `always`, while `not state.reach.crossed`) and records the
crossing as an effect. `heron_rumour` stops once the secret is told; `heron_truth` needs Odile's trust at `friendly`
or above and tells it, setting `state.reach.heron_revealed` and the preset's `chat.heron_seen`. `toll_brann` belongs
to the group `toll_scenes`, which is off while `chat.tension` is below 4. `night_crossing` fires at most twice, at
night (`activations('night_crossing') < 2`).

## The chat

Tags are shown in the text as the model or the user wrote it; the stored messages have them stripped, except the tag
of a capture that failed.

1. **m0, greeting**, two swipes. Swipe 0 (active), greeting 0: *The fog lifts off the Reach in rags. Odile ties the
   Wren to the toll post and looks at you as if you already owe her money. [FACT+ The ferry is called the Wren.]* Its
   commit: the card's seeds for greeting 0 (`tension` 2), a greeting capture (the fact) and the verdict's recorded
   fallback. Swipe 1, greeting 1, has no tags; its seeds would start the story at night with `tension` 5 and Odile
   `wary`.
2. **m1, user**: *I hand Odile two coins for the crossing. [CLOCK= Day 1 · 06:15]* The user capture sets the clock and
   belongs to this message, so regenerating the reply keeps it.
3. **m2, assistant**, two swipes. Lore activation read the snapshot after m1: `first_crossing` was admitted (its
   effect is the lore part of both swipes); `toll_brann` matched "toll" but stopped at eligibility (`state_condition`:
   tension 2 < 4); `night_crossing` stopped too (the clock says morning).
   - Swipe 0: *Odile pockets the coins without a word. [TENSION: +3] [WANT+ Brann | the toll in silver]* Had it stayed,
     tension would read 4, not 5: `max_step` 2 clamps the change against the baseline.
   - Swipe 1 (active): *Odile counts the coins twice, then shakes her head. "Brann takes silver now. Copper sinks." Out
     on the toll post a heavy man lifts a hand.* followed by *[TRUST Odile = fond] [VOICE Odile | #6b8f71] [VOICE Brann
     | #8a5a2b] [WANT+ The Ferrywoman | to see the open sea] [FACT+ Brann the toll-keeper takes silver only.] [TENSION:
     +1] [CLOCK: Day 1 · 06:40] [TOLL: +1] [RIVER: slack]*. The want is recorded under the key as captured, `"The
     Ferrywoman"`, and lands on `odile` when it is applied. `[TOLL: +1]` writes `state.reach.tolls_paid`, which the
     lorebook lets the preset write. `fond` is not on Odile's scale, so `trust_set` fails on its own (`not_in_enum`,
     listed in `capture_errors`): its tag stays in the stored text, *… lifts a hand.* then *[TRUST Odile = fond]*,
     while every other capture applies and strips its tag, the book's `river` included. The commit holds one capture
     record per capture that applied, in capture order (`fact_add`, `want_open`, `voice` with both of its matches,
     `clock`, `tension`, `toll`, then the book's `river` with `"binding": "reach"`); on replay each record applies all
     or nothing on its own (§8.1).
   - Then the user set Odile's trust to `friendly` in the status panel and locked it: one manual commit on swipe 1,
     with a `set` and a `lock`. While the lock holds, a `[TRUST Odile: +1]` in a later reply is skipped
     (`state.locked`) instead of moving her trust.
4. **m3, user**: *Ask her about the heron carved on the bow.* No tags; its capture part is empty (`"captures": []`). The next reply's lore
   activation admits both `heron_truth` (trust is `friendly`) and `heron_rumour`: the secret is told in that turn, and
   an effect is never visible to activation in the turn that makes it. From the turn after, only `heron_truth` can
   fire, and `first_crossing` no longer does.

The head in `ferry-ledger.state.json` is the replay of the log by spec §8.1: start seeds, the greeting's commit, then
m1, m2 (swipe 1) with its manual commit, and m3. Its `locked` lists `chat.odile_trust`.
