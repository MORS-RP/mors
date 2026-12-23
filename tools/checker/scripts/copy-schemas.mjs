// SPDX-License-Identifier: Apache-2.0
// Copies the repository's schemas (/schemas/<module>/<version>/schema.json) into this package, so the published
// package carries its own copy. Runs before the tests (pretest), before packing (prepack), with `npm run schemas`,
// and before the website build. It is not an install script: nothing runs when someone installs the package.
// With `--license` it also copies the Apache-2.0 licence text as LICENSE (for the packed package).
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';

const here = new URL('../', import.meta.url);
const src = new URL('../../../schemas/', import.meta.url);
if (!existsSync(src)) {
  console.error('copy-schemas: no schemas/ at the repository root (run it in the MORS repository)');
  process.exit(1);
}
const dst = new URL('schemas/', here);
rmSync(dst, { recursive: true, force: true });
for (const module of readdirSync(src)) cpSync(new URL(`${module}/`, src), new URL(`${module}/`, dst), { recursive: true });
if (process.argv.includes('--license')) cpSync(new URL('../../../LICENSES/Apache-2.0.txt', import.meta.url), new URL('LICENSE', here));
