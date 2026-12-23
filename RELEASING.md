# Releasing

## Releasing a module version

A release publishes one module version. After it, that version never changes (GOVERNANCE.md).

1. The module's spec, schema, examples and conformance fixtures are final for that version; `tools/validate.py`
   passes; the changelog entry says "released" with the date.
2. The status line of the spec says "Released" instead of "draft".
3. Tag the commit `<module>-v<version>` (for example `preset-v0.1`) and push the tag.
4. The `publish-schemas` workflow copies `schemas/<module>/<version>/schema.json` to the site, so the schema's `$id`
   (`https://mors-rp.org/schemas/<module>/<version>/schema.json`) resolves. It refuses to overwrite a published
   schema that differs.
5. Optional: publish the npm package `@mors-rp/schemas` from `packages/schemas/` (`npm publish --access public`).

### One-time setup for schema publishing

1. Create an SSH key pair (`ssh-keygen -t ed25519 -f mors-site-deploy -N ""`).
2. Site repository (`MORS-RP/mors-rp.github.io`) → Settings → Deploy keys → add the public half, **allow write**.
3. This repository → Settings → Secrets and variables → Actions → new secret `SITE_DEPLOY_KEY` = the private half.
4. Delete the local key files.

## Before making the repository public

- [ ] `tools/validate.py` passes on `main`; the `validate` workflow is green.
- [ ] `tests/README.md` has no stale expectations left, or lists them honestly.
- [ ] No personal or third-party material: search the whole history for private chat or book names, personal
      e-mail addresses, and third-party presets or cards (`git log -p --all | grep -i …`).
- [ ] Every fixture and example is original or licensed for redistribution, with attribution where required.
- [ ] README, LICENSE.md, CONTRIBUTING.md, GOVERNANCE.md, TRADEMARK.md read correctly to an outsider.
- [ ] Decision records describe behaviour neutrally (no engine as the source of a rule).
- [ ] Issue templates and branch protection on `main` (require the `validate` check) are set.
- [ ] The website links to the repository.
- [ ] Engine maintainers to invite as reviewers are listed, with a short message ready.
