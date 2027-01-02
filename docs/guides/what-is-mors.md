---
title: What is MORS
description: MORS in detail. Why it exists, the modules that exist today and the ones planned, the tools you can use now, how to start as a creator or as an app developer, and how the standard is run.
---

**MORS** (Measurable Open Roleplay Standard) is an open standard for the **file format** of roleplay files: how a
lorebook or a preset is written down, and how an app must read it. It starts with lorebooks and presets, the files
that differ most from app to app today.

MORS doesn't touch what you write in those files. Your prompts, entries, style and choices stay yours; MORS only
makes sure that the same file means the same thing in every app that follows it.

This page is the long version. For the short one, see [MORS in two minutes](/guides/start-here/).

## The problem

A lorebook or a preset is written for one app. In another app it may still load, but it behaves differently: other
entries fire, the budget cuts other text, a switch means something else, a variable is lost. Creators rewrite popular
presets by hand for every app, the copies drift apart, and when something goes wrong nobody can say why.

MORS writes down one set of rules for these files, with tests, so that:

- **a file made in one app works the same in another**, and when it can't, you are told exactly what is lost;
- **you can see why something happened**: which lore entry reached the prompt on which turn, and which didn't;
- **apps can be compared** on the same input, the way the "M" in the name promises.

MORS is not an app, not a hub and not a company. It is a set of documents, tests and free tools that any app can
use, open or closed source.

## It started with a benchmark

Which roleplay app still remembers a character's promise after 500 messages? Which one finds the seven entries that
matter in a lorebook of two hundred, and leaves the rest out? Which one keeps a story straight through swipes, edits
and branches?

Comparing models doesn't answer these questions. Many of the failures people blame on the model (a forgotten fact, a
character who drifts, a scene that loses track of who holds what) come from the software around it: what the app puts
in front of the model, when, and in what shape. Nobody measures that software on its own.

