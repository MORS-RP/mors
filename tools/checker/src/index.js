// SPDX-License-Identifier: Apache-2.0
// MORS checker: one call turns a file into a report that people can read.
// Runs the same in Node and in the browser; nothing is sent anywhere.
import { detect, labelFor, cardFromPng, MORS_VERSIONS } from './detect.js';
import { schemaFindings } from './schema.js';
import { presetFindings, presetProfiles } from './preset.js';
import { loreFindings, loreReservedFindings, loreUnboundReserved } from './lore.js';
import { foreignBookFindings, stPresetFindings } from './foreign.js';
import { ENGINES, ENGINE_NOTE, LORE_FEATURES, loreFeatures, loreProfile, engineSummary } from './engines.js';
import { MESSAGES, messageFor } from './messages.js';
import { isObj, arr } from './common.js';
import { stLoreToMors, morsLoreToSt, morsLoreToCardBook, ST_SETTINGS_DEFAULTS, ST_VERSION, CONVERSION_NOTES as LORE_NOTES } from './convert/sillytavern-lore.js';
import { stPresetToMors, PRESET_NOTES } from './convert/sillytavern-preset.js';
import { bakePresetToSt, presetQuestions, BAKE_NOTES } from './convert/to-sillytavern.js';

// The trace viewer's logic (Trace 0.2 and 0.3): open, explain turn by turn, compare (website page /trace/).
export { loadTrace } from './trace/load.js';
export { explainTurn, explainEvent, explainRun } from './trace/explain.js';
export { compareTraces } from './trace/compare.js';

export const CONVERSION_NOTES = { ...LORE_NOTES, ...PRESET_NOTES, ...BAKE_NOTES };
export { presetQuestions };
export { MESSAGES, ENGINES, ENGINE_NOTE, LORE_FEATURES, ST_SETTINGS_DEFAULTS, ST_VERSION };

const LEVEL_RANK = { error: 0, warning: 1, note: 2 };
const PROFILE_LABEL = { core: 'Core', logic: 'Logic', state: 'State', transforms: 'Transforms' };

/**
 * A state level as people read it (Preset §9.6, §13): "S1", or "S2 within window 20" for
 * `{ "level": "S2", "window": 20 }`; null for a value that is not a level.
 */
export function stateLevelLabel(level) {
  if (typeof level === 'string') return level;
  if (isObj(level)) return `${typeof level.level === 'string' ? level.level : 'S2'} within window ${level.window ?? '?'}`;
  return null;
}

