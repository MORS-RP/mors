// SPDX-License-Identifier: Apache-2.0
// Compare two MORS traces (Trace 0.3 §6): coverage, alignment, inputs first, then decisions by the list rules, measured
// values only with the same counter, informative values never. The result is a structured report and the first
// divergence in canonical order (§4, §5). Pure and synchronous; nothing is sent anywhere.
import { isObj, arr } from '../common.js';
import { recordsOf, timelineOf } from './load.js';
import { isRedacted, valueText, stableJson } from './explain.js';

// --- members by class (§6.1) --------------------------------------------------------------------------------------

const TURN_INPUTS = ['index', 'chat_length', 'generation', 'greeting_index', 'message_id', 'seed', 'requested_target', 'reply', 'preset', 'gen', 'clock', 'model', 'selections'];
const LORE_ONLY_TURN_INPUTS = ['index', 'chat_length', 'generation', 'greeting_index', 'seed'];
// run.settings members that §3.4 names; transform_timeout_ms is informative (§6.1)
const LORE_SETTINGS = ['window', 'budget', 'time_zone', 'include_names', 'author_note', 'chat_books'];
const ASSEMBLY_SETTINGS = ['state_level', 'allow_overrides', 'context_limit'];
// MORS Lore ScanSettings (Lore §3): the per-book settings that are compared (§6.4)
const SCAN_SETTINGS = ['depth', 'include_names', 'sources', 'whole_words', 'max_recursion', 'budget'];

// Diagnostics: codes of MORS Preset §14 and MORS Lore §6.8 are decisions, with their normative `data` members. Codes of
// this spec (§2.8) and codes no MORS module defines are informative (§6.1).
const NORMATIVE_DATA = {
  'preset.invalid': ['check'], 'logic.parse': [], 'logic.type': [], 'logic.limit': ['limit'], 'option.invalid_selection': ['reason'],
  'block.depth_without_history': [], 'block.override_ignored': [], 'lore.unbound_anchor': ['slot', 'fallback'],
  'source.unknown_channel': [], 'assembly.prefill_unsupported': [], 'budget.overflow': [], 'state.unsupported': [],
  'state.level': [], 'state.replay': [], 'capture.error': ['reason', 'capture', 'match', 'op'], 'transform.timeout': [],
  'transform.error': [], 'transform.not_portable': [], 'preset.profiles': [], foreign_template: [],
  'import.connection_dropped': [], 'lore.invalid': ['check', 'index'], 'lore.lint': ['check', 'index'],
  'lore.unsupported': ['feature'], 'lore.regex_timeout': ['trigger'],
};

// --- values -------------------------------------------------------------------------------------------------------

class Multiset {
  constructor(items) { this.items = items; }
}

/** A map compared in the first trace's order (lore entries in book order, deliveries in prompt order), keyed by id. */
class Ordered {
  constructor(pairs) { this.map = new Map(pairs); }
}

/** Length of a value's RFC 8785 form, as §6.3 measures a summarised value that is not a string. */
const jcsLength = (v) => stableJson(v).length;

/** Compare two values where at least one is a redaction object (§6.3): 'equal', 'differ' or 'nc' (not comparable). */
function compareRedacted(x, y, keys) {
  const rx = isRedacted(x);
  const ry = isRedacted(y);
  if (rx && ry) {
    if (x.$redacted.length !== y.$redacted.length) return ['differ', 'the hidden texts have different lengths'];
    const dx = x.$redacted.digest;
    const dy = y.$redacted.digest;
    if (dx && dy && keys.same) {
      // §6.3 counts only equal digests as equal. Under one key, different digests are different texts (HMAC is a
      // function of the text), so they are reported as a difference, never as equal.
      return dx === dy ? ['equal'] : ['differ', 'the hidden texts have different fingerprints under the same key'];
    }
    return ['nc', keys.same ? 'a hidden text without a fingerprint' : 'hidden texts under different keys (or none)'];
  }
  const r = rx ? x : y;
  const p = rx ? y : x;
  if (p === undefined) return ['differ', 'missing on one side'];
  const len = typeof p === 'string' ? p.length : jcsLength(p);
  if (len !== r.$redacted.length) return ['differ', 'a hidden text and a text of another length'];
  return ['nc', 'a hidden text and a plain text of the same length'];
}

