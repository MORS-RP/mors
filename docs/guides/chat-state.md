---
title: Presets that remember
description: Chat state in MORS presets, what happens to it on swipes and branches, and the three state levels S0, S1 and S2.
---

Some presets remember things during a chat: the tavern's mood, the rumours heard so far, how many times the guest
came back. This page explains how that memory works in MORS, why swipes make it hard, and what the **state level** of
an app (S0, S1 or S2) tells you.

## What a preset can remember

The values a preset remembers are its **chat state**. They come from three places:

- **Captures** read a tag the model wrote in its reply, such as `[MOOD: tense]`, and store the value. The tag can be
  removed from the reply, so readers never see it.
- **Blocks** can change a value while the prompt is built, for example count a visit:
  `{{#set chat.visits = chat.visits + 1}}`. The change counts once the reply is accepted.
- **Stable picks** choose something once and keep it for the whole chat, such as the name the barkeep calls you.

Every value has a starting value that the preset declares. Values a preset only needs during one turn (`turn.*`)
start fresh every turn and are not chat state.

## Why swipes make it hard

Say the model ends a reply with `[MOOD: furious]`. You don't like the reply and swipe. The new reply says
`[MOOD: calm]`. Which mood is right now?

The story says **calm**: the furious reply is no longer part of it. But an app that simply stores every value it
sees may keep **furious**, or whatever came last. The same goes for regenerating, deleting messages, going back to
an older swipe, or branching the chat: the value can belong to a version of the story that no longer exists. A visit
counter that goes up on every regeneration is the classic symptom.

MORS defines the right answer: the state for a chat is what the messages of the version you are looking at recorded,
in order. Each reply
keeps a small record of what it changed (its *commit*); the state is those records applied from the start of the
chat. Switch to another swipe, and that swipe's record counts instead.

## The three state levels

Not every app can keep that promise yet. The state level says how far an app goes.

| Level | What the app does | On a swipe, regeneration, deletion or branch |
|---|---|---|
| **S0, no state** | Runs the preset, but remembers nothing. Every value stays at its starting value. Tags are still removed from replies, and stable picks choose anew every time. | Nothing to go wrong: nothing is remembered. |
| **S1, chat state** | Remembers values from turn to turn. | Values from discarded replies may stay behind. The app has to say that it works at S1. |
| **S2, follows the story** | Remembers values, and they always match the version of the story you are looking at. | Always right: the values are exactly what the messages you see produced. |

How an S2 app does it is up to the app: it can save the state after every reply, or replay the records, or
recompute. The result is what counts.

:::note[Merge says]
A preset still runs in an app with a lower level. The app reports that it can't keep the state the way the preset
asks (a `state.level` warning), so you can tell why a value looks wrong.
:::

## For creators

**Say what your preset needs.** In `requires`, write the lowest level your preset works with:

```json
"requires": { "state": "S2" }
```

- Choose **S2** when a wrong value would break the story: counters, inventories, relationship scores.
- Choose **S1** when an occasional leftover from a swipe does no harm, like a mood that changes often anyway.
- Without `requires.state`, you say the preset works even at S0, with every value at its starting value: it uses
  no chat state, or treats it as a bonus.

**Write good starting values.** At S0 every value keeps its starting value, so make that value read well in the
prompt. In the example preset Lantern, the mood starts as `quiet`, and a reader in an app without state gets
"The tavern's mood is quiet." rather than an empty sentence.

**Editing a message usually doesn't change the state.** State follows the changes recorded with each message, not a
fresh reading of its current text. Most edits fix a typo, and the tag a capture read is usually gone from the text
already, so MORS doesn't recompute everything on edit. The exception is a tag that stays in the text, such as a status
block the preset keeps in the message (a capture with `strip: false`): change `[GOLD: 100]` to `[GOLD: 10]` there,
and the app reads it again. To change a value through the text otherwise, write the tag into the message (for example
`[MOOD: cheerful]`) and use the app's **reprocess** action on that message; every S2 app has one.

**Changing a value yourself.** Apps can let you change a value directly. In an S2 app the change is kept with the
message it was made on: by default it holds whichever swipe of that message you choose, so a correction doesn't
vanish when you swipe, and the app may let you keep it for one swipe only. It goes away if you go back to before that
message. You can also lock a value, so the story doesn't change it again; a good app shows the lock next to the
value, so a forgotten lock doesn't look like a story that stopped updating.

**Names.** A preset can keep one record per character and let the story reach it by any of its names: "the captain",
"Resha" and "Resha Helios" all reach the same record. When a name could mean two people, MORS makes a new record
instead of guessing, and the app can offer to merge them.

The [checker](/check/) shows the level a preset asks for next to the parts of MORS it uses, for example
"State (S2 or better)". When it turns a MORS preset into a SillyTavern preset, the values go into SillyTavern's chat
variables, which is level S1: they carry over from turn to turn, but a swipe doesn't undo them. Captures that set a
value become SillyTavern regex scripts that fill the variable from the reply; captures that count or change lists
don't carry over, and the checker says so. To keep history-correct state (S2) in SillyTavern instead, run the
MORS preset itself with the [MORS for SillyTavern](https://github.com/MORS-RP/SillyTavern-MORS) extension.

## For app developers

Claim the level your chats actually reach, as part of your conformance statement:
"MORS Preset 0.1: Core, Logic, State (S2), Transforms (portable)". The State profile needs S1 or S2; an app without
it runs presets at S0. A library that is history-correct for any history it is given, but is not yet wired into a
product's chats, may say "State (S2, library only)".

The exact rules are in the Preset specification: the state model and commits in
[§9](/spec/preset/0.1/#9-state), the levels in [§9.6](/spec/preset/0.1/#96-state-levels), edits and reprocessing in
[§9.7](/spec/preset/0.1/#97-edits-and-reprocessing), and the warnings `state.level` and `state.unsupported` in
[§14](/spec/preset/0.1/#14-diagnostics).
