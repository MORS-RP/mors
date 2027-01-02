---
title: Why did that happen? Traces in brief
description: What a MORS trace shows, why "the model ignored my lore" is usually not a mystery, and how a trace can be rebuilt from a saved chat.
---

"The model is random" is the usual answer when a reply goes wrong. It is half true. The reply is random. What the app
assembled for the model is not: even its dice can be replayed from the recorded seed. Until now it was simply
invisible. A **trace** makes it visible.

## Usually it's one of three

A player says "the model forgot that the mill burned down". That is almost never mysterious. Usually it's one of three:

- **A lore entry didn't fire.** Its key was further back than the app scans, it was cooling down, it lost its group to
  another entry, or the lore budget was already full.
- **A preset block didn't run.** Its condition was false, or its switch was off.
- **A regex transform cut the line that mattered** out of the chat history before it reached the model.

A trace names the cause. "The model is dumb" becomes "the entry `mill-fire` stopped at the key check: its key did not
match in the last 4 messages the app scanned". The word is in message 7, so the author raises the scan depth or adds a
key. That is a setting to fix, not magic.

## Rebuilding a trace from a saved chat

A trace can be written in three ways, and it says which one it is:

- **During play** (`recorded`): the app writes the trace as it works. It builds the prompt, sends it, receives the
  reply and updates the chat state, and writes each step down.
- **After the fact** (`replayed`): take a saved chat and the same files (preset, lorebooks, card), and the app runs the
  turn again. Nothing is guessed. Whatever the app cannot decide by itself is recorded as an input and taken from the
  chat or the trace: the model's reply, the random seed, the clock, what the user clicked. The same files and inputs
  give the same trace, in any app that follows MORS.
- **Before sending** (`preview`): "this is what I would send now", without generating anything.

That changes how bugs get found. A player does not have to explain what went wrong: they send the chat, and the
author rebuilds the turn and sees the same picture. A trace can also be shared **without the story's text**:
texts are replaced by their length and a keyed fingerprint, so the structure (which entry, which block, which step,
why) stays readable. Names stay, though: entry ids, variable names like `chat.trust_alex`, numbers and true/false
values can still say a lot about a chat, so look a trace over before you share it.

There are limits, and the trace says when it meets one:

- Updating chat state from a reply needs the reply as the model wrote it. Many chat exports keep only the cleaned-up
  text, with tags like `[MOOD: …]` already removed. For those chats, that part of the trace is marked unavailable; the
  lore and the prompt can still be rebuilt.
- Old continues and swipes that the app never kept cannot be rebuilt either. They are marked, not invented.

## The app or the model?

With a trace, that question finally has an answer. A trace shows what the app assembled and how it got there, before
the app's adapter formats the request for its provider. If the fact is in the assembled prompt, the lore did its job,
and you can look further: at the request the app finally sent, at the instructions around the fact, or at the model,
and now you can show it instead of feeling it. If the fact never reached the prompt, it is the app or its settings,
and the trace says where it was lost.

This is also what makes MORS measurable: two apps that support the same features, given the same chat, files and recorded inputs, must build the same prompt,
so an app can be compared with an app, and a model with a model, one at a time.

A trace explains; it does not make the model predictable. It answers "what did the app assemble for the model, and why".

## Can the same reply come back?

With image models, the same prompt, settings and seed often give the same picture. Text models work the same way in
principle: the reply is drawn from the model's choices with a random seed. In practice you can't count on getting
the same reply twice:

- many hosted APIs take no seed at all, and those that do promise only a best effort;
- even with a seed and no randomness at all, servers batch many requests together, and the order in which the GPU adds
  up numbers changes with the batch. Tiny differences flip a word where two were nearly tied, and from there the reply
  goes its own way;
- the model behind a name is updated from time to time.

A local model on one machine with a fixed seed often does repeat itself exactly. MORS doesn't rely on that. A trace
keeps the model's reply itself as an input, so a replay never has to ask the model again, and the half of the turn
that the app controls is reproducible every time.

## Try it yourself

The [MORS Playground](https://github.com/MORS-RP/mors-playground) is a small MORS engine with a chat and a trace panel
that you run on your computer. Replay a recorded chat (no model needed), or talk to the barkeep of the Lantern yourself
on an open model, and open the trace of any turn: the prompt with the origin of every message, what didn't reach it
and why, what the reply changed. *Regenerate with the same seed* lets you test the point above: with a model and a
setup that honour the seed, the same seed can bring back the same reply, word for word; where it doesn't, the trace
still shows that the prompt was the same.

In SillyTavern, the [MORS for SillyTavern](https://github.com/MORS-RP/SillyTavern-MORS) extension records a trace for
every reply made with a MORS preset or lorebook. Open it from the message's actions to see which blocks ran, which
lore entries matched and how the chat state changed, or download it and open it in the [trace viewer](/trace/).

## Where traces stand

- [Trace 0.3](/spec/trace/0.3/) records the whole turn: lore, preset blocks, transforms and chat state (agents are
  reserved for their own module). It is a draft specification, and it supersedes [Trace 0.2](/spec/trace/0.2/),
  which covered lore only.
- The [trace viewer](/trace/) opens a trace in your browser and explains it turn by turn: the prompt with the origin
  of every message, what didn't reach it and why, and what the reply changed. It also compares two traces.
- A trace shows what the app assembled. To see what an app finally sends, any app, point it at the
  [MORS Bench endpoint](https://github.com/MORS-RP/mors-bench): it records each request the way the provider would receive it.

:::note[Merge says]
You don't read traces by hand. Your app, and the [trace viewer](/trace/), turn them into sentences like the ones above.
:::