function formatPath(parts) {
  let s = '';
  for (const p of parts) s += typeof p === 'number' ? `[${p}]` : /^[A-Za-z_$][\w$]*$/.test(p) ? (s ? `.${p}` : p) : `[${JSON.stringify(p)}]`;
  return s;
}

/**
 * Walk two values leaf by leaf, in canonical order (object keys sorted by UTF-16 code units, RFC 8785), pushing
 * `{parts, kind: 'differ'|'nc', a, b, why?}` for every leaf that is not equal. Lists compare item by item; a length
 * difference is reported after the common items.
 */
function diffValues(x, y, parts, keys, out) {
  if (x instanceof Multiset || y instanceof Multiset) {
    const ax = x instanceof Multiset ? x.items : [];
    const by = y instanceof Multiset ? y.items : [];
    const count = new Map();
    for (const i of by) { const k = stableJson(i); count.set(k, (count.get(k) ?? 0) + 1); }
    const onlyA = [];
    for (const i of ax) { const k = stableJson(i); if (count.get(k)) count.set(k, count.get(k) - 1); else onlyA.push(i); }
    const left = new Map();
    for (const i of ax) { const k = stableJson(i); left.set(k, (left.get(k) ?? 0) + 1); }
    const onlyB = [];
    for (const i of by) { const k = stableJson(i); if (left.get(k)) left.set(k, left.get(k) - 1); else onlyB.push(i); }
    if (onlyA.length || onlyB.length) out.push({ parts, kind: 'differ', a: onlyA, b: onlyB, why: 'findings that only one trace has' });
    return;
  }
  if (x instanceof Ordered || y instanceof Ordered) {
    const mx = x instanceof Ordered ? x.map : new Map();
    const my = y instanceof Ordered ? y.map : new Map();
    for (const k of new Set([...mx.keys(), ...my.keys()])) diffValues(mx.get(k), my.get(k), [...parts, k], keys, out);
    return;
  }
  if (isRedacted(x) || isRedacted(y)) {
    const [r, why] = compareRedacted(x, y, keys);
    if (r !== 'equal') out.push({ parts, kind: r, a: x, b: y, why });
    return;
  }
  if (x === undefined || y === undefined) {
    if (x !== y) out.push({ parts, kind: 'differ', a: x, b: y, why: x === undefined ? 'only in the second trace' : 'only in the first trace' });
    return;
  }
  if (Array.isArray(x) && Array.isArray(y)) {
    const n = Math.min(x.length, y.length);
    for (let i = 0; i < n; i++) diffValues(x[i], y[i], [...parts, i], keys, out);
    if (x.length !== y.length) out.push({ parts, kind: 'differ', a: x.length, b: y.length, why: `the lists have ${x.length} and ${y.length} items` });
    return;
  }
  if (isObj(x) && isObj(y)) {
    const names = [...new Set([...Object.keys(x), ...Object.keys(y)])].sort();
    for (const k of names) diffValues(x[k], y[k], [...parts, k], keys, out);
    return;
  }
  // JSON equality: 1 equals 1.0 (they are the same number here)
  if (x !== y) out.push({ parts, kind: 'differ', a: x, b: y });
}

// --- projections --------------------------------------------------------------------------------------------------

/** A record without its `info` (§2.10): records only, never values such as State or Op. */
const noInfo = (r) => {
  if (!isObj(r)) return r;
  const { info, ...rest } = r;
  return rest;
};
const items = (list, fn = noInfo) => (Array.isArray(list) ? list.map(fn) : undefined);
const drop = (obj, ...names) => {
  if (!isObj(obj)) return obj;
  const out = { ...obj };
  for (const n of names) delete out[n];
  return out;
};

function diagnosticsOf(list) {
  if (!Array.isArray(list)) return undefined;
  const kept = [];
  for (const d of list) {
    if (!isObj(d) || !(d.code in NORMATIVE_DATA)) continue;
    const item = {};
    for (const k of ['code', 'severity', 'ref', 'id', 'path', 'pos', 'agent']) if (d[k] !== undefined) item[k] = d[k];
    const data = {};
    for (const k of NORMATIVE_DATA[d.code]) if (isObj(d.data) && d.data[k] !== undefined) data[k] = d.data[k];
    if (Object.keys(data).length) item.data = data;
    kept.push(item);
  }
  return new Multiset(kept);
}

