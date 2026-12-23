# MORS — Measurable Open Roleplay Standard

Open, engine-neutral formats for AI roleplay. A lorebook or a preset written once should run the same in every
engine, and every decision an engine makes about it should be something you can record and compare.

| Module | Covers | Version | Status |
|---|---|---|---|
| [Lore](spec/lore/0.1/spec.md) | lorebooks / world info: entries, activation, placement | 0.1 | draft |
| [Trace](spec/trace/0.2/spec.md) | a record of what each lore entry did on each turn, and why | 0.2 | draft |
| [Preset](spec/preset/0.1/spec.md) | prompt assembly: options, blocks, MORS Logic, chat state, regex transforms | 0.1 | draft |

Planned: instruct / text-completion formats, display and interactive output, an agent interface, and a benchmark
that measures the harness separately from the model.

Website: https://mors-rp.org

## Principles

- **One file, every engine.** Behaviour is defined precisely enough that two engines produce the same prompt.
- **Measurable.** Every decision can be recorded in a trace and compared across engines.
- **Data is inert.** MORS files contain no executable code; text from cards, chats and models is never parsed as
  logic.
- **Losses are explicit.** Engines declare the profiles they implement and report what they could not do.
- **Portable rules are normative.** Engine-specific behaviour is documented separately, for comparison and migration.

## Layout

```
spec/<module>/<version>/spec.md        the specifications
schemas/<module>/<version>/schema.json JSON Schemas, published at https://mors-rp.org/schemas/...
tests/                                 conformance fixtures and their formats (drafts)
examples/                              original examples
decisions/                             decision records
docs/                                  guides for creators, pages for agents (published on the site)
tools/validate.py                      repository checks
tools/checker/                         checker and converters (the site's /check page; mors-check, mors-convert, mors-choices)
skills/                                instructions for AI agents (creators, app developers)
website/                               the site, mors-rp.org
packages/schemas/                      the npm package @mors-rp/schemas (draft)
```

## Implementations

- [rp-core](https://github.com/LeviTheWeasel/rp-core) (TypeScript): reference implementation, in progress.
- A Rust implementation is planned.

Implementing MORS? Open an issue and we'll list it.

## Status

All modules are drafts and may change without notice. A module becomes **stable** when two independent
implementations pass its conformance suite. Published versions never change; changes produce a new version.

## Licence

Specifications CC BY 4.0, schemas/tests/examples CC0 1.0, tools Apache-2.0. Details in [LICENSE.md](LICENSE.md).
The name and logo: [TRADEMARK.md](TRADEMARK.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [GOVERNANCE.md](GOVERNANCE.md). Contact: hello@mors-rp.org.
