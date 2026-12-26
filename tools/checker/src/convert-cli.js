#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// mors-convert FILE [--to mors|sillytavern|card-book] [-o OUT] [--regex PACK.json]... [--select ID=VALUE]... [SillyTavern settings]
// Converts chat completion presets between SillyTavern and MORS Preset 0.1 (MORS -> SillyTavern with the answers built
// in), lorebooks between SillyTavern (World Info, card lorebooks, PNG cards) and MORS Lore 0.1, and chats between
// SillyTavern chat files (JSON Lines) and MORS Chat 0.1; a MORS lorebook also becomes a Character Card V3 lorebook
// (--to card-book).
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { checkText, convertToMors, convertToSillyTavern, convertToCardBook, presetQuestions, textOf, ST_SETTINGS_DEFAULTS } from './index.js';

const USAGE = `usage: mors-convert FILE [--to mors|sillytavern|card-book] [-o OUT] [--regex PACK.json]... [--select ID=VALUE]...
  A SillyTavern preset, lorebook (World Info), character card (JSON or PNG) or chat file (.jsonl) becomes MORS; a MORS
  lorebook, preset or chat becomes SillyTavern's. --to picks the direction when it isn't clear; --to card-book turns a MORS lorebook into a
  Character Card V3 lorebook (spec lorebook_v3), for a card or container that carries one next to the MORS file.
  --regex PACK.json        regex scripts exported from SillyTavern's Regex extension, converted with a preset
  --select ID=VALUE        an answer for a MORS preset going to SillyTavern: a choice value (several: a,b; none: empty),
                           text, a number, or on/off for a toggle or block switch. Unanswered ones take the defaults.
  --questions              list a MORS preset's questions and current answers, then stop
  --fork-source CHAT.jsonl a SillyTavern branch or checkpoint: the chat it came from, which holds the fork point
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
const selectSpecs = [];
let listQuestions = false;
let forkSource = null;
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
    else if (a === '--select') selectSpecs.push(v());
    else if (a === '--questions') listQuestions = true;
    else if (a === '--fork-source') forkSource = v();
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
  if (to && !['mors', 'sillytavern', 'card-book'].includes(to)) throw new Error('--to takes mors, sillytavern or card-book');
} catch (e) {
  console.error(`mors-convert: ${e.message}\n\n${USAGE}`);
  process.exit(2);
}

const text = textOf(new Uint8Array(readFileSync(file)));
if (text === null) { console.error('mors-convert: this PNG has no character card inside'); process.exit(1); }
const report = checkText(text, { filename: basename(file) });
const target = to ?? (report.kind === 'lore' || report.kind === 'preset' || report.kind === 'chat' ? 'sillytavern' : 'mors');
const canMors = report.conversions?.some((c) => c === 'mors' || c === 'mors-chat');
const canSt = report.conversions?.some((c) => c === 'sillytavern' || c === 'sillytavern-chat');
if (forkSource && report.kind !== 'st-chat') { console.error('mors-convert: --fork-source goes with a SillyTavern chat file'); process.exit(2); }
if ((selectSpecs.length || listQuestions) && report.kind !== 'preset') { console.error('mors-convert: --select and --questions go with a MORS preset'); process.exit(2); }
let selection = {};
if (report.kind === 'preset') {
  const doc = JSON.parse(text);
  const known = new Map(presetQuestions(doc).map((q) => [q.id, q]));
  try {
    for (const spec of selectSpecs) {
      const m = /^([^=]+)=(.*)$/s.exec(spec);
      if (!m) throw new Error(`--select takes ID=VALUE, not "${spec}"`);
      const q = known.get(m[1].trim());
      if (!q) throw new Error(`no option or block switch "${m[1].trim()}" (see --questions)`);
      const raw = m[2].trim();
      if (q.type === 'toggle') { if (!['on', 'off', 'true', 'false'].includes(raw)) throw new Error(`${q.id} takes on or off`); selection[q.id] = raw === 'on' || raw === 'true'; }
      else if (q.type === 'number') { const n = Number(raw); if (raw === '' || !Number.isFinite(n)) throw new Error(`${q.id} takes a number`); selection[q.id] = n; }
      else if (q.type === 'text') selection[q.id] = m[2];
      else {
        const values = raw ? raw.split(',').map((x) => x.trim()) : [];
        const bad = values.find((x) => !q.choices.some((c) => c.value === x));
        if (bad) throw new Error(`${q.id} has no answer "${bad}"; answers: ${q.choices.map((c) => c.value).join(', ')}`);
        if (values.length > q.max || values.length < q.min) {
          throw new Error(`${q.id} takes ${q.min === q.max ? q.max : q.min ? `${q.min} to ${q.max}` : `up to ${q.max}`} answer${q.max === 1 ? '' : 's'}, not ${values.length}`);
        }
        selection[q.id] = q.max === 1 ? values[0] ?? null : values;
      }
    }
  } catch (e) { console.error(`mors-convert: ${e.message}`); process.exit(2); }
  if (listQuestions) {
    for (const q of presetQuestions(doc, selection)) {
      const value = Array.isArray(q.value) ? q.value.join(',') || '(none)' : q.value === null ? '(none)' : typeof q.value === 'boolean' ? (q.value ? 'on' : 'off') : JSON.stringify(q.value);
      const answers = q.choices ? `  [${q.choices.map((c) => c.value).join(', ')}]` : '';
      console.log(`${q.id} = ${value}${q.active ? '' : '  (does not apply now)'}  -- ${q.kind === 'switch' ? 'block switch' : q.type}: ${q.label}${answers}`);
    }
    process.exit(0);
  }
}
if (target === 'mors' && !canMors) {
  console.error(`mors-convert: can't convert ${report.label.toLowerCase()} to MORS`);
  process.exit(1);
}
if (target === 'card-book' && (report.kind !== 'lore' || !report.conversions?.includes('sillytavern'))) {
  console.error(report.kind === 'lore' ? 'mors-convert: fix the errors first (run mors-check)' : 'mors-convert: --to card-book needs a MORS lorebook');
  process.exit(1);
}
if (target === 'sillytavern' && !canSt) {
  console.error(report.kind === 'lore' || report.kind === 'preset' || report.kind === 'chat' ? 'mors-convert: fix the errors first (run mors-check)' : 'mors-convert: --to sillytavern needs a MORS lorebook, preset or chat');
  process.exit(1);
}
const regex = regexFiles.map((f) => readFileSync(f, 'utf8'));
if (regex.length && report.kind !== 'st-preset') { console.error('mors-convert: --regex goes with a SillyTavern preset'); process.exit(2); }
const source = forkSource ? { text: readFileSync(forkSource, 'utf8'), filename: basename(forkSource) } : undefined;
const r = target === 'mors' ? convertToMors(text, { settings, filename: basename(file), regex, source })
  : target === 'card-book' ? convertToCardBook(text) : convertToSillyTavern(text, { selection });
const dest = out ?? join(dirname(file), r.filename);
writeFileSync(dest, r.text);
console.error(`wrote ${dest}`);
for (const n of r.notes) {
  console.error(`  ${n.kind.padEnd(7)} ${n.text}${n.entries.length ? `\n          entries: ${n.entries.join(', ')}` : ''}${Array.isArray(n.where) && n.where.length ? n.where.map((w) => `\n          ${w}`).join('') : ''}`);
  for (const line of n.settings ?? []) console.error(`          - ${line}`);
}
if (r.check && r.check.verdict !== 'pass') {
  console.error(`  The new file does not pass the checker yet (${r.check.counts.error} errors). Run mors-check on it.`);
  process.exit(1);
}