// an anchor `at` as one key: anchor, depth, role, outlet and label (§6.4), e.g. "at_depth:2:system", "named:hidden"
const anchorKey = (at) => (isObj(at) ? [at.anchor, at.depth, at.role, at.outlet, at.label].filter((x) => x !== undefined).join(':') : 'unknown');
const refKey = (r) => (isObj(r) ? `${r.binding}/${r.entry}` : String(r));

/** The decisions of one turn, by the list rules of §6.3 and the lore rule of §6.4. `measured`: keep measured members. */
function turnDecisions(turn, compared, measured) {
  const has = (k) => compared.includes(k);
  const out = { target: turn.target, diagnostics: diagnosticsOf(turn.diagnostics) };
  if (has('assembly') && isObj(turn.assembly)) {
    const a = turn.assembly;
    const unitless = (r) => (measured ? noInfo(r) : drop(noInfo(r), 'units'));
    out.assembly = {
      options: a.options, snapshot: a.snapshot, staged: a.staged,
      blocks: items(a.blocks, unitless),
      messages: items(a.messages, (m) => (isObj(m) ? { role: m.role, content: m.content, origin: m.origin, visibility: m.visibility, ...(measured ? { units: m.units } : {}) } : m)),
      writes: items(a.writes), draws: items(a.draws), picks: items(a.picks), removed: items(a.removed, unitless),
      diagnostics: diagnosticsOf(a.diagnostics),
    };
    if (has('assembly.reads')) out.assembly.reads = items(a.reads);
    if (has('assembly.transforms')) Object.assign(out.assembly, { transforms: items(a.transforms), unmatched: items(a.unmatched), when_false: items(a.when_false) });
    if (has('assembly.units') && measured) out.assembly.budget = a.budget;
  }
  if (has('prompt') && isObj(turn.prompt)) {
    out.prompt = {
      messages: items(turn.prompt.messages, (m) => (isObj(m) ? { role: m.role, content: m.content, origin: drop(m.origin, 'native'), visibility: m.visibility } : m)),
      diagnostics: diagnosticsOf(turn.prompt.diagnostics),
    };
  }
  if (has('commit') && isObj(turn.commit)) {
    const c = turn.commit;
    const commit = isObj(c.commit) ? noInfo(c.commit) : c.commit;
    if (isObj(commit) && isObj(commit.capture_error)) commit.capture_error = drop(commit.capture_error, 'message');
    out.commit = {
      captures: items(c.captures), stripped: c.stripped, commit, state_after: c.state_after, stored: c.stored, display: c.display,
      reasoning: isObj(c.reasoning) ? { stored: c.reasoning.stored, display: c.reasoning.display } : c.reasoning,
      diagnostics: diagnosticsOf(c.diagnostics),
    };
    if (has('commit.reads')) out.commit.reads = items(c.reads);
    if (has('commit.transforms')) Object.assign(out.commit, { transforms: items(c.transforms), unmatched: items(c.unmatched), when_false: items(c.when_false) });
  }
  if (has('lore')) {
    // §6.4: per ref, result, stopped_at, reason, via and pass; per anchor, the delivered refs in order
    if (Array.isArray(turn.entries)) {
      const entries = [];
      for (const e of turn.entries) {
        if (!isObj(e)) continue;
        const d = { result: e.result, stopped_at: e.stopped_at, reason: e.reason, via: e.via, pass: e.pass };
        if (measured && e.cost !== undefined) d.cost = e.cost;
        entries.push([refKey(e.ref), d]);
      }
      out.entries = new Ordered(entries);
    }
    if (Array.isArray(turn.deliveries)) {
      const deliveries = new Map();
      for (const d of turn.deliveries) {
        if (!isObj(d)) continue;
        const k = anchorKey(d.at);
        if (!deliveries.has(k)) deliveries.set(k, { refs: [], ...(measured ? { units: 0 } : {}) });
        deliveries.get(k).refs.push(...arr(d.entries).map(refKey));
        if (measured && typeof d.units === 'number') deliveries.get(k).units += d.units;
      }
      out.deliveries = new Ordered([...deliveries]);
    }
    if (measured && turn.budget !== undefined) out.budget = turn.budget;
  }
  return out;
}

