# Contributing to MORS

Thank you for helping. MORS is written in English; issues and pull requests in English, please. Everyone taking part
follows the [code of conduct](CODE_OF_CONDUCT.md).

## Where to start

- **A question, or an idea still taking shape:** [Discussions](https://github.com/MORS-RP/mors/discussions).
- **A problem in a specification, a gap, an idea, a tools bug:** open an issue; the forms ask for what is needed.
- **A file to check:** the [checker](https://docs.mors-rp.org/check/) runs in your browser.

## Proposals

Proposals fall into three kinds, handled in this order:

1. **Problems in the text**: a contradiction, an open case, a wrong description of an app. Fixed first; a fix to a
   published version is a patch release.
2. **Practice MORS can't express yet**: something presets, lorebooks or apps already do. The issue names where it is
   used and includes an example file; until a version covers it, the editors look for a workaround (usually an
   `extensions` field), so that nothing is lost when files move between apps.
3. **New ideas**: the normal queue.

A proposal is accepted with evidence of use (or a clear need), a test, and wording that describes behaviour rather
than a product. Features of the Extended profiles become stable only when two independent implementations pass the
same tests. One app alone can't make a rule. Every accepted or rejected proposal gets a short decision record in
[`decisions/`](decisions/).

## How changes happen

- **Small fixes** (typos, broken links, clarifications that don't change meaning): open a pull request.
- **Changes to behaviour** (new fields, new rules, changed semantics): open an issue first. Say which problem it
  solves and how existing files and engines are affected.
- Accepted design decisions are recorded in [`decisions/`](decisions/).
- A normative rule should be testable. When you add or change one, add or update a test or an example.

## Sign your commits (DCO)

Every commit must carry a `Signed-off-by` line, certifying the [Developer Certificate of Origin](DCO):

```
git commit -s -m "Clarify depth placement"
```

By contributing you agree that your contribution is licensed under the licence of the files you change (see
[LICENSE.md](LICENSE.md)).

## Content rules

- **Original material only** in `examples/` and `tests/`. Never add presets, character cards, lorebooks or chats made
  by other people, unless their licence allows it and you include the attribution it requires. Never add personal
  chats.
- **No secrets.** No API keys, endpoints, passwords or proxy settings anywhere.
- **Neutral wording.** Describe behaviour, not products. Engine-specific details belong in mapping tables and
  native annexes, not in normative text.
- **No executable code** in MORS formats, examples or fixtures ([decision 0002](decisions/0002-no-executable-code.md)).

## Implementers

Found a place where the specification is ambiguous, or two engines legitimately disagree? That is one of the most
useful things you can report. Open an issue with the section, the input and both outputs.

## Security

Report security problems privately to security@mors-rp.org.
