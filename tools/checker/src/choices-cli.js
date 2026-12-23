#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// mors-choices PRESET.mors.json [--json]                      list switches that look like one choice
// mors-choices PRESET.mors.json --apply CHOICES.json [-o OUT]  turn them into choice options (edit the list first)
// CHOICES.json uses the --json shape. An answer's "default": true makes it a default answer; or give the choice a
// top-level "default" (a value, or a list) instead. "group" moves the option and its blocks into that group.
import { readFileSync, writeFileSync } from 'node:fs';
import { suggestChoices, applyChoices } from './choices.js';
import { checkText } from './index.js';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`usage: mors-choices PRESET.mors.json [--json]
       mors-choices PRESET.mors.json --apply CHOICES.json [-o OUT]   (OUT defaults to PRESET.choices.mors.json)
CHOICES.json: a list in the --json shape. Read per choice: option, label, question, description, group (created if
missing), min, max, default, blocks[{id, value, label, default}]. Other fields (confidence, evidence…) are ignored.`);
  process.exit(0);
}
const flag = (name) => { const k = args.indexOf(name); return k >= 0 ? args.splice(k, 2)[1] : undefined; };
const json = args.includes('--json') ? (args.splice(args.indexOf('--json'), 1), true) : false;
const apply = flag('--apply');
const out = flag('-o') ?? flag('--out');
const file = args[0];
if (!file || args.length > 1) {
  console.error('usage: mors-choices PRESET.mors.json [--json]\n       mors-choices PRESET.mors.json --apply CHOICES.json [-o OUT]');
  process.exit(2);
}
const doc = JSON.parse(readFileSync(file, 'utf8'));
if (doc.format !== 'mors.preset') { console.error('mors-choices: this is not a MORS preset; convert it first with mors-convert'); process.exit(2); }

if (!apply) {
  const list = suggestChoices(doc);
  if (json) { console.log(JSON.stringify(list, null, 2)); process.exit(0); }
  if (!list.length) console.log('No switches that look like one choice.');
  for (const c of list) {
    console.log(`[${c.confidence}] "${c.label}" -> option "${c.option}", ${c.max === 1 ? 'pick one' : `pick up to ${c.max}`}${c.min === 0 ? ' (or none)' : ''}`);
    for (const b of c.blocks) console.log(`    ${b.default ? '[on] ' : '     '}${b.value.padEnd(28)} ${b.title}`);
    console.log(`    why: ${c.evidence.join('; ')}`);
  }
  process.exit(0);
}

// accept the suggestion format (blocks as objects) or a short one (blocks as ids)
const problems = [];
const specs = JSON.parse(readFileSync(apply, 'utf8')).map((s) => {
  if (!Array.isArray(s.blocks) || typeof s.blocks[0] !== 'object') return s;
  // In the suggestion format each answer says whether it is on by default; that is the default of the choice.
  const fromBlocks = s.blocks.filter((b) => b.default === true).map((b) => b.value);
  const given = s.default === undefined ? undefined : [].concat(s.default);
  if (given && s.blocks.some((b) => typeof b.default === 'boolean') && given.slice().sort().join() !== fromBlocks.slice().sort().join()) {
    problems.push(`choice "${s.option}": "default" (${given.join(', ') || 'none'}) and the answers marked "default": true (${fromBlocks.join(', ') || 'none'}) disagree; keep one of them`);
  }
  return { ...s, default: given ?? fromBlocks, blocks: s.blocks.map((b) => b.id), values: Object.fromEntries(s.blocks.map((b) => [b.id, b.value])),
    labels: Object.fromEntries(s.blocks.map((b) => [b.id, b.label ?? b.title])) };
});
if (problems.length) { for (const p of problems) console.error(`  problem: ${p}`); process.exit(1); }
const r = applyChoices(doc, specs);
for (const c of r.changes) console.error(`  ${c}`);
for (const p of r.problems) console.error(`  problem: ${p}`);
const text = JSON.stringify(r.doc, null, 2) + '\n';
const report = checkText(text);
const dest = out ?? file.replace(/(\.mors)?\.json$/i, '.choices.mors.json');
writeFileSync(dest, text);
console.error(`wrote ${dest}; checker: ${report.verdict} (${report.counts.error} errors, ${report.counts.warning} warnings)`);
process.exit(r.problems.length || report.verdict === 'fail' ? 1 : 0);
