# Contributing to MORS

Thank you for helping. MORS is written in English; issues and pull requests in English, please.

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
