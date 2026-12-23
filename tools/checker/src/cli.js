#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// mors-check FILE... [--json]          print a report for each file; exit 1 if any MORS file has errors
// mors-check PRESET --runs [--select option=value]... [--type swipe] [--group] [--json]
//                                      which blocks run with these answers; compared with the source app's
//                                      prompt list when the preset was converted; every answer of every choice
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { checkBytes } from './index.js';
import { blocksThatRun, compareWithSource, checkChoices, GEN_TYPES } from './runs.js';

const args = process.argv.slice(2);
const take = (name) => { const k = args.indexOf(name); if (k < 0) return false; args.splice(k, 1); return true; };
const values = (name) => { const out = []; let k; while ((k = args.indexOf(name)) >= 0) out.push(...args.splice(k, 2).slice(1)); return out; };
const asJson = take('--json');
const runs = take('--runs');
const group = take('--group');
const selects = values('--select');
const type = values('--type')[0] ?? 'normal';
const files = args;
if (!files.length || (runs && files.length !== 1) || !GEN_TYPES.includes(type)) {
  console.error('usage: mors-check FILE... [--json]\n       mors-check PRESET --runs [--select option=value]... [--type normal|continue|regenerate|swipe|impersonate|quiet] [--group] [--json]');
  process.exit(2);
}

if (runs) {
  const doc = JSON.parse(readFileSync(files[0], 'utf8'));
  if (doc.format !== 'mors.preset') { console.error('mors-check --runs: this is not a MORS preset'); process.exit(2); }
  const selection = {};
  for (const s of selects) {
    const m = s.match(/^([a-z][a-z0-9_]*)=(.*)$/);
    if (!m) { console.error(`mors-check: --select takes option=value, not "${s}"`); process.exit(2); }
    const v = m[2];
    selection[m[1]] = v === 'true' ? true : v === 'false' ? false : v.includes(',') ? v.split(',').filter(Boolean) : v;
  }
  const result = blocksThatRun(doc, { selection, type, group });
  const source = Object.keys(selection).length || type !== 'normal' || group ? null : compareWithSource(doc);
  const choices = Object.keys(selection).length ? [] : checkChoices(doc);
  if (asJson) {
    console.log(JSON.stringify({ runs: Object.fromEntries(result), source, choices }, null, 2));
    process.exit(0);
  }
  const title = new Map((doc.blocks ?? []).map((b) => [b.id, b.title ?? '']));
  const list = (v) => [...result].filter(([, x]) => x === v).map(([id]) => id);
  console.log(`${Object.keys(selection).length ? 'With these answers' : 'With the default answers'}, ${type} generation${group ? ', group chat' : ''}:`);
  console.log(`  run (${list(true).length}): ${list(true).map((id) => `${id}${title.get(id) ? ` "${title.get(id)}"` : ''}`).join(', ') || 'none'}`);
  console.log(`  off (${list(false).length}): ${list(false).join(', ') || 'none'}`);
  if (list('unknown').length) console.log(`  depend on the chat (${list('unknown').length}): ${list('unknown').join(', ')}`);
  if (source) {
    if (!source.differences.length) console.log(`Matches the original ${source.source.split('@')[0]} prompt list (${source.compared} prompts compared).`);
    else {
      console.log(`Differs from the original ${source.source.split('@')[0]} prompt list in ${source.differences.length} of ${source.compared} prompts:`);
      for (const d of source.differences) console.log(`  ${d.block}: was ${d.before ? 'on' : 'off'}, now ${d.now === true ? 'runs' : d.now === false ? 'off' : 'depends on the chat'}`);
    }
  }
  for (const c of choices) {
    console.log(`  ${c.option} = ${c.value}: ${c.changed.length ? c.changed.join('; ') : 'same as the defaults'}`);
  }
  process.exit(source && source.differences.length ? 1 : 0);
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
  if (report.conversions?.length) console.log(`  can be converted: mors-convert ${basename(file)}`);
}
if (asJson) console.log(JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2));
process.exit(failed ? 1 : 0);
