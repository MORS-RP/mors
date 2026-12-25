#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// mors-check FILE... [--format text|json|github|sarif]   a report for each file; exit 1 if any MORS file has errors
//   (github: workflow annotations on the lines of the files; sarif: SARIF 2.1.0 for code scanning; --json = --format json)
// mors-check PRESET --runs [--select option=value]... [--type swipe] [--group] [--json]
//                                      which blocks run with these answers; compared with the source app's
//                                      prompt list when the preset was converted; every answer of every choice
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { checkBytes } from './index.js';
import { jsonLocations, locate } from './locate.js';
import pkg from '../package.json' with { type: 'json' };
import { blocksThatRun, compareWithSource, checkChoices, GEN_TYPES } from './runs.js';

const args = process.argv.slice(2);
const USAGE = `usage: mors-check FILE... [--format text|json|github|sarif] [--json]
       mors-check PRESET --runs [--select option=value]... [--type normal|continue|regenerate|swipe|impersonate|quiet] [--group] [--json]
       mors-check PRESET --against ORIGINAL.json [--regex PACK.json]...   compare with the original SillyTavern preset,
                                      converted again with the same regex packs, text by text
  --select option=value   an answer (option=a,b for several; option= for none; a block switch: block_id=true|false)`;
if (args.includes('--help') || args.includes('-h')) { console.log(USAGE); process.exit(0); }
const take = (name) => { const k = args.indexOf(name); if (k < 0) return false; args.splice(k, 1); return true; };
const values = (name) => { const out = []; let k; while ((k = args.indexOf(name)) >= 0) out.push(...args.splice(k, 2).slice(1)); return out; };
const formatArg = values('--format')[0];
const format = take('--json') ? 'json' : formatArg ?? 'text';
const asJson = format === 'json';
if (!['text', 'json', 'github', 'sarif'].includes(format)) { console.error(`mors-check: --format takes text, json, github or sarif, not "${format}"`); process.exit(2); }
const against = values('--against')[0];
const regexPacks = values('--regex');
const runs = take('--runs');
const group = take('--group');
const selects = values('--select');
const type = values('--type')[0] ?? 'normal';
const files = args;
if (!files.length || ((runs || against) && files.length !== 1) || !GEN_TYPES.includes(type)) {
  console.error(USAGE);
  process.exit(2);
}

if (against) {
  const { compareWithOriginal } = await import('./against.js');
  const doc = JSON.parse(readFileSync(files[0], 'utf8'));
  const r = compareWithOriginal(doc, readFileSync(against, 'utf8'), { filename: basename(against), regex: regexPacks.map((f) => readFileSync(f, 'utf8')) });
  if (asJson) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  console.log(`Compared with a fresh conversion of ${basename(against)}:`);
  console.log(`  ${r.unchanged} blocks unchanged (text, source, role, placement, generation types, overrides)`);
  for (const c of r.changed) console.log(`  changed: ${c.block} (${c.fields.join(', ')})`);
  if (r.removed.length) console.log(`  removed: ${r.removed.join(', ')}`);
  if (r.added.length) console.log(`  added: ${r.added.join(', ')}`);
  for (const t of r.transforms) console.log(`  transform ${t.transform}: ${t.change}`);
  if (r.variables.length) console.log(`  variable defaults changed: ${r.variables.join(', ')}`);
  if (!r.changed.length && !r.removed.length && !r.added.length && !r.transforms.length && !r.variables.length) {
    console.log('  No block changed compared with a fresh conversion.');
  }
  if (r.lost.length) {
    console.log('Still not carried over from the original (the conversion notes):');
    for (const n of r.lost) {
      console.log(`  lost: ${n.text}${n.entries.length ? `\n        entries: ${n.entries.join(', ')}` : ''}${(n.where ?? []).map((w) => `\n        ${w}`).join('')}`);
    }
  }
  console.log('This compares the preset with the converter\'s output, not with the prompt the original app sends; compare the two apps\' prompt previews before you call the output the same.');
  process.exit(0);
}