/** Recorded timeouts of a turn (§6.1 inputs): transform skips, capture timeouts, lore regex timeouts. */
function timeoutsOf(turn) {
  const out = [];
  for (const [stage, list] of [['assembly', turn.assembly?.transforms], ['commit', turn.commit?.transforms]]) {
    for (const t of arr(list)) if (t?.reason === 'timeout') out.push({ stage, transform: t.transform, effect: t.effect, on: t.on });
  }
  const ce = turn.commit?.commit?.capture_error;
  if (isObj(ce) && ce.reason === 'timeout') out.push({ capture: ce.capture, reason: 'timeout' });
  for (const d of arr(turn.diagnostics)) if (d?.code === 'lore.regex_timeout') out.push({ ref: d.ref, trigger: d.data?.trigger });
  return new Multiset(out);
}

/** Did the counter decide something on this turn (§6.1 "The counter")? */
function counterDecided(turn) {
  if (!isObj(turn)) return false;
  const a = turn.assembly;
  if (arr(a?.removed).length) return true;
  if (arr(a?.blocks).some((b) => b?.reason === 'trimmed')) return true;
  if ([...arr(a?.diagnostics), ...arr(turn.diagnostics)].some((d) => d?.code === 'budget.overflow')) return true;
  return arr(turn.entries).some((e) => e?.reason === 'budget_cut' || e?.reason === 'budget_overflowed');
}

const scaleOf = (doc, turn) => turn?.cost_scale ?? doc?.run?.cost?.scale ?? 1;

// --- events -------------------------------------------------------------------------------------------------------

const EVENT_INPUTS = { manual: ['ops'], edit: ['before', 'edited'], send: ['sent'], reprocess: ['text'], hide: ['hidden'] };

function eventInputs(ev) {
  const out = { kind: ev.kind, message_id: ev.message_id, swipe: ev.swipe };
  for (const k of EVENT_INPUTS[ev.kind] ?? []) out[k] = ev[k];
  out.recorded_timeouts = new Multiset(arr(ev.transforms).filter((t) => t?.reason === 'timeout').map((t) => ({ transform: t.transform, effect: t.effect, on: t.on })));
  return out;
}

function eventDecisions(ev, compared) {
  const out = { captures: items(ev.captures), stored: ev.kind === 'edit' || ev.kind === 'send' ? ev.stored : undefined, diagnostics: diagnosticsOf(ev.diagnostics) };
  if (ev.kind === 'reprocess' || ev.kind === 'manual') { out.before = ev.before; out.after = ev.after; }
  if (compared.includes('commit.reads')) out.reads = items(ev.reads);
  if (compared.includes('commit.transforms')) Object.assign(out, { transforms: items(ev.transforms), unmatched: items(ev.unmatched), when_false: items(ev.when_false) });
  return out;
}

// --- narrator -----------------------------------------------------------------------------------------------------

/** Does a path pass through a record marked narrator (§3.7)? */
function narratorAt(root, parts) {
  let node = root;
  for (const p of parts) {
    if (isObj(node) && node.visibility === 'narrator') return true;
    node = node?.[p];
  }
  return isObj(node) && node.visibility === 'narrator';
}

// --- the report ---------------------------------------------------------------------------------------------------

function present(diff, cls, roots) {
  const parts = diff.parts;
  const narrator = roots ? roots.some((r) => r && narratorAt(r, parts)) : false;
  const show = (v) => (Array.isArray(v) && diff.why === 'findings that only one trace has'
    ? v.map((d) => `${d.code}${d.id ? ` (${d.id})` : d.ref ? ` (${refKey(d.ref)})` : ''}`).join(', ') || 'none'
    : v === undefined ? 'absent' : valueText(v, 160));
  return {
    path: formatPath(parts), parts, kind: diff.kind === 'nc' ? 'not comparable' : 'differ', class: cls,
    a: show(diff.a), b: show(diff.b), why: diff.why ?? null, narrator,
  };
}

/**
 * The run inputs of §6.1 as `[path parts, first, second]`, one per member. `run.settings` and `run.inputs` count member
 * by member, so a setting or a digest that only one trace records is coverage, not a difference (§6.2 step 1).
 */
