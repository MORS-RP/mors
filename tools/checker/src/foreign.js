// SPDX-License-Identifier: Apache-2.0
// Notes for files from other apps: SillyTavern World Info and chat completion presets, Character Card V2/V3
// lorebooks, Agnai memory books. These files are not MORS, so nothing here is an error of the file itself; the notes
// say which settings mean different things elsewhere, and which features other apps lack.
import { arr, isObj, walk, CONNECTION_NAMES, foreignTemplateAt, firstMacro, placeholdersIn } from './common.js';
import { loreRegexProblems } from './lore.js';

const ST_REGEX_KEY = /^\/([\s\S]+)\/([a-z]*)$/;

/** One lorebook entry in a common shape, from SillyTavern World Info or a V2/V3 card book. */
function normalise(e, index, kind) {
  const x = isObj(e.extensions) ? e.extensions : {};
  const pick = (...vals) => vals.find((v) => v !== undefined);
  const label = (pick(e.comment, e.name) || '').trim() || (kind === 'st-worldinfo' ? `entry ${pick(e.uid, index)}` : `entry ${index + 1}`);
  const keys = arr(pick(e.key, e.keys)).filter((k) => typeof k === 'string');
  const secondary = arr(pick(e.keysecondary, e.secondary_keys)).filter((k) => typeof k === 'string');
  const position = pick(e.position !== undefined && typeof e.position === 'number' ? e.position : undefined, x.position,
    e.position === 'before_char' ? 0 : e.position === 'after_char' ? 1 : undefined);
  return {
    label: label.length > 48 ? label.slice(0, 45) + '…' : label,
    keys,
    secondary,
    selective: pick(e.selective, true) !== false && secondary.length > 0,
    logic: pick(e.selectiveLogic, x.selectiveLogic, 0),
    constant: Boolean(e.constant),
    enabled: !(e.disable === true || e.enabled === false),
    position,
    probability: pick(e.probability, x.probability),
    useProbability: pick(e.useProbability, x.useProbability, true),
    group: pick(e.group, x.group, ''),
    sticky: pick(e.sticky, x.sticky, 0),
    cooldown: pick(e.cooldown, x.cooldown, 0),
    delay: pick(e.delay, x.delay, 0),
    wholeWords: pick(e.matchWholeWords, x.match_whole_words, null),
    scanDepth: pick(e.scanDepth, x.scan_depth, null),
    vectorized: Boolean(pick(e.vectorized, x.vectorized, false)),
    allRegex: e.use_regex === true,
    content: typeof e.content === 'string' ? e.content : '',
  };
}

function bookEntries(doc, kind) {
  const raw = kind === 'st-worldinfo' ? Object.values(isObj(doc.entries) ? doc.entries : {}) : arr(doc.entries);
  return raw.filter(isObj).map((e, i) => normalise(e, i, kind));
}

const listOf = (labels) => {
  const shown = labels.slice(0, 4).map((l) => `"${l}"`).join(', ');
  return labels.length > 4 ? `${shown} and ${labels.length - 4} more` : shown;
};

