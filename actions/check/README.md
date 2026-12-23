# MORS check (GitHub Action)

Checks MORS lorebooks and presets in a repository with `mors-check` from
[`@mors-rp/tools`](https://www.npmjs.com/package/@mors-rp/tools). Each finding appears on its line in the pull
request; the step fails when a MORS file has errors. Files from other apps (SillyTavern presets and World Info, card
lorebooks) are checked too: their notes say what carries over to other apps.

```yaml
# .github/workflows/mors.yml
name: MORS
on: [push, pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: MORS-RP/mors/actions/check@main
        with:
          files: "presets/**/*.json lorebooks/**/*.json"
```

Inputs:

- `files`: space-separated glob patterns, default `**/*.mors.json`.
- `version`: the `@mors-rp/tools` version, default `latest`.
- `sarif`: a path to also write SARIF to, for GitHub code scanning
  (`github/codeql-action/upload-sarif` with `sarif_file` set to the same path).
- `fail-on-error`: `true` (default) or `false`.

The same output without the action: `npx -y -p @mors-rp/tools mors-check --format github FILES` (annotations) or
`--format sarif` (SARIF 2.1.0). Apache-2.0.
