// SPDX-License-Identifier: Apache-2.0
// Turning switches into choices: find blocks that look like "pick one of these" (suggestChoices), and rewrite them
// as one MORS choice option once the author agrees (applyChoices). The rewrite is mechanical and checked: with the
// default answers, exactly the blocks that were on before still run.
import { isObj, arr } from './common.js';
import { toId } from './convert/st-macros.js';

const PICK_ONE = /\b(pick|choose|select)\s*(only\s*)?(1|one)\b|\bonly (1|one)\b|\bone of\b|\bвыбер\w*\s+(1|один|одну|одно)\b/i;
// "pick 2", "pick up to TWO", "choose up to three"
const NUMBER_WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const PICK_N = /\b(pick|choose|select)\s*(?:up to\s*)?(\d+|two|three|four|five|six|seven|eight|nine|ten)\b|\bup to\s*(\d+|two|three|four|five|six|seven|eight|nine|ten)\b/i;
const pickCount = (m) => { const w = (m[2] ?? m[3]).toLowerCase(); return NUMBER_WORDS[w] ?? Number(w); };
// the "pick …:" part of a heading, which is not part of the question's name
const PICK_PREFIX = /\b(pick|choose|select)\s*(only\s*)?(up to\s*)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*:?/gi;
const PICK_ANY = /\b(stack(able)?|any|optional|toggles?|mix|combine)\b/i;
// a heading that asks to leave its switches as they are: never a choice
const KEEP = /\b(always\s+(enable|enabled|on|keep|use)|required|mandatory|never\s+(disable|turn\s+off|touch)|do\s*n['’]?t\s+(touch|change|edit|disable|toggle|turn\s+off)|do\s+not\s+(touch|change|edit|disable|toggle|turn\s+off))\b/i;
// words that only say how many to pick; a label made of these (and decoration) names no topic
const LIMIT_WORDS = /\b(max(imum)?|min(imum)?|only|one|any|all|up\s+to|at\s+(most|least)|exactly|combination|combo|pick|choose|select|\d+)\b/gi;
const namesATopic = (label) => /\p{L}/u.test(String(label).replace(LIMIT_WORDS, ''));
const BRACKET = /\[([^\]]*\b(pick|choose|select|only one)\b[^\]]*)\]/i;

const titleOf = (b) => (typeof b.title === 'string' && b.title.trim() ? b.title.trim() : b.id);

/** Short label for a block inside a choice: the title without the shared bracket tag and decoration. */
function answerLabel(b, tag) {
  let t = titleOf(b);
  if (tag) t = t.replace(`[${tag}]`, '');
  return trimDecoration(t) || titleOf(b);
}

/** The XML-like tag a block's text opens with, e.g. "plot_tracking_module" for "<plot_tracking_module>…". */
function openingTag(b) {
  const content = typeof b.content === 'string' ? b.content : '';
  const m = content.match(/^\s*(?:\{\{[^}]*\}\}\s*)*<([A-Za-z][\w.-]*)[^>]*>/);
  return m ? m[1].toLowerCase() : null;
}

const ORDINALS = { '1st': 'first', '2nd': 'second', '3rd': 'third', '4th': 'fourth', '5th': 'fifth' };

/** Short answer values: ordinals as words, and the words every answer shares ("POV", "Mode") left out. */
function answerValues(labels) {
  const words = labels.map((l) => l.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(1st|2nd|3rd|4th|5th)\b/g, (m) => ORDINALS[m]).split(/[^a-z0-9]+/).filter(Boolean));
  const shared = words.length > 1 ? words[0].filter((w) => words.every((ws) => ws.includes(w))) : [];
  const used = new Set();
  return words.map((ws, k) => {
    const kept = ws.filter((w) => !shared.includes(w));
    return toId((kept.length ? kept : ws).join('_'), used, 'v');
  });
}

const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'only', 'one', 'pick', 'choose', 'select', 'prompt', 'v1', 'v2']);

/** Do these blocks look like alternatives? They open with the same tag, or every title shares a word. */
function parallel(members) {
  const tags = members.map(openingTag);
  if (tags[0] && tags.every((t) => t === tags[0])) return `their text opens with the same tag <${tags[0]}>`;
  const words = members.map((b) => new Set(titleOf(b).toLowerCase().normalize('NFKD').split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w))));
  const shared = [...words[0]].filter((w) => words.every((ws) => ws.has(w)));
  return shared.length ? `their titles all mention "${shared[0]}"` : null;
}

