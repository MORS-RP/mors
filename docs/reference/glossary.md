---
title: Glossary
description: The words used in MORS guides and specifications, in plain language.
---

**App, engine.** A roleplay frontend or harness that reads MORS files and builds prompts from them.

**Assembled prompt.** The messages a MORS engine builds for a turn, before the app formats the request for its
provider. A trace records it; what the provider finally receives may differ in formatting.

**Block.** One piece of a preset: a paragraph of instructions, the character description, the chat history.

**Budget.** How much room lore may take in the prompt. When there is more lore than room, some entries are left out.

**Capture.** A rule that reads a tag the model wrote in its reply (for example `[MOOD: tense]`) and stores the
value in the chat state.

**Chat state.** Values a preset remembers during a chat, such as a mood or a list of rumours. In an app at state
level S2 they follow swipes and branches correctly. See [Presets that remember](/guides/chat-state/).

**Choice, toggle.** Kinds of preset options: pick from a list, or switch on and off.

**Depth.** Where an entry or block is inserted into the chat history, counted from the latest message.

**Entry.** One piece of a lorebook: a title, keys, and the text that goes into the prompt.

**Group.** Entries that compete with each other; only one of them gets in.

**Key, secondary key.** Words that make an entry fire when they appear in the chat; secondary keys add conditions.

**Lorebook, book.** A collection of entries about a world, a character or a setting (also called World Info).

**Merge.** The walrus on the home page, MORS's mascot. Notes titled "Merge says" point out practical details.

**MORS Logic.** The small template language of MORS presets: `{{#if}}`, values, simple functions. Every template
finishes, and none can reach your files, network or system.
It has its own specification, [MORS Logic 0.1](/spec/logic/0.1/); the guide is
[Conditions and values](/guides/logic/).

**MORS Memory Expressions (MORS ME).** The JSON expression language of the Agents 0.2 Memory profile.
Functions can turn a model's answer into proposed record changes, group rows for a panel or select a
reminder for the narrator. See [the Promises walkthrough](../guides/memory-expressions.md)
and [the language reference](../../spec/agents/0.2/spec.md#19-mors-memory-expressions-mors-me).

**Option.** A question a preset asks its readers; the answers change which blocks run and what they say.

**Order, priority.** Order says where an entry goes; priority says which entries survive when the budget is full.

**Outlet.** A place for lore that you name yourself, such as `secrets` or `weather_report`, in addition to the
standard places (see *slot*). It works in two halves:

- in the lorebook, an entry says "send me to the outlet `secrets`";
- in the preset, a block says "the outlet `secrets` goes here", for example right before the reply.

The entry then appears exactly where the preset put the outlet. If a preset has no block for that outlet, the entry is
left out on purpose: you hid that text behind an outlet so that it shows up only there. An outlet is not a macro. In
SillyTavern you write `{{outlet::secrets}}` inside a prompt; in MORS the preset has a block for it instead, and the
[checker](/check/) creates that block for you when it converts a SillyTavern preset.

**Portable.** Behaviour defined by MORS that every conforming app follows. Behaviour specific to one app is
documented separately as native.

**Preset.** Everything that turns a character card, lore and chat into the messages sent to the model. Some character
formats use the word for something else, a saved combination of a character's variants; in MORS it always means
the prompt preset.

**Profile.** A named set of features an app implements, such as Keyword or Extended for lorebooks.

**Slot.** One of the standard places for lore in the prompt that every preset knows: before or after the
character description, around the example dialogues, next to the Author's Note, at a depth in the chat, and a few
more. A lorebook entry picks its slot; the preset decides where each slot goes. If a preset leaves a slot out, its
entries go after the character description instead, so nothing is lost. Outlets are the slots you name yourself.

**State level.** How well an app keeps chat state: S0 remembers nothing, S1 remembers but swipes can leave traces
behind, S2 always matches the version of the story you see. See [Presets that remember](/guides/chat-state/).

**Trace.** A record of what happened on a turn: which entries fired, which were left out, and why.

**Transform.** A find-and-replace rule (a regex script) that changes what the reader sees, what the model sees, or
what is stored.
