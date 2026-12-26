---
title: Help shape MORS
description: MORS is an early draft. The most useful thing you can do now is show where it gets your app, your files or your workflow wrong.
---

MORS is an early draft, and its decisions are still open. The most useful thing you can do right now is show where it
gets your app, your files or your workflow wrong. You don't have to promise to implement anything.

## Pick what fits

| You are | Try this | Time |
|---|---|---|
| A preset or lorebook author | Drop a file you use into the [checker](/check/), look at "Doesn't carry over", and tell us what you can't live without. | 5–15 minutes |
| An app developer | Compare one part of the rules with what your app does: lore activation ([Lore §6](/spec/lore/0.1/)), prompt assembly ([Preset §8](/spec/preset/0.1/)), or state on swipes ([State §8](/spec/state/0.1/)). Or run one [conformance case](https://github.com/MORS-RP/mors/tree/main/tests) against your code. | 15–30 minutes |
| Someone who wants a say | Join the editors: look at every change from your app's side, and help decide when a discussion doesn't settle. | As much as you like |

## What helps most

- **A real file MORS can't express.** A preset, a lorebook or a card that loses something on the way in. Even a small
  piece of one is enough.
- **An app that does it differently.** Your app scans lore, orders entries or keeps state another way, and has a good
  reason to. That becomes a documented native behaviour on equal terms, or a change to the rule.
- **A rule that makes things worse.** A case where following MORS gives your users a worse result than what they have
  today.
- **A test your engine fails.** If you think the test is wrong, that is a finding too.

Agreeing helps less than you would think. Disagreeing, with an example, is the most valuable thing you can send.

## Where the drafts need you most

- [MORS State 0.1](/spec/state/0.1/): story state that follows swipes, edits and branches.
- [MORS Chat 0.1](/spec/chat/0.1/): one portable file for a chat, and its branches.
- [MORS Lore 0.2](/spec/lore/0.2/): lore conditions and effects on state.
- MORS Agents 0.1, a first draft under review:
  [pull request #21](https://github.com/MORS-RP/mors/pull/21).

## Where to write

- [Issues in the repository](https://github.com/MORS-RP/mors/issues): for anything public, from a typo to a disagreement.
- [hello@mors-rp.org](mailto:hello@mors-rp.org): for anything you'd rather not post.
- [GOVERNANCE.md](https://github.com/MORS-RP/mors/blob/main/GOVERNANCE.md): what editors do and how decisions are
  recorded.

MORS has one founding editor today, who also builds one of the many roleplay apps. The goal is a group of editors from
different apps before anything is called stable. Every accepted or rejected proposal gets a short written decision.

:::note[Merge says]
You can write in English, Russian or Ukrainian.
:::
