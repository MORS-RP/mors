#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// mors-check FILE... [--json]: print a report for each file; exit 1 if any MORS file has errors.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { checkBytes } from './index.js';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const files = args.filter((a) => a !== '--json');
if (!files.length) {
  console.error('usage: mors-check FILE... [--json]');
  process.exit(2);
}
let failed = false;
const reports = [];
for (const file of files) {
  const report = checkBytes(new Uint8Array(readFileSync(file)), { filename: basename(file) });
  reports.push(report);
  if (report.verdict === 'fail') failed = true;
  if (asJson) continue;
  const head = { pass: 'PASS', fail: 'FAIL', foreign: 'NOT MORS', unknown: '???' }[report.verdict];
  console.log(`${head}  ${file}  (${report.label}${report.name ? `: ${report.name}` : ''})`);
  for (const i of report.items) {
    const pos = i.pos ? ` (line ${i.pos.line}, column ${i.pos.col})` : '';
    console.log(`  ${i.level.padEnd(7)} ${i.title} — ${i.where}${i.detail ? `: ${i.detail}` : ''}${pos}`);
  }
  const s = report.summary ?? {};
  if (s.profiles) console.log(`  needs: ${s.profiles.join(', ')}; state ${s.state}`);
  if (s.profile) console.log(`  lore profile: ${s.profile}`);
}
if (asJson) console.log(JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2));
process.exit(failed ? 1 : 0);