/** Literal values a block assigns to variables: {"turn.style": "brisk"}. */
function literalSets(b) {
  const out = {};
  const content = typeof b.content === 'string' ? b.content : '';
  for (const m of content.matchAll(/\{\{~?\s*#set\s+((?:turn|chat)\.[a-z][a-z0-9_]*)\s*=\s*'((?:\\.|[^'\\])*)'\s*~?\}\}/g)) {
    if (!(m[1] in out)) out[m[1]] = m[2].replace(/\\(.)/g, '$1');
  }
  return out;
}

function shapeFrom(label, defaults, n) {
  const evidence = [];
  let max;
  let confidence = 'medium';
  const pickN = label.match(PICK_N);
  if (PICK_ONE.test(label)) { max = 1; confidence = 'high'; evidence.push(`the label says "pick one" ("${label}")`); }
  else if (pickN && pickCount(pickN) > 0) {
    max = Math.min(n, pickCount(pickN));
    confidence = 'high';
    evidence.push(`the label says "pick ${max}" ("${label}")`);
  } else if (PICK_ANY.test(label)) {
    max = n;
    confidence = 'low';
    evidence.push(`the label suggests switches that combine freely ("${label}"); keeping switches may be right`);
  } else if (defaults <= 1) {
    max = 1;
    evidence.push(defaults === 1 ? 'exactly one of them is on by default' : 'none of them is on by default');
  } else {
    max = n;
    confidence = 'low';
    evidence.push(`${defaults} of them are on by default, so they may combine`);
  }
  return { max, confidence, evidence };
}

/**
 * Candidates for choices: blocks with switches that belong together.
 * @returns {Array<{option: string, label: string, blocks: Array<{id, title, default, value, label}>, min: number,
 *   max: number, default: string[], confidence: 'high'|'medium'|'low', evidence: string[]}>}
 */
export function suggestChoices(doc) {
  const blocks = arr(doc.blocks).filter(isObj);
  // answers are switched blocks with text of their own: never a placeholder (a block with a source) or an empty slot
  const answerable = (b) => isObj(b.toggle) && !isObj(b.source) && typeof b.content === 'string' && b.content.trim() !== '';
  const toggled = blocks.filter(answerable);
  const used = new Set([...blocks.map((b) => b.id), ...arr(doc.options).map((o) => o?.id), ...arr(doc.captures).map((c) => c?.id),
    ...arr(doc.transforms).map((t) => t?.id)].filter(Boolean));
  const raw = [];

  // 1. groups made from section headers
  for (const g of arr(doc.groups).filter(isObj)) {
    // a section runs to the next header, but a choice it introduces ends at the first placeholder after its answers
    const members = [];
    for (const b of blocks.filter((x) => x.group === g.id)) {
      if (isObj(b.source)) { if (members.length) break; continue; }
      if (answerable(b)) members.push(b);
    }
    if (members.length < 2) continue;
    raw.push({ label: g.label ?? g.id, members, source: `they sit under the heading "${g.label ?? g.id}"`, group: g.id });
  }
  // 2. the same bracket tag in titles, e.g. "[PICK 1: MIND]"
  const byTag = new Map();
  for (const b of toggled) {
    const m = titleOf(b).match(BRACKET);
    if (!m) continue;
    if (!byTag.has(m[1])) byTag.set(m[1], []);
    byTag.get(m[1]).push(b);
  }
  for (const [tag, members] of byTag) if (members.length >= 2) raw.push({ label: tag, members, source: `their titles share the tag [${tag}]`, tag });
  // 1b. headings that come after the switches they describe (the source app's list order is kept in `native`)
  const nativeKey = Object.keys(isObj(doc.native) ? doc.native : {}).find((k) => k.startsWith('sillytavern@'));
  const listed = nativeKey ? arr(doc.native[nativeKey].prompts) : [];
  const groupLabel = new Map(arr(doc.groups).filter(isObj).map((g) => [g.id, g.label ?? g.id]));
  const byIdAll = new Map(blocks.map((b) => [b.id, b]));
  listed.forEach((entry, k) => {
    if (!entry?.group || !groupLabel.has(entry.group)) return;
    const label = groupLabel.get(entry.group);
    if (!PICK_ONE.test(label) && !PICK_N.test(label)) return;
    const before = [];
    for (let j = k - 1; j >= 0; j--) {
      const b = listed[j]?.block ? byIdAll.get(listed[j].block) : null;
      if (!b || !isObj(b.toggle) || b.source) break;
      before.unshift(b);
    }
    // the longest run next to the heading that still looks like alternatives
    for (let n = before.length; n >= 2; n--) {
      const run = before.slice(-n);
      const why = parallel(run);
      if (!why) continue;
      raw.push({ label, members: run, source: `the heading "${label}" comes right after them, and ${why}`, headingLabel: label, trailing: entry.group });
      break;
    }
  });
  // 1c. switches whose text opens with the same tag, e.g. <reasoning_instructions>
  const byOpen = new Map();
  for (const b of toggled) {
    const t = openingTag(b);
    if (!t) continue;
    if (!byOpen.has(t)) byOpen.set(t, []);
    byOpen.get(t).push(b);
  }
  for (const [tag, members] of byOpen) {
    if (members.length >= 2 && members.length <= 12) raw.push({ label: tag, members, source: `their text opens with the same tag <${tag}>`, weak: true });
  }
  // 3. blocks that set the same variable to different values
  const byVar = new Map();
  for (const b of toggled) {
    const sets = literalSets(b);
    if (Object.keys(sets).length > 5) continue; // an initialiser or reset block, not an answer
    for (const [v, value] of Object.entries(sets)) {
      if (value === '') continue;
      if (!byVar.has(v)) byVar.set(v, []);
      byVar.get(v).push({ b, value });
    }
  }
  for (const [v, list] of byVar) {
    const values = new Set(list.map((x) => x.value));
    if (list.length < 2 || values.size !== list.length) continue;
    raw.push({ label: v.split('.')[1], members: list.map((x) => x.b), source: `each sets ${v} to a different value`, variable: v,
      values: Object.fromEntries(list.map((x) => [x.b.id, x.value])) });
  }

  for (const t of raw.filter((c) => c.trailing)) {
    const following = raw.find((c) => c.group === t.trailing && !c.trailing);
    if (following && !parallel(following.members)) following.drop = true;
  }
  for (let i = raw.length - 1; i >= 0; i--) if (raw[i].drop) raw.splice(i, 1);

  // merge candidates over the same blocks
  const merged = new Map();
  for (const c of raw) {
    const key = c.members.map((b) => b.id).sort().join('\u0000');
    const prev = merged.get(key);
    if (prev) {
      if (!prev.sources.some((x) => x.includes(c.source))) prev.sources.push(c.source);
      prev.tag ??= c.tag;
      prev.variable ??= c.variable;
      prev.values ??= c.values;
      prev.headingLabel ??= c.headingLabel;
      prev.weak = prev.weak && c.weak;
      if (c.group && !prev.group) { prev.group = c.group; prev.label = c.label; }
      if (prev.weak === false && c.headingLabel && prev.label === c.label) prev.label = c.headingLabel;
    } else merged.set(key, { ...c, weak: Boolean(c.weak), sources: [c.source] });
  }

  // a heading's section can run past the choice it introduces: prefer a narrower candidate inside it
  const all = [...merged.values()];
  for (const big of all) {
    if (!(big.group || big.headingLabel) || big.tag || big.variable || big.weak) continue;
    const inner = all.filter((c) => c !== big && c.members.length < big.members.length && c.members.every((m) => big.members.includes(m)));
    if (!inner.length) continue;
    big.dropped = true;
    for (const c of inner) {
      c.sources.push(...big.sources);
      c.weak = false;
      if (!c.group && big.group) c.group = big.group;
      c.headingLabel ??= big.headingLabel ?? big.label;
      if (!c.variable && !c.tag) c.label = c.headingLabel;
    }
  }
  const optionIds = new Set(used);
  const out = [];
  for (const c of all.filter((x) => !x.dropped)) {
    const heading = [c.headingLabel, c.group ? groupLabel.get(c.group) : null, c.label].filter(Boolean).join(' / ');
    if (KEEP.test(heading)) continue;
    const defaults = c.members.filter((b) => b.toggle.default === true);
    const shape = shapeFrom([...new Set([c.headingLabel, c.label, c.tag].filter(Boolean).map((x) => x.trim()))].join(' / '), defaults.length, c.members.length);
    const labels = c.members.map((b) => answerLabel(b, c.tag));
    const derived = answerValues(labels);
    const fromVars = c.members.map((b) => (c.values?.[b.id] && /^[a-z][a-z0-9_]{0,63}$/.test(c.values[b.id]) ? c.values[b.id] : null));
    const members = c.members.map((b, k) => ({ id: b.id, title: titleOf(b), label: labels[k], value: fromVars.every(Boolean) ? fromVars[k] : derived[k],
      default: b.toggle.default === true }));
    const evidence = [...c.sources, ...shape.evidence];
    const conflict = shape.max === 1 && defaults.length > 1;
    if (conflict) evidence.push(`${defaults.length} of them are on by default, which doesn't fit "pick one": ask the author`);
    const topic = Boolean(c.variable || c.tag) || namesATopic(c.label.replace(PICK_PREFIX, ''));
    if (!topic) evidence.push(`the heading "${cleanLabel(c.label)}" names no topic: ask the author for a label`);
    const option = topic ? toId(trimDecoration(c.variable ? c.variable.split('.')[1] : c.label.replace(PICK_PREFIX, '').replace(/\(([^)]*)\)/g, (m, inner, off, all) => (trimDecoration(all.replace(m, '')) ? '' : inner))), optionIds, 'choice') : toId('', optionIds, 'choice');
    out.push({
      option,
      label: topic ? cleanLabel(c.label.replace(PICK_PREFIX, '')) || cleanLabel(c.label) : cleanLabel(c.label),
      ...(c.group ? { group: c.group } : {}),
      blocks: members,
      min: defaults.length === 0 ? 0 : 1,
      max: shape.max,
      default: members.filter((m) => m.default).map((m) => m.value),
      confidence: conflict || c.weak ? 'low' : c.sources.length > 1 && shape.confidence !== 'low' ? 'high' : shape.confidence,
      evidence,
      ...(c.variable ? { variable: c.variable } : {}),
    });
  }
  const rank = { high: 0, medium: 1, low: 2 };
  return out.sort((a, b) => rank[a.confidence] - rank[b.confidence]);
}

function cleanLabel(label) {
  return trimDecoration(String(label)) || String(label);
}

/** Remove emoji, arrows, box drawing and invisible joiners around a title (not brackets or other punctuation). */
function trimDecoration(t) {
  const deco = '[\\s\\p{Extended_Pictographic}\\p{So}\\p{Sk}\\uFE0F\\u200D:|•·=_~*#\\-–—]';
  return t.replace(new RegExp(`^${deco}+|${deco}+$`, 'gu'), '').trim();
}

/**
 * Apply choices. Each spec: {option, label, blocks: [blockId…], values?: {blockId: value}, labels?: {blockId: label},
 *   min?, max?, default?: value | value[], question?, description?, group?}
 * Blocks lose their switch and run when their answer is selected; references to their switch (opt.<blockId>)
 * elsewhere in the preset are rewritten.
 * @returns {{doc: object, changes: string[], problems: string[]}}
 */
export function applyChoices(input, specs) {
  const doc = structuredClone(input);
  const changes = [];
  const problems = [];
  doc.options = arr(doc.options);
  const blocks = arr(doc.blocks).filter(isObj);
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const ids = new Set([...blocks.map((b) => b.id), ...doc.options.map((o) => o?.id), ...arr(doc.captures).map((c) => c?.id),
    ...arr(doc.transforms).map((t) => t?.id)].filter(Boolean));
  const replacements = new Map(); // old switch id -> new condition
  const pending = [];
  for (const spec of specs) {
    const where = `choice "${spec.option}"`;
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(spec.option ?? '')) { problems.push(`${where}: the id must be lowercase letters, digits and _`); continue; }
    if (ids.has(spec.option)) { problems.push(`${where}: the id is already used by a block, option, capture or transform`); continue; }
    const members = arr(spec.blocks).map((id) => byId.get(id));
    const missing = arr(spec.blocks).filter((id, k) => !members[k]);
    if (missing.length) { problems.push(`${where}: no block ${missing.map((m) => `"${m}"`).join(', ')}`); continue; }
    if (members.length < 2) { problems.push(`${where}: a choice needs at least two blocks`); continue; }
    const notToggled = members.filter((b) => !isObj(b.toggle));
    if (notToggled.length) { problems.push(`${where}: ${notToggled.map((b) => `"${b.id}"`).join(', ')} has no switch`); continue; }
    const valueIds = new Set();
    const values = members.map((b) => {
      const v = spec.values?.[b.id] ?? toId(spec.labels?.[b.id] ?? titleOf(b), valueIds, 'answer');
      valueIds.add(v);
      return v;
    });
    if (new Set(values).size !== values.length || values.some((v) => !/^[a-z][a-z0-9_]{0,63}$/.test(v))) {
      problems.push(`${where}: answer values must be distinct ids (lowercase letters, digits, _)`);
      continue;
    }
    const wasOn = members.filter((b) => b.toggle.default === true).map((b) => values[members.indexOf(b)]);
    const max = Number.isInteger(spec.max) ? spec.max : 1;
    const def = spec.default === undefined ? wasOn : [].concat(spec.default);
    const min = Number.isInteger(spec.min) ? spec.min : def.length ? 1 : 0;
    if (def.length > max || def.length < min) { problems.push(`${where}: the default has ${def.length} answers, the choice takes ${min}–${max}`); continue; }
    const unknown = def.filter((v) => !values.includes(v));
    if (unknown.length) { problems.push(`${where}: the default ${unknown.map((v) => `"${v}"`).join(', ')} is not an answer`); continue; }
    const groups = new Set(members.map((b) => b.group).filter(Boolean));
    const option = {
      id: spec.option,
      label: spec.label ?? spec.option,
      ...(spec.description ? { description: spec.description } : {}),
      ...(spec.question ? { question: spec.question } : {}),
      ...(spec.group ?? (groups.size === 1 ? [...groups][0] : undefined) ? { group: spec.group ?? [...groups][0] } : {}),
      type: 'choice',
      choices: members.map((b, k) => ({ value: values[k], label: spec.labels?.[b.id] ?? titleOf(b) })),
      ...(min !== 1 ? { min } : {}),
      ...(max !== 1 ? { max } : {}),
      ...(def.length ? { default: max === 1 ? def[0] : def } : {}),
    };
    doc.options.push(option);
    ids.add(spec.option);
    members.forEach((b, k) => replacements.set(b.id, max === 1 ? `opt.${spec.option} == '${values[k]}'` : `'${values[k]}' in opt.${spec.option}`));
    if (spec.group) {
      for (const b of members) b.group = spec.group;
      doc.groups = arr(doc.groups);
      if (!doc.groups.some((g) => g?.id === spec.group)) {
        doc.groups.push({ id: spec.group, label: spec.groupLabel ?? spec.label ?? spec.group });
        changes.push(`a new group "${spec.group}" holds the choice "${spec.label ?? spec.option}"`);
      }
    }
    pending.push(members);
    changes.push(`${members.length} switches became the choice "${option.label}" (${max === 1 ? 'pick one' : `pick up to ${max}`}${min === 0 ? ', or none' : ''}): ${option.choices.map((c) => c.label).join(', ')}`);
    // equivalence with the switches' defaults
    const before = members.filter((b, k) => wasOn.includes(values[k])).map((b) => b.id).sort().join(',');
    const after = members.filter((b, k) => def.includes(values[k])).map((b) => b.id).sort().join(',');
    if (before !== after) changes.push(`note: with the defaults, "${option.label}" now runs ${after || 'nothing'} instead of ${before || 'nothing'}`);
  }
  if (!doc.options.length) delete doc.options;

  // 1. places that read a removed switch (opt.<block id>) read the choice instead
  if (replacements.size) {
    const re = new RegExp(`\\bopt\\.(${[...replacements.keys()].map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b(?!\\s*\\()`, 'g');
    let n = 0;
    const fix = (str) => {
      if (typeof str !== 'string') return str;
      const out = str.replace(re, (_, id) => `(${replacements.get(id)})`);
      if (out !== str) n++;
      return out;
    };
    for (const b of blocks) { b.when = fix(b.when); b.content = fix(b.content); }
    for (const o of doc.options ?? []) o.when = fix(o.when);
    for (const t of arr(doc.transforms)) if (isObj(t)) t.when = fix(t.when);
    for (const c of arr(doc.captures)) if (isObj(c)) c.when = fix(c.when);
    for (const list of [blocks, doc.options ?? [], arr(doc.transforms), arr(doc.captures)]) {
      for (const x of list) if (isObj(x)) for (const k of ['when', 'content']) if (x[k] === undefined) delete x[k];
    }
    if (n) changes.push(`${n} other places that read a removed switch now read the choice instead`);
  }
  // 2. the blocks lose their switch and run when their answer is selected
  for (const members of pending) {
    for (const b of members) {
      const cond = replacements.get(b.id);
      delete b.toggle;
      b.when = b.when ? `(${b.when}) and (${cond})` : cond;
    }
  }
  return { doc, changes, problems };
}