MORS began as an attempt to measure it. Its author already runs
[RP-Bench](https://github.com/LeviTheWeasel/rp-benchmark), a public benchmark of how well models roleplay; what was
missing was the other half, the app. To compare apps fairly, they need the same material, the same conversation
replayed, and a way to see what each one did with it. That takes portable files, behaviour written down precisely,
and a shared record of every decision, and those became the first MORS specifications.

Portable files are useful on their own, and that is where MORS starts. The longer goal is a benchmark that holds the
model fixed and compares the apps around it, so that a better memory, better lore retrieval or better context
management can be shown rather than claimed. It will not ask apps to work the same way inside: an app that builds its
own index, summarises or hands the work to an agent can take part through an adapter, and is measured by what it puts
in front of the model and what that costs.

The first pieces exist already. The [MORS Bench endpoint](https://github.com/MORS-RP/mors-bench) records the request any app sends to a model. A first
scenario, [memory-distance-01](https://github.com/MORS-RP/mors-bench/tree/main/scenarios/memory-distance-01), checks whether a fact from the first message still reaches the model 10 to 250
messages later, next to the same kind of fact kept in a lorebook.

## The modules

MORS is split into modules, so that each part can be adopted on its own. Every module is a **draft** today: it can
still change, and feedback now shapes it.

| Module | What it describes | Version |
|---|---|---|
| [Lore](/spec/lore/0.1/) | lorebooks (world info): entries, keys, when an entry fires, where its text goes, budgets; [0.2](/spec/lore/0.2/) adds conditions and effects on chat state | 0.1, draft; 0.2, first draft |
| [Preset](/spec/preset/0.1/) | turning a card, lore and chat into the messages sent to the model: options, blocks, logic, chat state, regex rules | 0.1, draft (revision 19) |
| [Logic](/spec/logic/0.1/) | MORS Logic, the small template language presets use for conditions and values; its own module so that other modules can use it too | 0.1, draft |
| [Trace](/spec/trace/0.3/) | a record of one turn: which lore reached the prompt, how the prompt was built, what the reply changed, and why | 0.3, draft |
| [State](/spec/state/0.1/) | story state that presets and lorebooks share: typed values filled from replies, user messages and greetings, kept right across swipes, edits, deletions and branches | 0.1, draft |
| [Chat](/spec/chat/0.1/) | a portable file for a chat: swipes, state and lore records, each branch as a file of its own (or all in one bundle), so a long chat can move between apps | 0.1, draft |
| [Agents](/spec/agents/0.1/) | background helpers (trackers, chroniclers, memory keepers) as files any app can host, with the permissions you give them and a record of what they did | 0.1, first draft |

### Lore

A MORS lorebook is a list of entries with keys, conditions and a place in the prompt. The specification defines how
an app decides which entries fire, in which order, what happens when the budget is full, and how entries chain into
each other. Apps say how much they implement:

- **Core**: entries with text; the app chooses them by its own means (for example retrieval);
- **Keyword**: keys, secondary keys, scan depth, order and priority, budgets: what most apps do today;
- **Extended**: regex keys, groups, probability, timers, recursion, insertion at a depth, named outlets.

The behaviour of today's apps that differs from the portable rules is written down too, so a book can be moved
between them knowingly. Read [A lorebook that travels](/guides/lorebooks/) for the habits that already help.

### Preset

A MORS preset describes how the prompt is built: blocks of text in order, the character card, persona, lore and chat
history in their places, messages inserted at a depth. On top of that:

- **Options**: the questions a preset asks its readers (point of view, length, which narrators), shown as a form
  instead of "switch on exactly one of these blocks". See [Declare your choices](/guides/preset-options/).
- **MORS Logic**: a small template language for conditions and values. It always finishes, gives the same result
  for the same input, and can't run code or reach anything outside the preset. It has its own specification,
  [MORS Logic](/spec/logic/0.1/), so that other modules can use the same language. See
  [Conditions and values](/guides/logic/).
- **Chat state**: values a preset remembers during a chat, filled from the model's replies (captures) or by the
  preset itself, kept right across swipes and branches. See [Presets that remember](/guides/chat-state/).
- **Transforms**: find-and-replace rules for what the reader sees, what the model sees, or what is stored, like the
  regex scripts apps have today.

Apps claim parts of it in the same way: Core, Logic, State (at a level S1 or S2), Transforms.

### Trace

A trace is a record of one turn: for every lore entry, whether it reached the prompt and, if not, at which step it
stopped and why ("its key didn't match", "the budget was full", "it lost its group"); where each message of the
prompt came from and why a preset block did or didn't run; and what the reply changed in the chat state. Two apps
that produce traces for the same input can be compared line by line. This is also how MORS checks itself. A trace can be rebuilt later
from a saved chat: see [Why did that happen?](/guides/traces/).

### State

State is what a preset or a lorebook remembers during a chat: a mood, a counter, an inventory, who trusts whom. Its
values are declared with their type and limits, filled from the model's replies, the user's messages or the greeting,
and kept right whatever the user does: choosing another swipe, editing or deleting an old message, starting a branch.
The reader can lock a value so the story stops changing it. Lorebooks can read it (an entry that fires only at night)
and write it (an entry that marks a secret as told). See [Presets that remember](/guides/chat-state/).

### Chat

A chat file holds one path of a chat in a portable document: every message with its swipes, the records state and
lore need, and references to the card, preset and lorebooks it was played with. A branch is its own file that names
where it forked, and a bundle carries a whole story with all its branches. SillyTavern's chat files convert to it and back without losing a line.

## What is planned

These are directions, not dates. Each will start as a draft that anyone can comment on.

- **Instruct and text completion**: the formats used with local models (templates, stop strings, sequences).
- **Display and interactive output**: how a reply can show trackers, cards or choices without code in the file.
- **An agent interface**: how background helpers (summarisers, chroniclers, memory keepers) read and write a chat in a
  way any app can host. Its [first draft](/spec/agents/0.1/) is out for review; agents keep their memory in MORS
  State, like presets and lorebooks.
- **Character cards**: how cards, lorebooks and presets fit together, building on Character Card V3 rather than
  replacing it.
- **A benchmark** that measures the app (how it builds prompts and uses lore) separately from the model. Its first
  tools are out: see [It started with a benchmark](#it-started-with-a-benchmark).

## Tools you can use today

You don't have to write MORS by hand, and nothing has to change in your app first.

- **MORS in SillyTavern**: the [MORS for SillyTavern](https://github.com/MORS-RP/SillyTavern-MORS) extension
  (Apache-2.0, SillyTavern 1.20.1 or later) runs MORS presets and lorebooks inside SillyTavern on the engine below.
  Import a file, edit it in Prompt Manager and World Info, keep chat state across swipes and edits, open the trace of
  any reply, and export MORS files again. Install it from **Extensions → Install extension** with the repository's
  address. To bring your own SillyTavern files, convert them in the checker first.
- **An engine your app can embed**: [`@mors-rp/engine`](https://www.npmjs.com/package/@mors-rp/engine)
  ([source](https://github.com/MORS-RP/mors-js), Apache-2.0), a TypeScript library that reads lorebooks and presets,
  builds the prompt for a turn, commits the reply with its chat state, and writes traces. Its template language runs
  in WebAssembly from a Rust interpreter, [`@mors-rp/logic`](https://github.com/MORS-RP/mors-logic-rs).
- **The [MORS Playground](https://github.com/MORS-RP/mors-playground)**: a small MORS engine in Python with a chat and
  the trace of every turn next to it. Run it on your computer; replaying the recorded chat needs no model.
- **The [checker](/check/)** reads MORS files, SillyTavern lorebooks and chat completion presets, and character cards
  (JSON or PNG). It explains in plain words what to fix and which apps can read every part of a file. Your file
  stays in your browser.
- **Converters** turn SillyTavern lorebooks, cards, presets and chats into MORS and back. A MORS preset can go back to
  SillyTavern with your answers to its questions built in; its chat state becomes SillyTavern chat variables. Every
  conversion lists what changed and what doesn't carry over.
- **Instructions for AI agents** let an agent convert your preset with you, asking which switches belong together.
  See [Work with an AI agent](/agents/).
- **Conformance tests** in the [repository](https://github.com/MORS-RP/mors/tree/main/tests): inputs with the
  expected result, for app developers to run against their code. Three implementations pass them, each written from the
  specifications without reading the others' code: the engine and the Playground above, and one inside an app. All
  three were written by AI coding agents under the editor's direction, and the history is public in their
  repositories; a module becomes stable when implementations by other maintainers pass its cases too. To join in, see
  [Help shape MORS](/guides/help-shape-mors/).
- **See what an app really sends**: the [MORS Bench endpoint](https://github.com/MORS-RP/mors-bench) is a local server that an app talks to as if it
  were a model provider. It records every request, with keys removed, and answers with scripted replies. Any app that
  lets you choose its server, MORS or not, shows you which lore and history reached the model, with no change to the
  app and no generation to pay for. It runs from the repository for now.
- **JSON Schemas** for every module, for editors and validators.

**Package versions are not specification versions.** A package's number counts releases of its code; the table says
which specifications each package implements. `@mors-rp/logic` 0.3, for example, implements MORS Logic 0.1.

| Package | What it is | Implements |
|---|---|---|
| [`@mors-rp/engine`](https://www.npmjs.com/package/@mors-rp/engine) | the embeddable engine | Lore 0.1 and 0.2, Preset 0.1, State 0.1, Trace 0.3 |
| [`@mors-rp/logic`](https://www.npmjs.com/package/@mors-rp/logic) | the MORS Logic interpreter (Rust, as WebAssembly) | Logic 0.1 |
| [`@mors-rp/tools`](https://www.npmjs.com/package/@mors-rp/tools) | the checker and the converters | checks every module; converts SillyTavern lorebooks, cards, presets and chats |
| [`@mors-rp/schemas`](https://www.npmjs.com/package/@mors-rp/schemas) | the JSON Schemas | every module |

Each package's README names the exact specification revisions and the MORS commit it was tested against.

## How to start

### If you make lorebooks or presets

1. Drop a file you already have into the [checker](/check/). It points out the settings that behave differently from
   app to app, and offers a MORS version.
2. Try the MORS version in SillyTavern with the [MORS for SillyTavern](https://github.com/MORS-RP/SillyTavern-MORS)
   extension: import it, play a few turns, and open the trace of a reply to see which blocks ran and which lore
   entries matched.
3. Read the guide for your kind of file: [lorebooks](/guides/lorebooks/), [preset options](/guides/preset-options/),
   [chat state](/guides/chat-state/).
4. If your preset has many switches, let an [AI agent](/agents/creator/) help you turn them into questions.
5. Keep sharing the version your readers' app understands, and the MORS file next to it. When their app reads MORS,
   they won't need the copy.

### If you build an app

1. Read the specification of the module you care about. MORS Lore 0.1 with its Core and Keyword profiles is the
   smallest start (read Lore 0.2 when you need chat state, entry conditions or effects); Preset Core is next.
2. Run the conformance tests. Their format is described in
   [tests/FORMAT.md](https://github.com/MORS-RP/mors/blob/main/tests/FORMAT.md). If your app is written in JavaScript
   or TypeScript, you can also embed [`@mors-rp/engine`](https://www.npmjs.com/package/@mors-rp/engine) instead of
   writing your own: it passes every suite.
3. State what you implement, part by part: for example "MORS Lore 0.1 Interchange: Extended; Evaluation: Keyword,
   portable" (Lore §4.3) or "MORS Preset 0.1: Core, Logic, State (S1)" (Preset §13). Partial support is fine; saying
   what is missing is the point.
4. If your app does something on purpose that the portable rules don't, it can be documented as your app's native
   behaviour, so files can still move in and out of it.
5. Give an AI agent the [instructions for app developers](/agents/engine/) if you want help mapping your app to MORS.

Found something the text doesn't decide, or two apps that disagree for good reasons? That is the most useful thing
you can report. Open an issue in the [repository](https://github.com/MORS-RP/mors/issues).

## How MORS is run

- **Editors** keep the documents, decide when a discussion doesn't settle, and cut releases. Today MORS has one
  editor, its author, who also builds one of the many roleplay apps. The goal is an editorial group of maintainers
  from different apps, each looking at every change from their own app's side; maintainers of open-source apps are
  invited to join. Until that group exists, the rules below are the commitment that no single app, the author's included, steers
  the standard, written down so that anyone can hold the editor to them.
- **No app owns a rule.** The specifications describe behaviour, never products. What one app does differently goes
  into a separate, clearly marked description of that app, on equal terms with every other app.
- **Changes need evidence.** A proposal shows where the practice is used, with an example file, and comes with a
  test. Features of the Extended profiles become stable only when two independent implementations pass the same
  tests.
- **Versions don't change after release.** A fix after publication is a new version.
- **Licences**: the specifications and guides are CC BY 4.0; schemas, tests, examples and the agent instructions are
  CC0 (public domain); the tools are Apache-2.0. Anyone can implement MORS, free of charge, open or closed source.

## Questions people ask

**Isn't this just another standard?** It tries hard not to replace anything. Your app keeps its own format;
converters go both ways; and MORS is measured by tests rather than declared complete. If it doesn't make moving files
easier, it has failed.

**Why can't MORS files run code?** A file you download from a stranger should be as safe to open as a picture.
MORS Logic always finishes and has no access to anything outside the preset, so a file can be checked, compared and
explained before anything runs. Apps keep any power they want in their own extensions.

**Does my app support MORS?** Not natively yet: the standard is a draft, and app maintainers are invited to review
it and to join as editors. In SillyTavern you can already run MORS presets and lorebooks with the
[MORS for SillyTavern](https://github.com/MORS-RP/SillyTavern-MORS) extension, and the checker and the converters work with SillyTavern files.

**Why is the Logic interpreter written in Rust?** MORS Logic is a specification, not a library: the Python engine and
an engine inside an app implement it on their own and pass the same 775 test rows. The Rust interpreter is one shared
implementation that any app can drop in, whatever it is written in: compiled to WebAssembly, `@mors-rp/logic` runs in
browsers, Node, Bun and Deno, and natively in Rust apps, with room for other bindings. Writing it in a language other
than JavaScript also tested the specification itself: it caught the places where the text had silently assumed how
JavaScript treats numbers, strings and patterns. And a template language that runs text from strangers' files is a
good fit for a memory-safe language inside the WebAssembly sandbox.

**Will MORS change my preset or lorebook?** No. It describes how the file is written and read, not what is in it.
Converting a file to MORS keeps every prompt and entry as you wrote it, and lists anything that can't be said in the
format yet.

**Who decides?** For now its one editor, in public, in the repository's issues; the aim is an editorial group of
maintainers from different apps. Every accepted or rejected proposal gets a short written decision. See [GOVERNANCE.md](https://github.com/MORS-RP/mors/blob/main/GOVERNANCE.md).

:::note[Merge says]
Every term on this page is in the [glossary](/reference/glossary/), in plain words.
:::
