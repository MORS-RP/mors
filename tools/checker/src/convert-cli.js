#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// mors-convert FILE [--to mors|sillytavern] [-o OUT] [--regex PACK.json]... [SillyTavern settings]
// Converts SillyTavern chat completion presets to MORS Preset 0.1, and lorebooks between SillyTavern (World Info,
// card lorebooks, PNG cards) and MORS Lore 0.1.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { checkText, convertToMors, convertToSillyTavern, textOf, ST_SETTINGS_DEFAULTS } from './index.js';

const USAGE = `usage: mors-convert FILE [--to mors|sillytavern] [-o OUT] [--regex PACK.json]...
  A SillyTavern preset, lorebook (World Info) or character card (JSON or PNG) becomes MORS; a MORS lorebook becomes a
  SillyTavern lorebook. --to picks the direction when it isn't clear.
  --regex PACK.json        regex scripts exported from SillyTavern's Regex extension, converted with a preset
SillyTavern settings a lorebook was used with (defaults are a fresh SillyTavern install):
  --st-depth N            scan depth (${ST_SETTINGS_DEFAULTS.depth})
  --st-whole-words on|off match whole words (${ST_SETTINGS_DEFAULTS.matchWholeWords ? 'on' : 'off'})
  --st-case on|off        case-sensitive keys (${ST_SETTINGS_DEFAULTS.caseSensitive ? 'on' : 'off'})
  --st-names on|off       include names (${ST_SETTINGS_DEFAULTS.includeNames ? 'on' : 'off'})
  --st-recursive on|off   recursive scan (${ST_SETTINGS_DEFAULTS.recursive ? 'on' : 'off'})
  --st-max-steps N        max recursion steps, 0 = no limit (${ST_SETTINGS_DEFAULTS.maxRecursionSteps})
  --st-group-scoring on|off  use group scoring (${ST_SETTINGS_DEFAULTS.useGroupScoring ? 'on' : 'off'})`;

const args = process.argv.slice(2);
const settings = {};
let to = null;
let out = null;
let file = null;
const regexFiles = [];
const onOff = (v, flag) => {
  if (v !== 'on' && v !== 'off') throw new Error(`${flag} takes on or off`);
  return v === 'on';
};
const num = (v, flag) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${flag} takes a whole number`);
  return n;
};
try {
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const v = () => { if (i + 1 >= args.length) throw new Error(`${a} needs a value`); return args[++i]; };
    if (a === '--to') to = v();
    else if (a === '-o' || a === '--out') out = v();
    else if (a === '--regex') regexFiles.push(v());
    else if (a === '--st-depth') settings.depth = num(v(), a);
    else if (a === '--st-whole-words') settings.matchWholeWords = onOff(v(), a);
    else if (a === '--st-case') settings.caseSensitive = onOff(v(), a);
    else if (a === '--st-names') settings.includeNames = onOff(v(), a);
    else if (a === '--st-recursive') settings.recursive = onOff(v(), a);
    else if (a === '--st-max-steps') settings.maxRecursionSteps = num(v(), a);
    else if (a === '--st-group-scoring') settings.useGroupScoring = onOff(v(), a);
    else if (a === '-h' || a === '--help') { console.log(USAGE); process.exit(0); }
    else if (!file && !a.startsWith('-')) file = a;
    else throw new Error(`unknown argument ${a}`);
  }
  if (!file) throw new Error('no input file');
  if (to && to !== 'mors' && to !== 'sillytavern') throw new Error('--to takes mors or sillytavern');
} catch (e) {
  console.error(`mors-convert: ${e.message}\n\n${USAGE}`);
  process.exit(2);
}

const text = textOf(new Uint8Array(readFileSync(file)));
if (text === null) { console.error('mors-convert: this PNG has no character card inside'); process.exit(1); }
const report = checkText(text, { filename: basename(file) });
const target = to ?? (report.kind === 'lore' ? 'sillytavern' : 'mors');
if (target === 'mors' && !report.conversions?.includes('mors')) {
  console.error(`mors-convert: can't convert ${report.label.toLowerCase()} to MORS`);
  process.exit(1);
}
if (target === 'sillytavern' && !report.conversions?.includes('sillytavern')) {
  console.error(report.kind === 'lore' ? 'mors-convert: fix the errors first (run mors-check)' : 'mors-convert: --to sillytavern needs a MORS lorebook');
  process.exit(1);
}
const regex = regexFiles.map((f) => readFileSync(f, 'utf8'));
if (regex.length && report.kind !== 'st-preset') { console.error('mors-convert: --regex goes with a SillyTavern preset'); process.exit(2); }
const r = target === 'mors' ? convertToMors(text, { settings, filename: basename(file), regex }) : convertToSillyTavern(text);
const dest = out ?? join(dirname(file), r.filename);
writeFileSync(dest, r.text);
console.error(`wrote ${dest}`);
for (const n of r.notes) {
  console.error(`  ${n.kind.padEnd(7)} ${n.text}${n.entries.length ? `\n          entries: ${n.entries.join(', ')}` : ''}`);
  for (const line of n.settings ?? []) console.error(`          - ${line}`);
}
if (r.check && r.check.verdict !== 'pass') {
  console.error(`  The new file does not pass the checker yet (${r.check.counts.error} errors). Run mors-check on it.`);
  process.exit(1);
}