/** Notes and engine features for a lorebook from another app. */
export function foreignBookFindings(book, kind) {
  const out = [];
  const entries = bookEntries(book, kind).filter((e) => e.enabled);
  const features = new Set();
  const groups = { delay: [], whole: [], depth: [], macros: [], named: [], probGroup: [], regex: [], foreign: [] };
  for (const e of entries) {
    const triggered = !e.constant && e.keys.length > 0;
    if (e.delay > 0) { groups.delay.push(e.label); features.add('window_min'); }
    if (triggered && (e.wholeWords === null || e.wholeWords === undefined)) groups.whole.push(e.label);
    if (triggered && (e.scanDepth === null || e.scanDepth === undefined)) groups.depth.push(e.label);
    if (firstMacro(e.content)) groups.macros.push(e.label);
    if (foreignTemplateAt(e.content) >= 0) groups.foreign.push(e.label);
    if (e.position === 7) { groups.named.push(e.label); features.add('named'); }
    const chance = typeof e.probability === 'number' && e.probability < 100 && e.useProbability !== false;
    if (chance) features.add('probability');
    if (typeof e.group === 'string' && e.group.trim()) {
      features.add('group');
      if (chance) groups.probGroup.push(e.label);
    }
    if (e.selective) { features.add('secondary'); if (e.logic !== 0) features.add('secondary_logic'); }
    if (e.sticky > 0 || e.cooldown > 0) features.add('timing');
    if (e.position === 4) features.add('at_depth');
    if (e.position === 2 || e.position === 3) features.add('author_note');
    if (e.position === 5 || e.position === 6) features.add('example_slots');
    if (e.vectorized) features.add('retrieval');
    for (const k of [...e.keys, ...e.secondary]) {
      let pattern = null;
      let flags = '';
      if (e.allRegex) pattern = k;
      else {
        const m = k.match(ST_REGEX_KEY);
        if (m) { pattern = m[1]; flags = m[2]; }
      }
      if (pattern === null) continue;
      features.add('regex');
      const problems = loreRegexProblems(pattern, flags.replace(/[^imsu]/g, ''));
      if (problems.length) groups.regex.push(`${e.label}: ${problems[0]}`);
    }
  }
  if (typeof book.token_budget === 'number' && book.token_budget > 0) features.add('budget_book');
  const add = (code, labels, detail, level) => { if (labels.length) out.push({ code, where: listOf(labels), detail, level }); };
  add('delay_is_min_length', groups.delay, `${groups.delay.length} entr${groups.delay.length === 1 ? 'y uses' : 'ies use'} "delay"`);
  add('whole_words_unset', groups.whole, `${groups.whole.length} entr${groups.whole.length === 1 ? 'y leaves' : 'ies leave'} whole-word matching to the app`);
  add('explicit_scan', groups.depth, `${groups.depth.length} entr${groups.depth.length === 1 ? 'y uses' : 'ies use'} the app's global scan depth`);
  add('macro_in_content', groups.macros, 'entry text contains {{ }} macros other than {{char}} and {{user}}', 'note');
  add('foreign_template', groups.foreign, 'entry text contains <% … %>');
  add('named_outlet', groups.named, 'entries placed in named outlets');
  add('probability_in_group', groups.probGroup, 'entries with a chance below 100% inside a group');
  for (const r of groups.regex.slice(0, 8)) out.push({ code: 'foreign_regex', where: r.split(': ')[0], detail: r.slice(r.indexOf(': ') + 2) });
  if (groups.regex.length > 8) out.push({ code: 'foreign_regex', where: 'more entries', detail: `${groups.regex.length - 8} more regex keys with the same kind of problem` });
  return { items: out, features: [...features], entryCount: entries.length };
}

/** Notes for a SillyTavern chat completion preset. */
export function stPresetFindings(doc) {
  const out = [];
  const prompts = arr(doc.prompts).filter(isObj);
  const macroNames = new Set();
  const foreign = [];
  const slots = new Map();
  for (const p of prompts) {
    const text = typeof p.content === 'string' ? p.content : '';
    if (foreignTemplateAt(text) >= 0) foreign.push(p.name || p.identifier || 'a prompt');
    for (const x of placeholdersIn(text)) slots.set(x, p.name || p.identifier || 'a prompt');
    for (const m of text.matchAll(/\{\{\s*([a-zA-Z_]+)(::|\s|\}\})/g)) {
      const name = m[1].toLowerCase();
      if (!['char', 'user', 'original'].includes(name)) macroNames.add(name);
    }
  }
  if (foreign.length) out.push({ code: 'foreign_template', where: listOf(foreign), detail: 'prompt text contains <% … %>' });
  if (slots.size) {
    const names = [...slots.keys()];
    out.push({ code: 'extension_placeholders', where: listOf([...new Set(slots.values())]),
      detail: `${names.length} slot${names.length === 1 ? '' : 's'}: ${names.slice(0, 6).join(', ')}${names.length > 6 ? ', …' : ''}` });
  }
  if (macroNames.size) out.push({ code: 'app_macros', where: 'prompts', detail: [...macroNames].sort().slice(0, 12).map((n) => `{{${n}}}`).join(', ') });
  walk(doc, (parts, key, value) => {
    if (typeof key === 'string' && CONNECTION_NAMES.has(key) && typeof value === 'string' && value.trim()) {
      out.push({ code: 'connection_field', where: parts.join(' › '), detail: `"${key}" has a value`, level: 'error' });
    }
  });
  // SillyTavern uses the list for character 100001 (the global one); 100000 is its stock default list
  const orders = arr(doc.prompt_order).filter((o) => isObj(o) && Array.isArray(o.order));
  const order = orders.find((o) => String(o.character_id) === '100001') ?? orders.reduce((a, b) => (!a || b.order.length > a.order.length ? b : a), null);
  const enabled = order ? order.order.filter((o) => o?.enabled !== false).length : prompts.length;
  return { items: out, stats: [`${prompts.length} prompts`, `${enabled} switched on`] };
}