if (runs) {
  const doc = JSON.parse(readFileSync(files[0], 'utf8'));
  if (doc.format !== 'mors.preset') { console.error('mors-check --runs: this is not a MORS preset'); process.exit(2); }
  const selection = {};
  for (const s of selects) {
    const m = s.match(/^([a-z][a-z0-9_]*)=(.*)$/);
    if (!m) { console.error(`mors-check: --select takes option=value, not "${s}"`); process.exit(2); }
    const v = m[2];
    selection[m[1]] = v === '' ? [] : v === 'true' ? true : v === 'false' ? false : v.includes(',') ? v.split(',').filter(Boolean) : v;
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
    const app = source.source.split('@')[0] === 'sillytavern' ? 'SillyTavern' : source.source.split('@')[0];
    if (!source.differences.length) console.log(`Matches the original ${app} prompt list: ${source.compared} prompts compared.`);
    else {
      console.log(`Differs from the original ${app} prompt list in ${source.differences.length} of ${source.compared} prompts:`);
      for (const d of source.differences) console.log(`  ${d.block}: was ${d.before ? 'on' : 'off'}, now ${d.now === true ? 'runs' : d.now === false ? 'off' : 'depends on the chat'}`);
    }
    const n = source.not_compared;
    const parts = [n.headings && `${n.headings} header${n.headings === 1 ? '' : 's'} (now groups)`, n.empty && `${n.empty} empty slot${n.empty === 1 ? '' : 's'}`,
      n.missing && `${n.missing} name${n.missing === 1 ? '' : 's'} with no prompt in the file`].filter(Boolean);
    if (parts.length) console.log(`  Not compared, from the ${source.listed} entries of the list: ${parts.join(', ')}.`);
    if (source.added.length) console.log(`  Added by the conversion: ${source.added.length} block${source.added.length === 1 ? '' : 's'}, ${source.added_running} of them running (${source.added.join(', ')}). Running blocks can still send nothing when their source is empty.`);
  }
  for (const c of choices) {
    console.log(`  ${c.option} = ${c.value}: ${c.changed.length ? c.changed.join('; ') : 'same as the defaults'}`);
  }
  process.exit(source && source.differences.length ? 1 : 0);
}

let failed = false;
const reports = [];
const located = []; // { file, item, line, col } for github and sarif
for (const file of files) {
  const bytes = new Uint8Array(readFileSync(file));
  const report = checkBytes(bytes, { filename: basename(file) });
  reports.push(report);
  if (report.verdict === 'fail') failed = true;
  if (format === 'github' || format === 'sarif') {
    const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, '');
    let doc = null;
    try { doc = JSON.parse(text); } catch { /* not JSON (a PNG card, a broken file): line 1 */ }
    const locations = doc ? jsonLocations(text) : new Map();
    for (const item of report.items) {
      // a JSON Lines chat file is not one JSON text: its findings carry their line
      const { line, col } = item.line ? { line: item.line, col: 1 } : doc ? locate(item, text, doc, locations) : { line: 1, col: 1 };
      located.push({ file, item, line, col });
    }
    continue;
  }
  if (asJson) continue;
  const head = { pass: 'PASS', fail: 'FAIL', foreign: 'NOT MORS', unknown: '???' }[report.verdict];
  console.log(`${head}  ${file}  (${report.label}${report.name ? `: ${report.name}` : ''})`);
  for (const i of report.items) {
    const pos = i.pos ? ` (line ${i.pos.line}, column ${i.pos.col})` : i.line && !String(i.where).startsWith('line ') ? ` (line ${i.line})` : '';
    console.log(`  ${i.level.padEnd(7)} ${i.title} — ${i.where}${i.detail ? `: ${i.detail}` : ''}${pos}`);
  }
  const s = report.summary ?? {};
  if (s.profiles) console.log(`  needs: ${s.profiles.join(', ')}; state ${s.state}`);
  if (s.profile) console.log(`  lore profile: ${s.profile}`);
  if (report.conversions?.length) console.log(`  can be converted: mors-convert ${basename(file)}`);
}
if (asJson) console.log(JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2));
if (format === 'github') {
  // workflow commands: https://docs.github.com/actions/reference/workflow-commands-for-github-actions
  const data = (v) => String(v).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  const prop = (v) => data(v).replace(/:/g, '%3A').replace(/,/g, '%2C');
  for (const { file, item, line, col } of located) {
    const kind = item.level === 'error' ? 'error' : item.level === 'warning' ? 'warning' : 'notice';
    const message = `${item.where}${item.detail ? `: ${item.detail}` : ''}. ${item.fix ?? ''}`.trim();
    console.log(`::${kind} file=${prop(file)},line=${line},col=${col},title=${prop(`MORS: ${item.title}`)}::${data(message)}`);
  }
  for (const r of reports) if (r.verdict === 'fail') console.log(`::error title=MORS::${data(`${r.filename ?? ''} does not pass the MORS checker`)}`);
}
if (format === 'sarif') {
  const rules = new Map();
  for (const { item } of located) {
    if (!rules.has(item.code)) {
      rules.set(item.code, { id: item.code, name: item.code, shortDescription: { text: item.title }, fullDescription: { text: item.explain ?? item.title },
        help: { text: item.fix ?? '' }, helpUri: 'https://docs.mors-rp.org/reference/checker-findings/', defaultConfiguration: { level: item.level } });
    }
  }
  const sarif = {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: { driver: { name: 'mors-check', informationUri: 'https://docs.mors-rp.org/check/', version: pkg.version, rules: [...rules.values()] } },
      results: located.map(({ file, item, line, col }) => ({
        ruleId: item.code,
        ruleIndex: [...rules.keys()].indexOf(item.code),
        level: item.level,
        message: { text: `${item.title}: ${item.where}${item.detail ? `: ${item.detail}` : ''}` },
        locations: [{ physicalLocation: { artifactLocation: { uri: file.replace(/\\/g, '/') }, region: { startLine: line, startColumn: col } } }],
      })),
    }],
  };
  console.log(JSON.stringify(sarif, null, 2));
}
process.exit(failed ? 1 : 0);