/** Only MORS Lore's ScanSettings are compared (§6.4): other members, such as `rank`, and an empty result count as none. */
function scanSettingsOf(settings) {
  if (!isObj(settings)) return undefined;
  const picked = Object.fromEntries(SCAN_SETTINGS.filter((k) => k in settings).map((k) => [k, settings[k]]));
  return Object.keys(picked).length ? picked : undefined;
}

function runInputs(a, b, compared, opts) {
  const pickBooks = (doc) => (Array.isArray(doc?.run?.books) ? doc.run.books.map((bk) => (isObj(bk) ? {
    binding: bk.binding, scope: bk.scope, digest: bk.digest, entries: bk.entries, shadowed_by: bk.shadowed_by,
    settings: scanSettingsOf(bk.settings),
  } : bk)) : undefined);
  // two traces that claim only lore compare the lore settings, books and filter (§6.4)
  const loreOnly = compared.length > 0 && compared.every((k) => k === 'lore');
  const out = [[['run', 'books'], pickBooks(a), pickBooks(b)], [['run', 'filter'], a?.run?.filter, b?.run?.filter]];
  for (const k of loreOnly ? LORE_SETTINGS : [...LORE_SETTINGS, ...ASSEMBLY_SETTINGS]) {
    out.push([['run', 'settings', k], a?.run?.settings?.[k], b?.run?.settings?.[k]]);
  }
  if (!loreOnly) {
    out.push([['run', 'preset'], a?.run?.preset, b?.run?.preset], [['run', 'start_state'], a?.run?.start_state, b?.run?.start_state],
      [['run', 'seed'], a?.run?.seed, b?.run?.seed]);
    const names = [...new Set([...Object.keys(isObj(a?.run?.inputs) ? a.run.inputs : {}), ...Object.keys(isObj(b?.run?.inputs) ? b.run.inputs : {})])];
    for (const k of names) if (!(opts.ignoreChatDigest && k === 'chat')) out.push([['run', 'inputs', k], a.run.inputs?.[k], b.run.inputs?.[k]]);
  }
  // canonical order of the members
  return out.sort((p, q) => (formatPath(p[0]) < formatPath(q[0]) ? -1 : 1));
}

/**
 * Compare two traces (Trace 0.3 §6).
 * @param {object|string} first a trace document or its text
 * @param {object|string} second
 * @param {{ignoreChatDigest?: boolean}} [opts] leave out `run.inputs.chat`, which differs across hosts even for one
 *   chat (§2.2, §6.2); the report says so
 * @returns {object} `{verdict, equal, headline, coverage, run, items, first, counts}`; see the README of the viewer
 */
