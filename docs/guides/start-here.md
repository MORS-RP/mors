---
title: MORS in two minutes
description: What MORS is, what it changes for lorebook and preset creators, and what you need to do today.
---

**MORS** (Measurable Open Roleplay Standard) is an open **file format** for lorebooks and presets, with the rules for
**how roleplay apps must read it**. It doesn't change what you write in your files, only how they are written down,
so that a file made in one app works the same way in another that supports the same features, and so that you can
always find out why something happened.

## The problem it solves

Every roleplay app speaks its own dialect. The same lorebook can trigger different entries in two apps, because they
scan a different number of messages, treat "whole words" differently, or cut a different entry when the budget is
full. Popular presets get rewritten by hand for every app, and the copies drift apart.

MORS writes down one set of rules, with tests. Apps that support the same features follow the same rules: the same
chat, files and recorded inputs give the same prompt. Where an app supports less, it says what it leaves out.

## What changes for you

- **Your files travel.** Export from one app, import into another: what both apps support behaves the same, and what
  doesn't carry over is listed, never dropped silently.
- **Choices are declared.** Instead of "turn on exactly one of these five blocks", your preset asks readers a
  question and shows them a form. See [Declare your choices](/guides/preset-options/).
- **No surprises.** The rules are precise, and even the dice can be replayed: given the same files, chat, settings and
  recorded inputs (such as the random seed), apps make the same decisions.
- **You can see why.** A trace shows, for every lore entry on every turn, whether it reached the prompt and, if not,
  where it stopped. See [Why did that happen?](/guides/traces/).
- **Templates have limits.** Preset and lorebook templates cannot access your files, network or system.
  [Agent Memory rules](memory-expressions.md) work on data supplied by the app. Before enabling an agent,
  review which inputs the app will send to a model.

:::note[Merge says]
I'm Merge, the walrus on the home page; my notes point out practical details throughout the guides. You don't have
to write MORS by hand. Your app will export it, and the [checker](/check/) will tell you if anything
won't carry over.
:::

## What MORS is not

- Not a new app, and not a hub. MORS is a shared language between the apps you already use.
- Not owned by one app. Any app can implement it, open or closed source, for free.

For the modules, the plans and how MORS is run, read [What is MORS](/guides/what-is-mors/).

## What to do today

MORS is a **draft**. Nothing breaks if you ignore it for now. If you want to get ready:

1. Read [A lorebook that travels](/guides/lorebooks/): a few habits make your books portable already today.
2. Read [Declare your choices](/guides/preset-options/) if you write presets with lots of switches, and
   [Presets that remember](/guides/chat-state/) if your preset tracks moods, counters or inventories.
3. Drop a book or preset you already have into the [checker](/check/). It reads SillyTavern files and character
   cards too, and points out the settings that behave differently from app to app.
4. Working with an AI agent? Give it [the instructions for creators](/agents/creator/): it converts your preset or
   lorebook and asks you which switches belong together.
5. Keep the [glossary](/reference/glossary/) at hand for the words used here.
