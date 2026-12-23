# Governance

## Editors

MORS is maintained by its editors:

- [@LeviTheWeasel](https://github.com/LeviTheWeasel)

Editors merge changes, decide when discussion doesn't converge, and cut releases. New editors are added by the
existing editors.

The editors aim to include maintainers of different apps, so that every change is reviewed from more than one app's
side. Maintainers of apps that read or write MORS files are welcome to join; open an issue or write to
hello@mors-rp.org.

## Conduct

Every MORS space follows the [code of conduct](CODE_OF_CONDUCT.md). The editors moderate.

## Decisions

Changes are discussed in issues and pull requests. Substantial decisions are recorded in `decisions/` with their
context and consequences. Engine maintainers are invited to review drafts that affect them.

## Lifecycle

Each module goes through:

1. **Draft**: open for change.
2. **Candidate**: feature-complete for its version, with a conformance suite.
3. **Stable**: at least two independent implementations pass the suite.

## Versions

- Each module has its own version. Releases are tagged `<module>-v<version>`, for example `preset-v0.1`.
- A published version never changes. Fixes after publication produce a new version.
- Schema `$id` URLs (`https://mors-rp.org/schemas/<module>/<version>/schema.json`) are permanent.

## Compatibility claims

Engines may describe themselves as MORS compatible under the rules in [TRADEMARK.md](TRADEMARK.md).