export function compareTraces(first, second, opts = {}) {
  const a = typeof first === 'string' ? JSON.parse(first) : first;
  const b = typeof second === 'string' ? JSON.parse(second) : second;
  const recA = recordsOf(a);
  const recB = recordsOf(b);
  const compared = recA.filter((k) => recB.includes(k));
  const keys = {
    same: Boolean(a?.run?.redaction?.method === 'hmac-sha256' && a.run.redaction.key_id
      && b?.run?.redaction?.method === 'hmac-sha256' && a.run.redaction.key_id === b.run.redaction.key_id),
  };
  const coverage = {
    compared, onlyFirst: recA.filter((k) => !recB.includes(k)), onlySecond: recB.filter((k) => !recA.includes(k)),
    events: compared.includes('events'), oneSided: [], unavailable: [], notes: [],
  };
  if (opts.ignoreChatDigest) coverage.notes.push('The chat fingerprint (run.inputs.chat) was left out: two apps keep the same chat differently.');
  if (!compared.length) coverage.notes.push('The traces record nothing in common, so only their inputs are compared.');
  const loreOnly = compared.length > 0 && compared.every((k) => k === 'lore');
  const policyA = a?.producer?.policy ?? null;
  const policyB = b?.producer?.policy ?? null;
  const lorePolicyDiffers = compared.includes('lore') && policyA !== policyB;
  if (lorePolicyDiffers) coverage.notes.push(`The traces use different lore policies (${policyA ?? 'none'} and ${policyB ?? 'none'}), so lore differences are a difference report, not a disagreement (§6.4).`);

  // --- run: inputs first
  const run = { status: 'equal', inputs: [], decisions: [] };
  for (const [parts, x, y] of runInputs(a, b, compared, opts)) {
    if (x === undefined && y === undefined) continue;
    if (x === undefined || y === undefined) { coverage.oneSided.push({ where: 'the run', member: formatPath(parts), side: x === undefined ? 'second' : 'first' }); continue; }
    const out = [];
    diffValues(x, y, parts, keys, out);
    run.inputs.push(...out.map((d) => present(d, 'input', [a, b])));
  }
  const nTurns = [arr(a?.turns).length, arr(b?.turns).length];
  if (nTurns[0] !== nTurns[1]) run.inputs.push({ path: 'turns', parts: ['turns'], kind: 'differ', class: 'input', a: String(nTurns[0]), b: String(nTurns[1]), why: 'the traces have different numbers of turns', narrator: false });
  const nEvents = [arr(a?.events).length, arr(b?.events).length];
  if (coverage.events && nEvents[0] !== nEvents[1]) run.inputs.push({ path: 'events', parts: ['events'], kind: 'differ', class: 'input', a: String(nEvents[0]), b: String(nEvents[1]), why: 'the traces have different numbers of events', narrator: false });
  const runDiffers = run.inputs.some((d) => d.kind === 'differ');
  const runNc = !runDiffers && run.inputs.length > 0;
  run.status = runDiffers ? 'inputs differ' : runNc ? 'not comparable' : 'equal';
  if (run.status === 'equal') {
    const out = [];
    diffValues(diagnosticsOf(a?.run?.diagnostics) ?? new Multiset([]), diagnosticsOf(b?.run?.diagnostics) ?? new Multiset([]), ['run', 'diagnostics'], keys, out);
    run.decisions = out.map((d) => present(d, 'decision'));
    if (run.decisions.length) run.status = 'differ';
  }

  // --- turns and events, in the first trace's recording order (seq, else position)
  const sameCost = stableJson(a?.run?.cost) === stableJson(b?.run?.cost);
  const itemsOut = [];
  let eventTaint = null; // an event whose inputs differ taints every later turn and event
  for (const entry of timelineOf(a)) {
    if (entry.type === 'turn') {
      const ta = a.turns[entry.position];
      const tb = arr(b?.turns)[entry.position];
      const item = { type: 'turn', position: entry.position, seq: entry.seq, label: entry.label, status: 'equal', inputs: [], decisions: [], measured: 'compared', targetMismatch: false, notes: [] };
      itemsOut.push(item);
      if (!isObj(ta) || !isObj(tb)) { item.status = 'coverage'; item.notes.push('Only one trace has this turn.'); continue; }
      const unA = ta.status === 'unavailable';
      const unB = tb.status === 'unavailable';
      if (unA !== unB) {
        item.status = 'coverage';
        item.notes.push(`This turn could not be built in the ${unA ? 'first' : 'second'} trace.`);
        coverage.unavailable.push({ position: entry.position, side: unA ? 'first' : 'second' });
        continue;
      }
      if (run.status === 'inputs differ' || run.status === 'not comparable') {
        item.status = run.status;
        item.notes.push('The runs’ inputs differ, so every turn follows from different inputs.');
        continue;
      }
      if (eventTaint) { item.status = 'inputs differ'; item.notes.push(`It follows ${eventTaint}, whose inputs differ.`); continue; }
      // turn inputs (§6.1); with lore only, the five of §6.4
      const names = loreOnly ? LORE_ONLY_TURN_INPUTS : TURN_INPUTS;
      const gen = ta.generation;
      const followsTarget = ['regenerate', 'swipe', 'continue'].includes(gen) && ta.requested_target !== undefined && tb.requested_target !== undefined
        && stableJson(ta.requested_target) === stableJson(tb.requested_target) && stableJson(ta.target) !== stableJson(tb.target);
      if (followsTarget) {
        item.targetMismatch = true;
        item.notes.push('Both traces name the same requested target but resolve it to different messages: a target mismatch (§2.3).');
      }
      const skip = new Set(followsTarget ? ['index', 'chat_length', ...(gen === 'continue' && ta.target !== null ? ['message_id'] : [])] : []);
      const inputDiffs = [];
      for (const name of names) {
        if (skip.has(name)) continue;
        let x = ta[name];
        let y = tb[name];
        if (name === 'reply' && followsTarget && gen === 'continue') { x = drop(x, 'message_id'); y = drop(y, 'message_id'); }
        if (x === undefined && y === undefined) continue;
        if (x === undefined || y === undefined) { coverage.oneSided.push({ where: entry.label, member: name, side: x === undefined ? 'second' : 'first' }); continue; }
        diffValues(x, y, [name], keys, inputDiffs);
      }
      if (compared.includes('commit') && isObj(ta.commit) && isObj(tb.commit)) {
        for (const name of ['status', 'reason', 'R']) diffValues(ta.commit[name], tb.commit[name], ['commit', name], keys, inputDiffs);
        diffValues(ta.commit.reasoning?.R, tb.commit.reasoning?.R, ['commit', 'reasoning', 'R'], keys, inputDiffs);
      }
      diffValues(timeoutsOf(ta), timeoutsOf(tb), ['recorded_timeouts'], keys, inputDiffs);
      // the counter is an input where it decided something (§6.1)
      const costDiffers = !sameCost || scaleOf(a, ta) !== scaleOf(b, tb);
      if (costDiffers && (counterDecided(ta) || counterDecided(tb))) {
        inputDiffs.push({ parts: ['run', 'cost'], kind: 'differ', a: a?.run?.cost, b: b?.run?.cost, why: 'the traces count sizes differently, and sizes decided something on this turn' });
      }
      item.inputs = inputDiffs.map((d) => present(d, 'input', [ta, tb]));
      if (item.inputs.some((d) => d.kind === 'differ')) { item.status = 'inputs differ'; continue; }
      if (item.inputs.length) { item.status = 'not comparable'; item.notes.push('An input could not be compared, so the decisions are not compared either.'); continue; }
      // decisions, in canonical order; measured values only with the same counter
      const measured = !costDiffers;
      if (!measured) item.measured = 'skipped: the traces count sizes differently';
      const out = [];
      diffValues(turnDecisions(ta, compared, measured), turnDecisions(tb, compared, measured), [], keys, out);
      item.decisions = out.map((d) => {
        const p = present(d, MEASURED_PATH(d.parts) ? 'measured' : 'decision', [ta, tb]);
        if (lorePolicyDiffers && ['entries', 'deliveries', 'budget'].includes(d.parts[0])) p.class = 'difference report';
        return p;
      });
      if (item.decisions.some((d) => d.kind === 'differ')) item.status = 'differ';
      else if (item.decisions.length) item.status = 'not comparable';
    } else {
      const item = { type: 'event', position: entry.position, seq: entry.seq, label: entry.label, status: 'equal', inputs: [], decisions: [], notes: [] };
      if (!coverage.events) continue;
      itemsOut.push(item);
      const ea = a.events[entry.position];
      const eb = arr(b?.events)[entry.position];
      if (!isObj(ea) || !isObj(eb)) { item.status = 'coverage'; item.notes.push('Only one trace has this event.'); continue; }
      if (run.status === 'inputs differ' || run.status === 'not comparable') { item.status = run.status; continue; }
      if (eventTaint) { item.status = 'inputs differ'; item.notes.push(`It follows ${eventTaint}, whose inputs differ.`); continue; }
      const inputDiffs = [];
      diffValues(eventInputs(ea), eventInputs(eb), [], keys, inputDiffs);
      item.inputs = inputDiffs.map((d) => present(d, 'input', [ea, eb]));
      if (item.inputs.length) {
        item.status = item.inputs.some((d) => d.kind === 'differ') ? 'inputs differ' : 'not comparable';
        // §6.2 step 3 limits this to the turns and events whose path includes the event's message; the viewer does
        // not rebuild paths, so it treats every later turn and event as following from different inputs
        eventTaint = entry.label;
        continue;
      }
      const out = [];
      diffValues(eventDecisions(ea, compared), eventDecisions(eb, compared), [], keys, out);
      item.decisions = out.map((d) => present(d, 'decision', [ea, eb]));
      if (item.decisions.some((d) => d.kind === 'differ')) item.status = 'differ';
      else if (item.decisions.length) item.status = 'not comparable';
    }
  }

  // --- the first divergence (§5, §6.2 step 4): the run first, then turns and events in recording order
  let firstDiv = null;
  if (run.status === 'inputs differ') firstDiv = { where: 'the run', type: 'run', kind: 'inputs differ', members: [...new Set(run.inputs.filter((d) => d.kind === 'differ').map((d) => memberOf(d.parts)))], diff: run.inputs.find((d) => d.kind === 'differ') };
  else if (run.status === 'differ') firstDiv = { where: 'the run', type: 'run', kind: 'differ', diff: run.decisions[0] };
  else if (run.status === 'equal') {
    for (const item of itemsOut) {
      if (item.status === 'inputs differ' && item.inputs.length) {
        firstDiv = { where: item.label, type: item.type, position: item.position, kind: 'inputs differ', members: [...new Set(item.inputs.filter((d) => d.kind === 'differ').map((d) => memberOf(d.parts)))], diff: item.inputs.find((d) => d.kind === 'differ') };
        break;
      }
      if (item.status === 'differ') {
        const diff = item.decisions.find((d) => d.kind === 'differ');
        firstDiv = { where: item.label, type: item.type, position: item.position, kind: 'differ', path: diff.path, diff };
        break;
      }
    }
  }
  if (firstDiv) firstDiv.sentence = firstSentence(firstDiv);
  // the first value that can't be compared, in the same order (never counted as equal, §6.3)
  let firstNc = null;
  for (const [where, list] of [['The run', [...run.inputs, ...run.decisions]], ...itemsOut.map((i) => [i.label, [...i.inputs, ...i.decisions]])]) {
    const d = list.find((x) => x.kind === 'not comparable');
    if (d) { firstNc = { where, diff: d, sentence: `${where}: ${d.path} can’t be compared: ${d.why ?? 'not comparable'}.` }; break; }
  }
  const anyNc = Boolean(firstNc) || run.status === 'not comparable' || itemsOut.some((i) => i.status === 'not comparable');
  const verdict = firstDiv ? firstDiv.kind : anyNc ? 'not comparable' : 'equal';
  const counts = { items: itemsOut.length };
  for (const s of ['equal', 'inputs differ', 'differ', 'not comparable', 'coverage']) counts[s] = itemsOut.filter((i) => i.status === s).length;
  return {
    verdict,
    equal: verdict === 'equal',
    headline: HEADLINE[verdict],
    coverage,
    run,
    items: itemsOut,
    first: firstDiv,
    firstNotComparable: firstNc,
    counts,
  };
}

