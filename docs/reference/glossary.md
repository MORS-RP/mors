---
title: Glossary
description: The words used in MORS guides and specifications, in plain language.
---

**App, engine.** A roleplay frontend or harness that reads MORS files and builds prompts from them.

**Block.** One piece of a preset: a paragraph of instructions, the character description, the chat history.

**Budget.** How much room lore may take in the prompt. When there is more lore than room, some entries are left out.

**Capture.** A rule that reads a tag the model wrote in its reply (for example `[MOOD: tense]`) and stores the
value in the chat state.

**Chat state.** Values a preset remembers during a chat, such as a mood or a list of rumours. In MORS they follow
swipes and branches correctly.

**Choice, toggle.** Kinds of preset options: pick from a list, or switch on and off.

**Depth.** Where an entry or block is inserted into the chat history, counted from the latest message.

**Entry.** One piece of a lorebook: a title, keys, and the text that goes into the prompt.

**Group.** Entries that compete with each other; only one of them gets in.

**Key, secondary key.** Words that make an entry fire when they appear in the chat; secondary keys add conditions.

**Lorebook, book.** A collection of entries about a world, a character or a setting (also called World Info).

**MORS Logic.** The small template language of MORS presets: `{{#if}}`, values, simple functions. It can't run code.

**Option.** A question a preset asks its readers; the answers change which blocks run and what they say.

**Order, priority.** Order says where an entry goes; priority says which entries survive when the budget is full.

**Outlet.** A named place for lore that a preset positions; an entry in an outlet appears only where the preset puts
it.

**Portable.** Behaviour defined by MORS that every conforming app follows. Behaviour specific to one app is
documented separately as native.

**Preset.** Everything that turns a character card, lore and chat into the messages sent to the model.

**Profile.** A named set of features an app implements, such as Keyword or Extended for lorebooks.

**Slot.** A position for lore in the prompt, such as "before the character" or "after the character".

**Trace.** A record of what happened on a turn: which entries fired, which were left out, and why.

**Transform.** A find-and-replace rule (a regex script) that changes what the reader sees, what the model sees, or
what is stored.
