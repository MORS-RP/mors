# MORS checker

Checks MORS lorebooks and presets, and files from other apps (SillyTavern World Info and chat completion presets,
Character Card V2/V3 lorebooks, PNG cards), and explains every finding in plain language. The same code runs on the
website's [checker page](https://mors-rp.org/check/) (in the browser; files are never uploaded) and in Node.

```sh
cd tools/checker
npm ci
node src/cli.js path/to/book.json            # readable report; exit code 1 if a MORS file has errors
node src/cli.js path/to/preset.json --json   # the full report as JSON
npm test
```

```js
import { checkText, checkBytes } from './src/index.js';
const report = checkText(json, { filename: 'book.json' });
// report.verdict: 'pass' | 'fail' | 'foreign' (another app's file) | 'unknown'
// report.items: [{ code, level, title, explain, fix, where, detail, pos?, spec?, check? }]
```

What it checks:

- **Schema**: the file has the shape the standard expects. Errors are reported for the form the author meant
  (an option with `"type": "toggle"` is checked as a toggle), not for every alternative.
- **Static checks** of Preset 0.1 §3–§12 and Lore 0.1 §3.1: shared ids, groups, choice ranges and defaults, placement
  switches, history blocks, declared variables, MORS Logic tags and roots (§7.8), regex validity and the portable
  profile (§10.4), foreign templates (§11), connection fields (§12). `spec` and `check` on each finding give the
  diagnostic code and check name used by the specifications.
- **Notes for creators**: settings that apps read differently (scan depth, whole-word matching, recursion 0,
  SillyTavern `delay`, chance inside groups, macros in entry text).
- **Where it works**: the profiles a preset needs (§13), the lowest Lore profile for a book (§4.1), and which apps can
  express each lorebook feature it uses. The app table in [`src/engines.js`](src/engines.js) comes from the mapping
  tables in Lore 0.1 §7, which cite each app's public documentation; it has not been tested against the apps yet.
  Corrections are welcome.

The plain-language text of every finding lives in [`src/messages.js`](src/messages.js); the website's
"Checker findings" page is generated from it. The checker is a helper for creators, not a conformance suite: the
normative behaviour is in the specifications and the tests under [`tests/`](../../tests/).

Licence: Apache-2.0. Test fixtures in `test/fixtures/` were written for these tests.