/** Measured members (§6.1): units on messages, blocks, removals and deliveries; the budgets; lore costs. */
const MEASURED_PATH = (parts) => {
  if (parts[0] === 'assembly' && ['messages', 'blocks', 'removed'].includes(parts[1]) && parts[3] === 'units') return true;
  if (parts[0] === 'assembly' && parts[1] === 'budget') return true;
  if (parts[0] === 'deliveries' && parts[2] === 'units') return true;
  if (parts[0] === 'entries' && parts[2] === 'cost') return true;
  return parts[0] === 'budget';
};

/** The member a difference belongs to: "seed", "commit.R", "run.start_state". */
const memberOf = (parts) => (['commit', 'run'].includes(parts[0]) && parts.length > 1 ? `${parts[0]}.${parts[1]}` : String(parts[0]));

const HEADLINE = {
  equal: 'The traces agree',
  'inputs differ': 'The traces start from different inputs',
  differ: 'The traces disagree',
  'not comparable': 'Some parts can’t be compared',
};

function firstSentence(f) {
  const where = f.type === 'run' ? 'The run' : f.where;
  if (f.kind === 'inputs differ') {
    return `${where}: inputs differ (${f.members.join(', ')}). The traces were made from different inputs, so ${f.type === 'run' ? 'the turns’' : 'this turn’s'} decisions are not compared.`;
  }
  const d = f.diff;
  if (d.why === 'findings that only one trace has') return `${where}: ${d.path} differs. Only in the first trace: ${d.a}. Only in the second: ${d.b}.`;
  if (d.why && /lists have/.test(d.why)) return `${where}: ${d.path} differs: ${d.why}.`;
  return `${where}: ${d.path} differs: ${d.a} in the first trace, ${d.b} in the second.`;
}
