// SPDX-License-Identifier: Apache-2.0
// Which blocks run for a given set of answers and generation type (Preset §4, §5.1)? Answers "depends on the
// chat" when a condition reads chat state, history or random values. Also compares a converted preset with the
// prompt list it came from, and checks every answer of every choice.
import { isObj, arr } from './common.js';
import { evaluate, truthy, UNKNOWN } from './expr.js';

const GEN_TYPES = ['normal', 'continue', 'regenerate', 'swipe', 'impersonate', 'quiet'];

/** Effective option values (Preset §4.1–§4.4) for a selection {optionId: value}. */
export function optionValues(doc, selection = {}) {
  const options = arr(doc.options).filter(isObj);
  const raw = {};
  for (const o of options) {
    const sel = Object.hasOwn(selection, o.id) ? selection[o.id] : undefined;
    if (o.type === 'choice') {
      const min = typeof o.min === 'number' ? o.min : 1;
      const max = typeof o.max === 'number' ? o.max : Math.max(1, min);
      const values = arr(o.choices).map((c) => c?.value);
      let picked = sel !== undefined ? [].concat(sel ?? []) : o.default !== undefined ? [].concat(o.default) : values.slice(0, min);
      picked = values.filter((v) => picked.includes(v));
      raw[o.id] = max === 1 ? picked[0] ?? null : picked;
    } else if (o.type === 'toggle') raw[o.id] = sel !== undefined ? Boolean(sel) : o.default === true;
    else if (o.type === 'text') raw[o.id] = sel !== undefined ? String(sel) : o.default ?? '';
    else if (o.type === 'number') raw[o.id] = sel !== undefined ? Number(sel) : o.default ?? o.minimum ?? 0;
  }
  for (const b of arr(doc.blocks).filter((x) => isObj(x) && isObj(x.toggle))) {
    raw[b.id] = Object.hasOwn(selection, b.id) ? Boolean(selection[b.id]) : b.toggle.default === true;
  }
  // inactive options (a `when` that is false) read as false / null
  const opt = { ...raw };
  for (const o of options) {
    if (typeof o.when !== 'string') continue;
    let active;
    try { active = truthy(evaluate(o.when, { opt: raw })); } catch { active = false; }
    if (active === false) opt[o.id] = o.type === 'toggle' ? false : null;
  }
  return opt;
}

/**
 * @param {object} doc a MORS preset
 * @param {{selection?: object, type?: string, group?: boolean, prefill?: boolean}} [o]
 * @returns {Map<string, true|false|'unknown'>} block id -> runs
 */
export function blocksThatRun(doc, { selection = {}, type = 'normal', group = false, prefill = false } = {}) {
  const opt = optionValues(doc, selection);
  const roots = {
    opt,
    gen: { type, group, speaker: UNKNOWN },
    model: { prefill, id: UNKNOWN, context: UNKNOWN, system_role: true, reasoning: UNKNOWN },
    char: UNKNOWN, user: UNKNOWN, card: UNKNOWN, persona: UNKNOWN, history: UNKNOWN, time: UNKNOWN,
    group: group ? UNKNOWN : { members: [], active: [] },
    chat: UNKNOWN, turn: UNKNOWN, global: UNKNOWN,
  };
  const out = new Map();
  for (const b of arr(doc.blocks).filter(isObj)) {
    if (Array.isArray(b.on) && !b.on.includes(type)) { out.set(b.id, false); continue; }
    if (isObj(b.toggle) && !opt[b.id]) { out.set(b.id, false); continue; }
    if (typeof b.when !== 'string') { out.set(b.id, true); continue; }
    let v;
    try { v = truthy(evaluate(b.when, roots)); } catch { v = UNKNOWN; }
    out.set(b.id, v === UNKNOWN ? 'unknown' : v);
  }
  return out;
}

/** Compare the blocks that run by default with the source app's prompt list kept in `native` (SillyTavern). */
export function compareWithSource(doc) {
  const nativeKey = Object.keys(isObj(doc.native) ? doc.native : {}).find((k) => k.startsWith('sillytavern@'));
  const st = nativeKey ? doc.native[nativeKey] : null;
  if (!st || !isObj(st.prompt_order)) return null;
  const enabled = new Map(arr(st.prompt_order.order).map((e) => [e.identifier, e.enabled !== false]));
  const runs = blocksThatRun(doc);
  const blockOf = new Map(arr(doc.blocks).filter(isObj).map((b) => [b.id, b]));
  const differences = [];
  let compared = 0;
  for (const p of arr(st.prompts)) {
    if (!p.block || !runs.has(p.block)) continue;
    compared++;
    // the source app ran an enabled prompt in a normal generation unless it was limited to other generation types
    const on = blockOf.get(p.block)?.on;
    const before = enabled.get(p.identifier) === true && (!Array.isArray(on) || on.includes('normal'));
    const now = runs.get(p.block);
    if (now === 'unknown') differences.push({ block: p.block, before, now, why: 'depends on the chat' });
    else if (now !== before) differences.push({ block: p.block, before, now });
  }
  // the denominators: list entries that are not blocks, and blocks the conversion added
  const prompts = arr(st.prompts);
  const known = new Set(prompts.map((p) => p.identifier));
  const listedIds = arr(st.prompt_order.order).map((e) => e.identifier);
  const not_compared = {
    headings: prompts.filter((p) => p.group).length,
    empty: prompts.filter((p) => p.empty).length,
    missing: listedIds.filter((id) => !known.has(id)).length,
  };
  const fromList = new Set(prompts.map((p) => p.block).filter(Boolean));
  const added = arr(doc.blocks).filter((b) => isObj(b) && !fromList.has(b.id)).map((b) => b.id);
  const added_running = added.filter((id) => runs.get(id) === true).length;
  return { compared, differences, source: nativeKey, listed: listedIds.length, not_compared, added, added_running };
}

/** For every choice: setting one answer runs that answer's blocks and stops the others, and nothing else changes. */
export function checkChoices(doc) {
  const base = blocksThatRun(doc);
  const results = [];
  for (const o of arr(doc.options).filter((x) => isObj(x) && x.type === 'choice')) {
    const max = typeof o.max === 'number' ? o.max : 1;
    const min = typeof o.min === 'number' ? o.min : 1;
    const answers = [...arr(o.choices), ...(min === 0 ? [{ value: null }] : [])];
    for (const c of answers) {
      const runs = blocksThatRun(doc, { selection: { [o.id]: c.value === null ? [] : max === 1 ? c.value : [c.value] } });
      const changed = [...runs].filter(([id, v]) => base.get(id) !== v).map(([id, v]) => `${id}: ${base.get(id)} -> ${v}`);
      const on = [...runs].filter(([, v]) => v === true).map(([id]) => id);
      results.push({ option: o.id, value: c.value ?? '(none)', changed, running: on });
    }
  }
  return results;
}

export { GEN_TYPES };
