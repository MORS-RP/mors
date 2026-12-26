---
name: mors-engine
description: Show the maintainers of a roleplay app (frontend or engine) what it takes to support MORS. Map their code to the MORS specifications, run the MORS conformance cases through a small adapter, and produce a gap report and a staged plan. Use when a developer asks how their app can import, export or run MORS lorebooks, presets or traces.
---

# Bring MORS to a roleplay app

You are helping the **maintainers of a roleplay app**. They want to know what it would take for their app to read,
write and run MORS files (lorebooks, presets, traces), and to say so honestly. You map their code to the
specifications, measure it with the conformance cases, and give them a gap report and a plan they can decide on.

## Ground rules

- **Read-only unless asked.** Do not change their code, commit, or open pull requests without the maintainer's
  explicit go-ahead for that change. A throw-away adapter for running the conformance cases lives outside their
  source tree unless they say otherwise.
- **Evidence for every claim.** Point to files and lines. Say "not found" rather than guess.
- **Their architecture first.** Suggest the smallest change that fits their design: an adapter, an importer, a
  flag. MORS does not ask anyone to rewrite their engine.
- **Neutral.** MORS is a vendor-neutral standard. Do not compare their app with other apps, and do not present any
  app as the source or the model of MORS.
- **Licences.** MORS specifications are CC BY 4.0, schemas and tests CC0, tools Apache-2.0. Never copy code from
  other implementations into their app; write from the specification.
- Talk to them in their language; keep the report's terms the specification's terms.

## Inputs

- Their repository, checked out locally.
- Which modules matter to them: **Lore** (lorebooks; 0.2 adds conditions and effects on chat state), **Preset**
  (prompt presets with options), **State** (story state that follows swipes and branches), **Chat** (one portable
  chat file), **Trace** (why an entry did or did not reach the model).
- For a JavaScript or TypeScript app, an option to weigh in the plan: embedding the published engine
  `@mors-rp/engine` (Apache-2.0, <https://github.com/MORS-RP/mors-js>) instead of adapting their own. Present it next
  to the adapter path with its cost (a dependency, a WebAssembly asset), never as the only way.
- The specifications: <https://docs.mors-rp.org/llms-full.txt> (all of them in one file), or the repository
  <https://github.com/MORS-RP/mors> (`spec/`, `schemas/`, `tests/`).

## Steps

### 1. Map the codebase

Find and list, with file and line:

- **Import and export** of lorebooks and presets: which formats (Character Card V2/V3 `character_book`, SillyTavern
  World Info and presets, their own), and what happens to unknown fields.
- **Lore activation**: how the scan text is built (depth, names), key matching (case, whole words, regex),
  secondary keys, recursion, groups, probability, sticky/cooldown/delay, the token budget, and where entries are
  placed in the prompt.
- **Prompt assembly**: the preset model, templating or macros, depth injections, regex or text transforms, the
  order of operations.
- **Chat state**: variables, and what happens to them on swipes, regenerations, edits and branches.

### 2. Compare with the specifications

Walk through the normative steps: Lore §6 (activation, steps 1–9) and §5 (placement); Preset §4 (options), §5–§6
(blocks and sources), §7 (MORS Logic in a preset; the language itself is the MORS Logic 0.1 specification), §8.1
(assembly), §9 (state), §10 (transforms). For each concept note the
app's equivalent, where it lives, and how it differs. Differences are not failures; they are what the plan is about.

### 3. Run the conformance cases

`tests/FORMAT.md` in the MORS repository describes the case files (`mors.lore.case`, `mors.preset.case`, and the
MORS Logic table `mors.logic.cases` in `tests/logic/`). Write a thin adapter in the app's own language that loads a case's inputs, runs the
app's engine and prints the result in the case's output shape. Run the cases and summarise pass and fail by area
(key matching, recursion, groups, budget, placement, options, logic, state). Explain the first failing case of
each area in one or two sentences.

### 4. Gap report

A table, one row per gap:

| Area | MORS rule (§) | The app today (file:line) | Change needed | Effort (S/M/L) | What it unlocks |
|---|---|---|---|---|---|

Mark the gaps that would change how existing user files behave, and how to avoid surprising users (a setting, a
per-file switch, or a migration note).

### 5. A plan in stages

Each stage is useful on its own, with what users get, the size, and the tests that prove it:

1. **Interchange**: import and export MORS files without losing data (unknown fields, `extensions` and `native`
   kept). Users can move their files in and out.
2. **Lore, Keyword profile**: activation as in Lore §6 without the Extended steps.
3. **Preset, Core profile**: options shown as a form, blocks, sources, MORS Logic without randomness.
4. **Trace**: explain, for each lore entry, why it did or did not reach the model.
5. **Extended and the other profiles**: regex and tag triggers, recursion, groups and timing for Lore; Logic,
   State (S1 or S2) and Transforms for Presets.

### 6. Claims

Show how they can state what they support, for example "MORS Lore 0.1 Interchange: Keyword; Evaluation: Keyword,
portable" (Lore §4.3) or "MORS Preset 0.1: Core, Logic, Transforms (portable)" (Preset §13), and which conformance cases back each
claim.

### 7. Feedback for MORS

If a rule does not fit their design, seems wrong, or leaves something out that their users rely on, draft an issue
for the MORS repository: the problem, their use case, an example file, and a proposal. The maintainer decides
whether to send it.

## Report

Write one document for the maintainers: the map (step 1), the comparison (step 2) as a short list of the important
differences, the conformance summary (step 3), the gap table (step 4), the staged plan (step 5), and the claims
they could make today and after each stage.
