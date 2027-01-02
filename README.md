<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="website/src/assets/mors-header-dark.svg">
    <img src="website/src/assets/mors-header.svg" alt="MORS — Measurable Open Roleplay Standard" width="640">
  </picture>
</h1>

Open, engine-neutral file formats for AI roleplay. A lorebook or a preset written once should run the same in every
engine, and every decision an engine makes about it should be something you can record and compare. MORS defines how
the files are written and how engines read them, never what you write in them.

| Module | Covers | Version | Status |
|---|---|---|---|
| [Lore](spec/lore/0.1/spec.md) | lorebooks / world info: entries, activation, placement; [0.2](spec/lore/0.2/spec.md) adds conditions and effects on chat state (MORS State) and per-chat lore settings | 0.1, 0.2 | draft; 0.2 first draft |
| [Trace](spec/trace/0.3/spec.md) | a record of one turn: which lore reached the model, how the preset built the prompt, how the reply was committed, and why | 0.3 | draft (supersedes [0.2](spec/trace/0.2/spec.md)) |
| [Preset](spec/preset/0.1/spec.md) | prompt assembly: options, blocks, MORS Logic, chat state, regex transforms | 0.1 | draft |
| [Logic](spec/logic/0.1/spec.md) | MORS Logic, the template and expression language: tags, values, functions, portable patterns, randomness, limits, and what a host module defines (Preset is the reference host) | 0.1 | draft |
| [State](spec/state/0.1/spec.md) | story state shared by presets, lorebooks and agents: typed declarations with constraints, captures from replies, user messages and greetings, commits per message and swipe, replay, migrations, and the `mors.state` snapshot (Preset is the reference host) | 0.1 | draft (second pass, for review) |
| [Chat](spec/chat/0.1/spec.md) | one portable file for a roleplay chat: swipes with their records, branches, references to the card, preset and lorebooks, settings, state commits, groups, attachments, redacted sharing, and SillyTavern import and export | 0.1 | draft (second pass, for review) |
| [Agents](spec/agents/0.1/spec.md) | background helpers (trackers, chroniclers, memory keepers, routers, revisers) as files: triggers, steps that read the chat, ask a model or run a sandboxed script, outputs for the next prompt, the capabilities a user consents to, and replay without calling a model again | 0.1 | first draft, for review (a host of MORS State) |
| [Agents 0.2](spec/agents/0.2/spec.md) | Memory with [MORS Memory Expressions](spec/agents/0.2/spec.md#19-mors-memory-expressions-mors-me), Panels, Privacy and [updates with optional Memory copying](spec/agents/0.2/spec.md#22-updating-an-installed-agent), with [local and model-assisted examples](examples/agents/0.2/) | 0.2 | draft for review |

Planned: instruct / text-completion formats, display and interactive output, and a benchmark
that measures the harness separately from the model. Its first tools are out: an endpoint that records what any app
sends to a model, and a first scenario ([mors-bench](https://github.com/MORS-RP/mors-bench)).

Website: https://mors-rp.org · Documentation and checker: https://docs.mors-rp.org

## Check a file

<div align="center">
<table>
  <tr>
    <td align="center"><img src="website/src/assets/merge-06-baltic.svg" width="96" alt=""><br><sub>Waiting for a file</sub></td>
    <td align="center"><img src="website/src/assets/merge-11-mint.svg" width="96" alt=""><br><sub>Ready to share</sub></td>
    <td align="center"><img src="website/src/assets/merge-13-honey.svg" width="96" alt=""><br><sub>Things to fix</sub></td>
    <td align="center"><img src="website/src/assets/merge-15-sky.svg" width="96" alt=""><br><sub>Not a MORS file yet</sub></td>
  </tr>
</table>
</div>

Drop a lorebook or a preset on the [checker](https://docs.mors-rp.org/check/). Merge, the MORS walrus, tells you in
plain words what to fix and which apps can read every part of it, and turns SillyTavern files into MORS and back. The
file never leaves your browser.

## Principles

- **One file, every engine.** Behaviour is defined precisely enough that two engines produce the same prompt.
- **Measurable.** Every decision can be recorded in a trace and compared across engines.
- **Data is inert.** Card, chat and model text remains data. MORS Logic runs in declared template and condition
  fields. [MORS ME](docs/guides/memory-expressions.md) runs in agent Memory functions. The optional
  [Scripted profile](decisions/0011-code-in-agents.md) has its own sandbox requirements.
- **Losses are explicit.** Engines declare the profiles they implement and report what they could not do.
- **Portable rules are normative.** Engine-specific behaviour is documented separately, for comparison and migration.

## Layout

```
spec/<module>/<version>/spec.md        the specifications
schemas/<module>/<version>/schema.json JSON Schemas (their $id URLs under https://mors-rp.org/schemas/ go live with each release)
tests/                                 conformance fixtures and their formats (drafts)
examples/                              original examples
decisions/                             decision records
docs/                                  guides for creators, pages for agents (published on the site)
tools/validate.py                      repository checks
tools/checker/                         checker and converters, the npm package @mors-rp/tools (the site's /check page; mors-check, mors-convert, mors-choices)
skills/                                instructions for AI agents (creators, app developers)
website/                               the documentation site, docs.mors-rp.org
packages/schemas/                      the npm package @mors-rp/schemas
```

## Implementations

Three implementations, each written from the specifications without reading the others' code, pass the same
conformance cases (at the tag `preview-2026-12`: 775 Logic rows, 135 Preset, 83 Lore 0.1, 16 Lore 0.2 and 81 State
cases). All three were written by AI coding agents under the editor's direction; their history is public. A module
becomes stable when implementations by other maintainers pass its cases too.

- [`@mors-rp/engine`](https://github.com/MORS-RP/mors-js) (TypeScript, Apache-2.0): an embeddable engine for Lore
  0.1 and 0.2, Preset, State and Trace 0.3. `npm i @mors-rp/engine`.
- [`mors-logic-rs`](https://github.com/MORS-RP/mors-logic-rs) (Rust, Apache-2.0): the MORS Logic interpreter that
  `@mors-rp/engine` runs as WebAssembly (`@mors-rp/logic`).
- [MORS Playground](https://github.com/MORS-RP/mors-playground) (Python, Apache-2.0): a small demo engine with the
  trace of every turn next to the chat.
- An engine inside an app.

Built on them, for players:

- [MORS for SillyTavern](https://github.com/MORS-RP/SillyTavern-MORS) (Apache-2.0): a SillyTavern extension that
  runs MORS presets and lorebooks with `@mors-rp/engine`. Import them, edit them in Prompt Manager and World Info,
  keep chat state across swipes and edits, open the trace of any reply, and export MORS files again. Needs
  SillyTavern 1.20.1 or later.

Package numbers count releases of the code and are independent of the specification versions: `@mors-rp/logic` 0.3,
for example, implements MORS Logic 0.1 (revision 2). Each package's README names the revisions and the MORS commit it
was tested against.

Implementing MORS? Open an issue and we'll list it.

## Status

All modules are drafts and may change without notice. A module becomes **stable** when two independent
implementations pass its conformance suite. Published versions never change; changes produce a new version.

## Licence

Specifications CC BY 4.0, schemas/tests/examples CC0 1.0, tools Apache-2.0. Details in [LICENSE.md](LICENSE.md).
The name and logo: [TRADEMARK.md](TRADEMARK.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), [GOVERNANCE.md](GOVERNANCE.md) and the [code of conduct](CODE_OF_CONDUCT.md).
Contact: hello@mors-rp.org.