function finish(report, raw) {
  const seen = new Set();
  const items = [];
  for (const f of raw) {
    const key = `${f.code}\u0000${f.where}\u0000${f.detail}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const m = messageFor(f.code);
    items.push({ ...f, level: f.level ?? m.level, title: m.title, explain: m.explain, fix: m.fix });
  }
  items.sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level]);
  const counts = { error: 0, warning: 0, note: 0 };
  for (const i of items) counts[i.level]++;
  return { ...report, items, counts };
}

function jsonError(text, e) {
  const m = String(e.message).match(/position (\d+)/);
  let detail = String(e.message).replace(/^JSON\.parse: /, '');
  if (m) {
    const before = text.slice(0, Number(m[1])).split(/\r\n|\r|\n/);
    detail = `the problem is near line ${before.length}, column ${before.at(-1).length + 1}`;
  }
  return detail;
}

const featureList = (keys) => keys.map((k) => ({ key: k, label: LORE_FEATURES[k].label, note: LORE_FEATURES[k].note }));

/**
 * Check the text of a file.
 * @param {string} text
 * @param {{filename?: string}} [opts]
 */
export function checkText(text, { filename } = {}) {
  const base = { filename, kind: 'unknown', label: labelFor('unknown'), name: null, version: null, summary: {} };
  let doc;
  try {
    doc = JSON.parse(text.replace(/^﻿/, ''));
  } catch (e) {
    return finish({ ...base, kind: 'invalid', label: 'Not JSON', verdict: 'unknown' }, [{ code: 'json.invalid', where: 'the file', detail: jsonError(text, e) }]);
  }
  const d = detect(doc);
  const report = { ...base, kind: d.kind, label: labelFor(d.kind), version: d.version ?? null };

  if (d.kind === 'preset' || d.kind === 'lore' || d.kind === 'trace') {
    const known = MORS_VERSIONS[`mors.${d.kind}`];
    report.name = d.kind === 'lore' ? doc.book?.name ?? null : doc.name ?? doc.id ?? null;
    if (!known.includes(doc.version)) {
      // another version fails the schema, so the file is refused: it is still checked for reserved names (Preset §12;
      // a book with another version is not bound, Lore §3.1, §3.2)
      const reservedNames = d.kind === 'preset' ? presetFindings(doc).filter((f) => f.check === 'reserved_name')
        : d.kind === 'lore' ? loreUnboundReserved(doc) : [];
      return finish({ ...report, verdict: 'fail' }, [{ code: 'format.version', where: 'version', detail: `the file says ${JSON.stringify(doc.version)}; this checker knows ${known.join(' and ')}` }, ...reservedNames]);
    }
    // schema items carry the module's code; a lore entry without a usable id is named by its index (Lore §3.1)
    const items = schemaFindings(doc).map((f) => {
      if (d.kind === 'preset') return { ...f, spec: 'preset.invalid', check: 'schema' };
      if (d.kind === 'lore') {
        const m = /^\/entries\/(\d+)(\/|$)/.exec(f.path ?? '');
        const e = m ? doc.entries?.[Number(m[1])] : null;
        const idless = m && !(typeof e?.id === 'string' && e.id !== '');
        return { ...f, spec: 'lore.invalid', check: 'schema', ...(idless ? { data: { index: Number(m[1]) } } : {}) };
      }
      return f;
    });
    if (d.kind === 'preset') {
      // a file the schema refuses gets its reserved names and no other static check (§12, as Lore §3.2)
      const refused = items.length > 0;
      items.push(...presetFindings(doc).filter((f) => !refused || f.check === 'reserved_name'));
      const used = presetProfiles(doc);
      const needs = new Set(used);
      if (needs.has('state')) needs.add('logic');
      // a declared list is compared as written: State brings Logic, so a list with state but not logic misses it;
      // an empty list misses Core (§13)
      const listed = arr(doc.requires?.profiles);
      if (!refused && Array.isArray(doc.requires?.profiles)) {
        const missing = ['core', 'logic', 'state', 'transforms'].filter((p) => needs.has(p) && !listed.includes(p));
        if (missing.length) items.push({ code: 'requires_profiles', spec: 'preset.profiles', where: 'requires › profiles', path: '/requires/profiles', detail: `also uses: ${missing.map((p) => PROFILE_LABEL[p]).join(', ')}` });
      }
      report.summary = {
        stats: [count(doc.options, 'option'), count(doc.blocks, 'block'), count(doc.captures, 'capture'), count(doc.transforms, 'transform')].filter(Boolean),
        profiles: ['core', 'logic', 'state', 'transforms'].filter((p) => needs.has(p)).map((p) => PROFILE_LABEL[p]),
        // the lowest level the preset supports: what it declares, else S1 when it uses State (§9.6, §13)
        state: stateLevelLabel(doc.requires?.state) ?? (needs.has('state') ? 'S1' : 'S0'),
      };
    } else if (d.kind === 'lore') {
      // reserved names are checked on any book, the schema's verdict aside ("fails both checks", Lore §3.2). A book
      // that fails the schema outside `entries`, or holds a reserved name outside its entries, is not bound: its
      // entries are not checked, not even against the schema, and the book gets one `reserved_name` if it holds a
      // reserved name anywhere, its entries included (Lore §3.1, §3.2)
      const reserved = loreReservedFindings(doc);
      const inEntries = (f) => /^\/entries\/\d+(\/|$)/.test(f.path ?? '');
      const bookInvalid = reserved.bookInvalid || items.some((f) => typeof f.path === 'string' && !inEntries(f));
      const schemaInvalid = new Set(items.map((f) => /^\/entries\/(\d+)/.exec(f.path ?? '')?.[1]).filter(Boolean).map(Number));
      if (bookInvalid) {
        for (let i = items.length - 1; i >= 0; i--) if (inEntries(items[i])) items.splice(i, 1);
        items.push(...loreUnboundReserved(doc));
      } else {
        items.push(...reserved.items);
        items.push(...loreFindings(doc, { schemaInvalid, reservedInvalid: reserved.entryInvalid }));
      }
      const features = loreFeatures(doc);
      report.summary = {
        stats: [count(doc.entries, 'entry', 'entries')].filter(Boolean),
        profile: loreProfile(features, doc),
        features: featureList(features),
        engines: features.length ? engineSummary(features) : [],
        engineNote: ENGINE_NOTE,
      };
    } else {
      report.summary = { stats: [count(doc.turns, 'turn'), count(doc.events, 'event')].filter(Boolean) };
    }
    const errors = items.filter((f) => (f.level ?? messageFor(f.code).level) === 'error').length;
    const warnings = items.filter((f) => (f.level ?? messageFor(f.code).level) === 'warning').length;
    const appSpecific = Object.keys(isObj(doc.native) ? doc.native : {}).length + Object.keys(isObj(doc.extensions) ? doc.extensions : {}).length;
    if (!errors && !warnings && !appSpecific) items.push({ code: 'portable_ok', where: 'the file', detail: '' });
    const conversions = (d.kind === 'lore' || d.kind === 'preset') && !errors ? ['sillytavern'] : [];
    return finish({ ...report, verdict: errors ? 'fail' : 'pass', conversions }, items);
  }

  if (d.kind === 'mors-test') return finish({ ...report, verdict: 'unknown', name: doc.name ?? null }, [{ code: 'format.test', where: 'format', detail: doc.format }]);

  if (d.kind === 'card') {
    report.name = d.card.name ?? null;
    report.label = `Character card ${d.version}`;
    if (!isObj(d.book) || !arr(d.book.entries).length) return finish({ ...report, verdict: 'foreign', conversions: [] }, [{ code: 'card_no_book', where: 'the card', detail: '' }]);
    return foreignBook({ ...report, label: `Character card ${d.version} with a lorebook` }, d.book, 'card-book');
  }
  if (d.kind === 'st-worldinfo' || d.kind === 'card-book') {
    const book = d.kind === 'card-book' && isObj(d.book) ? d.book : doc;
    report.name = typeof book.name === 'string' ? book.name : null;
    if (doc.spec === 'lorebook_v3') report.label = 'Character Card V3 lorebook';
    return foreignBook(report, book, d.kind);
  }
  if (d.kind === 'agnai-memory') {
    report.name = doc.name ?? null;
    return finish({ ...report, verdict: 'foreign', summary: { stats: [count(doc.entries, 'entry', 'entries')] } }, [{ code: 'format.foreign', where: 'the file', detail: labelFor(d.kind) }]);
  }
  if (d.kind === 'st-preset') {
    report.name = typeof doc.name === 'string' ? doc.name : null;
    const r = stPresetFindings(doc);
    return finish({ ...report, verdict: 'foreign', summary: { stats: r.stats }, conversions: ['mors'] }, [{ code: 'format.foreign', where: 'the file', detail: labelFor(d.kind) }, ...r.items]);
  }
  return finish({ ...report, verdict: 'unknown' }, [{ code: 'format.unknown', where: 'the file', detail: describeUnknown(doc) }]);
}

/** A file name without characters that file systems refuse. */
function fileName(name, suffix) {
  const base = String(name || 'lorebook').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'lorebook';
  return base + suffix;
}

function parse(input) {
  return typeof input === 'string' ? JSON.parse(input.replace(/^﻿/, '')) : input;
}

/**
 * Convert a SillyTavern lorebook, a Character Card V2/V3 (JSON text or parsed) or a card lorebook to MORS Lore 0.1.
 * The result is checked again, so the caller can show whether the new file passes.
 * @param {string|object} input
 * @param {{settings?: object, filename?: string}} [opts]
 */
export function convertToMors(input, { settings, filename, regex } = {}) {
  const doc = parse(input);
  const base = typeof filename === 'string' ? filename.replace(/\.(json|png)$/i, '') : undefined;
  if (detect(doc).kind === 'st-preset') {
    const { doc: output, notes, from } = stPresetToMors(doc, { name: base, regex: (regex ?? []).map(parse) });
    const text = JSON.stringify(output, null, 2) + '\n';
    const out = fileName(output.name, '.mors.json');
    return { kind: 'preset', output, text, filename: out, notes, from, check: checkText(text, { filename: out }) };
  }
  const name = isObj(doc.entries) ? base : undefined;
  const { doc: output, notes, from } = stLoreToMors(doc, { settings, name });
  const text = JSON.stringify(output, null, 2) + '\n';
  const out = fileName(output.book.name, '.mors.json');
  return { kind: 'lore', output, text, filename: out, notes, from, check: checkText(text, { filename: out }) };
}

/**
 * Convert a MORS lorebook to a SillyTavern World Info file (import it in SillyTavern's World Info panel), or a MORS
 * preset to a SillyTavern chat completion preset with the reader's answers built in (`selection`: {optionId: value},
 * {blockId: true|false} for block switches; missing answers take the preset's defaults).
 * @param {string|object} input
 * @param {{selection?: object}} [opts]
 */
export function convertToSillyTavern(input, { selection } = {}) {
  const doc = parse(input);
  if (doc?.format === 'mors.preset') {
    const { file, notes } = bakePresetToSt(doc, { selection: selection ?? {} });
    return { kind: 'preset', output: file, text: JSON.stringify(file, null, 2) + '\n', filename: fileName(doc.name ?? 'preset', '.json'), notes,
      questions: presetQuestions(doc, selection ?? {}) };
  }
  const { file, notes, settings } = morsLoreToSt(doc);
  return { kind: 'lore', output: file, text: JSON.stringify(file, null, 2) + '\n', filename: fileName(doc.book?.name, '.json'), notes, settings };
}

/**
 * A MORS lorebook as a Character Card V3 lorebook (`{ spec: 'lorebook_v3', data }`), for cards and containers that
 * carry a card lorebook next to the MORS file.
 */
export function convertToCardBook(input) {
  const doc = parse(input);
  if (doc?.format !== 'mors.lore') throw new Error('only a MORS lorebook becomes a card lorebook');
  const { book, notes } = morsLoreToCardBook(doc);
  return { kind: 'card-book', output: book, text: JSON.stringify(book, null, 2) + '\n', filename: fileName(doc.book?.name, '.card-lorebook.json'), notes };
}

function foreignBook(report, book, kind) {
  const r = foreignBookFindings(book, kind);
  const summary = {
    stats: [`${r.entryCount} ${r.entryCount === 1 ? 'entry' : 'entries'} switched on`],
    features: featureList(Object.keys(LORE_FEATURES).filter((k) => r.features.includes(k))),
    engines: r.features.length ? engineSummary(Object.keys(LORE_FEATURES).filter((k) => r.features.includes(k))) : [],
    engineNote: ENGINE_NOTE,
  };
  const conversions = r.entryCount || arr(book.entries).length || Object.keys(isObj(book.entries) ? book.entries : {}).length ? ['mors'] : [];
  return finish({ ...report, verdict: 'foreign', summary, conversions }, [{ code: 'format.foreign', where: 'the file', detail: report.label }, ...r.items]);
}

function count(list, one, many = `${one}s`) {
  const n = Array.isArray(list) ? list.length : 0;
  return n ? `${n} ${n === 1 ? one : many}` : null;
}

function describeUnknown(doc) {
  if (Array.isArray(doc)) return 'the file is a list, not an object';
  if (!isObj(doc)) return 'the file holds a single value, not an object';
  const keys = Object.keys(doc).slice(0, 6);
  return keys.length ? `its top-level fields are: ${keys.map((k) => `"${k}"`).join(', ')}` : 'the file is an empty object';
}

/**
 * Check the bytes of a file (JSON, or a PNG character card).
 * @param {Uint8Array} bytes
 * @param {{filename?: string}} [opts]
 */
export function checkBytes(bytes, { filename } = {}) {
  const text = textOf(bytes);
  if (text === null) return finish({ filename, kind: 'png', label: 'PNG picture', name: null, version: null, verdict: 'unknown', summary: {} }, [{ code: 'png.no_card', where: 'the picture', detail: '' }]);
  return checkText(text, { filename });
}

/** The JSON text of a file: the file itself, or the card inside a PNG (null if the PNG has none). */
export function textOf(bytes) {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return cardFromPng(bytes);
  return new TextDecoder('utf-8').decode(bytes);
}
