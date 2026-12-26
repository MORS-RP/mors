// SPDX-License-Identifier: Apache-2.0
// Explain a MORS trace turn by turn, in the creator's words (Trace 0.3 §5; the lore wording of Trace 0.2 §5).
//
// Pure functions: a trace (and, optionally, the preset it ran) goes in, plain view models come out. A view model holds
// strings and small objects only, so the same output feeds a web page, a terminal or a test. Sentences come as
// `{text, parts}`: `text` is the plain sentence, `parts` the same sentence as pieces, where `{code}` marks data (an id,
// an expression, a value) and `{name}` an entry's title.
//
// Privacy (Trace 0.3 §3.7, §5): a redaction object shows as "hidden (N characters)". Narrator content stays hidden until
// the caller passes `reveal: true`. Absent means "not recorded"; an empty list means "recorded, and none happened".
import { isObj, arr } from '../common.js';
import { partsOf } from './load.js';

// --- texts and values ---------------------------------------------------------------------------------------------

/** A redaction object: `{"$redacted": {length, digest?}}` and nothing else. */
export const isRedacted = (v) => isObj(v) && Object.keys(v).length === 1 && isObj(v.$redacted);

/** "hidden (N characters)" (Trace 0.3 §5). */
export const hiddenLabel = (n) => `hidden (${n} ${n === 1 ? 'character' : 'characters'})`;

export const NOT_RECORDED = 'not recorded';
const NARRATOR_LABEL = 'narrator content, hidden until you reveal it';

/** The length of a text in UTF-16 code units, plain or redacted; null when it is neither. */
export function textLength(v) {
  if (typeof v === 'string') return v.length;
  if (isRedacted(v)) return Number(v.$redacted.length) || 0;
  return null;
}

/**
 * A text as a viewer shows it. `kind` is one of: `text` (with `text`), `hidden` (a redaction object, with `length`),
 * `narrator` (hidden until revealed), `none` (a recorded null), `missing` (not recorded). `label` is always set.
 */
export function textView(v, { narrator = false, reveal = false } = {}) {
  if (v === undefined) return { kind: 'missing', label: NOT_RECORDED };
  if (v === null) return { kind: 'none', label: 'none' };
  if (narrator && !reveal) return { kind: 'narrator', length: textLength(v), label: NARRATOR_LABEL };
  if (isRedacted(v)) {
    const length = Number(v.$redacted.length) || 0;
    return { kind: 'hidden', length, label: hiddenLabel(length) };
  }
  if (typeof v === 'string') return { kind: 'text', text: v, label: v };
  return { kind: 'text', text: valueText(v), label: valueText(v) };
}

/** A recorded value as one line: strings quoted, redaction objects as "hidden (N characters)". */
export function valueText(v, max = Infinity) {
  let out;
  if (v === undefined) out = NOT_RECORDED;
  else if (isRedacted(v)) out = hiddenLabel(Number(v.$redacted.length) || 0);
  else if (typeof v === 'string') out = JSON.stringify(v);
  else if (Array.isArray(v)) out = `[${v.map((x) => valueText(x)).join(', ')}]`;
  else if (isObj(v)) out = `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${valueText(x)}`).join(', ')}}`;
  else out = String(v);
  return out.length > max ? `${out.slice(0, Math.max(0, max - 1))}…` : out;
}

/** True when a value holds no redaction object anywhere. */
const plainValue = (v) => !isRedacted(v) && (Array.isArray(v) ? v.every(plainValue) : isObj(v) ? Object.values(v).every(plainValue) : true);

/** JSON with sorted keys, for equality of recorded values. */
export function stableJson(v) {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'undefined';
}

// --- sentences ----------------------------------------------------------------------------------------------------

/** Build a sentence from strings, `{code}`, `{name}` and nested arrays (falsy pieces are skipped). */
export function say(...pieces) {
  const parts = [];
  const add = (p) => {
    if (p === null || p === undefined || p === false || p === '') return;
    if (Array.isArray(p)) { p.forEach(add); return; }
    if (typeof p === 'string') {
      if (parts.length && typeof parts.at(-1) === 'string') parts[parts.length - 1] += p;
      else parts.push(p);
      return;
    }
    if (isObj(p) && ('code' in p || 'name' in p)) { parts.push(p); return; }
    add(String(p));
  };
  add(pieces);
  const text = parts.map((p) => (typeof p === 'string' ? p : p.code ?? p.name)).join('');
  return { text, parts };
}

const joinParts = (list, sep = ', ', last = sep) => list.flatMap((p, i) => (i === 0 ? [p] : [i === list.length - 1 ? last : sep, p]));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const refKey = (r) => (isObj(r) ? `${r.binding}/${r.entry}` : String(r));

// --- context ------------------------------------------------------------------------------------------------------

/** The preset a turn ran: `turn.preset`, else `run.preset` (Trace 0.3 §2.3). */
const turnPresetRef = (doc, turn) => (isObj(turn?.preset) ? turn.preset : isObj(doc?.run?.preset) ? doc.run.preset : null);

/**
 * Does this preset file belong to the trace's turn? Matched by id (and `preset_version` when both give one). The
 * digest is not recomputed here; the result says so.
 */
export function presetMatches(doc, turn, preset) {
  const ref = turnPresetRef(doc, turn);
  if (!isObj(preset) || preset.format !== 'mors.preset' || !ref) return false;
  if (ref.id !== preset.id) return false;
  return !(ref.preset_version && preset.preset_version && ref.preset_version !== preset.preset_version);
}

function byId(list) {
  const m = new Map();
  for (const x of arr(list)) if (isObj(x) && typeof x.id === 'string' && !m.has(x.id)) m.set(x.id, x);
  return m;
}

/** Variables that narrator content writes or reads (Trace 0.3 §3.7): their values stay hidden until revealed. */
function narratorVars(turn) {
  const vars = new Set();
  const nameOf = (path) => (typeof path === 'string' && path.startsWith('chat.') ? path.slice(5).split(/[.[]/)[0] : null);
  for (const w of arr(turn?.assembly?.writes)) if (w?.visibility === 'narrator') { const n = nameOf(w.target); if (n) vars.add(n); }
  for (const r of [...arr(turn?.assembly?.reads), ...arr(turn?.commit?.reads)]) {
    if (r?.visibility === 'narrator') { const n = nameOf(r.path); if (n) vars.add(n); }
  }
  return vars;
}

/** How many records of a turn carry narrator content (Trace 0.3 §3.7). */
export function narratorCount(turn) {
  let n = 0;
  const visit = (node) => {
    if (Array.isArray(node)) node.forEach(visit);
    else if (isObj(node)) {
      if (node.visibility === 'narrator') n++;
      Object.values(node).forEach(visit);
    }
  };
  visit(turn);
  return n;
}

function context(doc, turn, { preset = null, reveal = false } = {}) {
  const usePreset = presetMatches(doc, turn, preset);
  const p = usePreset ? preset : null;
  const titles = new Map();
  for (const e of arr(turn?.entries)) if (isObj(e?.ref) && typeof e.title === 'string') titles.set(refKey(e.ref), e.title);
  const policy = typeof doc?.producer?.policy === 'string' ? doc.producer.policy : null;
  return {
    doc, turn, run: isObj(doc?.run) ? doc.run : {}, reveal, preset: p,
    blocks: byId(p?.blocks), transforms: byId(p?.transforms), captures: byId(p?.captures),
    titles,
    decisions: new Map(arr(turn?.entries).filter((e) => isObj(e?.ref)).map((e) => [refKey(e.ref), e])),
    policy,
    // timer counts use the policy's unit (Trace 0.3 §1.2)
    unit: policy === 'portable' ? ['reply', 'replies'] : ['message', 'messages'],
    narratorVars: narratorVars(turn),
  };
}

const entryName = (ctx, ref) => ctx.titles.get(refKey(ref)) ?? (isObj(ref) ? ref.entry : String(ref));
const nameOf = (ctx, ref) => ({ name: entryName(ctx, ref) });

// --- words --------------------------------------------------------------------------------------------------------

const GENERATION = {
  normal: 'a normal reply', continue: 'a continue', swipe: 'a swipe', regenerate: 'a regenerate',
  impersonate: 'an impersonate', quiet: 'a quiet generation', preview: 'a preview',
};
const MODE = {
  recorded: 'written during play',
  replayed: 'rebuilt after the fact from a saved chat',
  preview: 'a preview: what the app would send, before anything was generated',
};
const ANCHOR = {
  before_character: 'before the character', after_character: 'after the character', before_examples: 'before the examples',
  after_examples: 'after the examples', before_scenario: 'before the scenario', after_scenario: 'after the scenario',
  author_note_top: 'top of the Author’s Note', author_note_bottom: 'bottom of the Author’s Note',
  personality_append: 'added to the personality', scenario_append: 'added to the scenario', prompt_top: 'top of the prompt',
  prompt_bottom: 'bottom of the prompt', before_chat: 'before the chat', other: 'somewhere else',
};
const STAGE = { eligibility: 'may it run?', match: 'did it trigger?', selection: 'roll and group', admission: 'budget', placement: 'placement' };
const RESULT = { delivered: 'sent', fired_empty: 'fired, nothing to send', stopped: 'not sent' };

/** An anchor in words: "after the character", "at depth 2 (system)", "outlet "hidden"". */
export function anchorLabel(at) {
  if (!isObj(at)) return 'unknown place';
  if (at.anchor === 'at_depth') return `at depth ${at.depth ?? '?'}${at.role ? ` (${at.role})` : ''}`;
  if (at.anchor === 'named') return `outlet "${at.outlet ?? ''}"`;
  return ANCHOR[at.anchor] ?? at.anchor ?? 'unknown place';
}

/** Where a transform ran: a chat message, a lore entry, the reply. */
function targetWords(ctx, on) {
  if (!isObj(on)) return 'a message';
  if (typeof on.message === 'string') return [`history `, { code: on.message }, on.swipe !== undefined ? ` (swipe ${on.swipe + 1})` : ''];
  if (isObj(on.lore)) return ['lore ', nameOf(ctx, on.lore)];
  if (on.reply === true) return 'the reply';
  return 'a message';
}

const transformName = (ctx, id) => ctx.transforms.get(id)?.name ?? id;

// --- origins ------------------------------------------------------------------------------------------------------

/**
 * The chips of a message origin (Trace 0.3 §2.5): "block main", "history m2", "lore Sallow Point", "depth prompt",
 * "example 1". Each chip is `{kind, label}`.
 */
export function originChips(origin, ctx) {
  const o = isObj(origin) ? origin : {};
  const lore = (refs) => arr(refs).map((r) => ({ kind: 'lore', label: `lore ${entryName(ctx, r)}` }));
  if (typeof o.block === 'string') return [{ kind: 'block', label: `block ${o.block}` }, ...lore(o.lore)];
  if (typeof o.examples === 'string') {
    const n = (Number(o.dialogue) || 0) + 1;
    return [{ kind: 'examples', label: o.separator === true ? `example ${n} separator` : `example ${n}` }];
  }
  if (typeof o.history === 'string') return [{ kind: 'history', label: `history ${o.history}${o.swipe !== undefined ? ` swipe ${o.swipe + 1}` : ''}` }];
  if (o.depth_prompt === true) return [{ kind: 'depth', label: 'depth prompt' }];
  if (isObj(o.lore)) return lore([o.lore]);
  if (typeof o.continue === 'string') return [{ kind: 'continue', label: `continue ${o.continue}` }];
  if ('native' in o) return [{ kind: 'native', label: `app ${typeof o.native === 'string' ? o.native : textView(o.native).label}` }, ...lore(o.lore)];
  if (typeof o.channel === 'string') return [{ kind: 'channel', label: `channel ${o.channel}` }];
  return [{ kind: 'unknown', label: 'origin not recorded' }];
}

// --- header -------------------------------------------------------------------------------------------------------

function headerView(ctx, position) {
  const t = ctx.turn;
  const facts = [];
  const fact = (label, value) => { if (value !== undefined && value !== null && value !== '') facts.push({ label, value: String(value) }); };
  fact('Generation', GENERATION[t.generation] ?? t.generation);
  const mode = t.mode ?? ctx.run.mode;
  fact('Mode', MODE[mode] ?? mode);
  fact('Messages read', t.chat_length);
  fact('Seed', t.seed);
  if ('target' in t) fact('Replaces or extends', t.target ?? 'nothing (a new message)');
  if (t.reply !== undefined) fact('Reply', t.reply === null ? 'no message' : `${t.reply.message_id}${t.reply.swipe !== undefined ? ` (swipe ${t.reply.swipe + 1})` : ''}`);
  if (isObj(t.gen)) fact('Speaker', textView(t.gen.speaker).label);
  if (isObj(t.clock)) fact('Clock', `${t.clock.instant} (${t.clock.zone})`);
  if (isObj(t.model)) fact('Model', t.model.id ?? 'not named');
  if (t.status === 'unavailable') fact('Status', 'could not be built');
  const n = position + 1;
  return { title: `Turn ${n}`, label: [`Turn ${n}`, GENERATION[t.generation]?.replace(/^an? /, ''), t.id].filter(Boolean).join(' · '), facts };
}

// --- Prompt -------------------------------------------------------------------------------------------------------

function promptView(ctx) {
  const a = ctx.turn.assembly;
  const p = ctx.turn.prompt;
  const list = isObj(a) && Array.isArray(a.messages) ? a.messages : isObj(p) && Array.isArray(p.messages) ? p.messages : null;
  if (!list) return { recorded: false, note: 'The prompt was not recorded for this turn.' };
  const last = list.length - 1;
  const messages = list.map((m, i) => {
    const narrator = m?.visibility === 'narrator';
    return {
      index: m?.index ?? i,
      role: m?.role ?? 'unknown',
      content: textView(m?.content, { narrator, reveal: ctx.reveal }),
      chips: originChips(m?.origin, ctx),
      units: typeof m?.units === 'number' ? m.units : null,
      narrator,
      // a trailing assistant message is the prefill (Preset §8.1); no flag marks it
      prefill: i === last && m?.role === 'assistant' && isObj(m?.origin) && 'block' in m.origin,
    };
  });
  const units = messages.every((m) => m.units !== null) && messages.length ? messages.reduce((s, m) => s + m.units, 0) : null;
  const options = isObj(a?.options) ? Object.entries(a.options).map(([id, v]) => ({ id, value: valueText(v, 120) })) : null;
  return {
    recorded: true,
    source: isObj(a) ? 'assembly' : 'prompt',
    note: isObj(a) ? null : 'This app built the prompt with its own rules, not a MORS preset.',
    count: messages.length,
    units,
    messages,
    options,
  };
}

// --- Not in the prompt --------------------------------------------------------------------------------------------

function whenReads(ctx, reads, match) {
  return arr(reads).filter((r) => isObj(r) && r.unit === 'when' && typeof r.path === 'string' && match(r)).map((r) => {
    const hidden = r.visibility === 'narrator' && !ctx.reveal;
    return [{ code: r.path }, ' is ', { code: hidden ? NARRATOR_LABEL : valueText(r.value, 80) }];
  });
}

const SOURCE_FIELD = {
  'card.description': 'the card’s description', 'card.personality': 'the card’s personality', 'card.scenario': 'the card’s scenario',
  'card.system_prompt': 'the card’s system prompt', 'card.post_history': 'the card’s post-history instructions',
  'card.depth_prompt': 'the card’s depth prompt', 'card.creator_notes': 'the card’s creator notes',
  'persona.description': 'the persona’s description', author_note: 'the Author’s Note', memory: 'the memory text',
};

function sourceEmptyWords(src) {
  if (!isObj(src)) return 'its source was empty';
  const f = src.from;
  if (f === 'lore') return src.anchor === 'named' ? ['no lore entry was placed at the outlet ', { code: String(src.outlet ?? src.name ?? '') }]
    : ['no lore entry was placed ', { code: anchorLabel({ anchor: src.anchor }) }];
  if (f === 'channel') return ['the ', { code: String(src.name ?? '') }, ' channel is empty'];
  if (f === 'examples') return 'the card has no example dialogues';
  if (f === 'history') return 'the chat history is empty';
  if (typeof f === 'string' && f.startsWith('card.')) return ['the card’s ', { code: f.slice(5) }, ' is empty'];
  return [SOURCE_FIELD[f] ?? 'its source', ' is empty'];
}

const OVERRIDE_FIELD = { 'card.system_prompt': 'system prompt', 'card.post_history': 'post-history instructions' };

/** One sentence for a block that did not run, or ran and gave nothing (Trace 0.3 §5 wording). */
export function blockSentence(ctx, b) {
  const a = ctx.turn.assembly ?? {};
  const raw = ctx.blocks.get(b.id) ?? {};
  switch (b.reason) {
    case 'when_false': {
      const reads = whenReads(ctx, a.reads, (r) => r.block === b.id);
      return say('its condition was false', typeof raw.when === 'string' ? [': ', { code: raw.when }] : '',
        reads.length ? [' (', joinParts(reads, '; '), ')'] : '');
    }
    case 'toggle_off':
      return say('switched off in the preset’s options', isObj(a.options) && a.options[b.id] === false ? [' (', { code: b.id }, ' is off)'] : '');
    case 'generation_type': {
      const on = arr(raw.on).filter((x) => typeof x === 'string');
      const gen = ctx.turn.generation;
      if (on.length) return say('only runs for ', joinParts(on.map((x) => ({ code: x })), ', ', ' or '), gen ? [' (this turn was ', { code: gen }, ')'] : '');
      return say('doesn’t run for this kind of generation', gen ? [' (', { code: gen }, ')'] : '');
    }
    case 'invalid': return say('has a mistake, so it never runs (see the load findings)');
    case 'source_empty': return say('nothing to show: ', sourceEmptyWords(raw.source));
    case 'empty': return say('ran but wrote nothing (it only sets values)');
    case 'limit': {
      const d = [...arr(a.diagnostics), ...arr(ctx.turn.diagnostics)].find((x) => x?.code === 'logic.limit' && x.id === b.id);
      return d?.data?.limit ? say('stopped: hit the ', { code: String(d.data.limit) }, ' limit') : say('stopped: hit a limit');
    }
    case 'trimmed': return say('removed to fit the context');
    case 'override_applied': {
      const field = OVERRIDE_FIELD[raw.override] ?? (typeof raw.override === 'string' ? raw.override.replace(/^card\./, '') : null);
      return say('replaced by the card’s own ', field ? { code: field } : 'text');
    }
    case 'override_blocked': return say('the card has its own text, but overrides are off');
    default: return say(b.reason ? ['ran with the note ', { code: String(b.reason) }] : 'ran');
  }
}

const capWord = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** One sentence for a lore entry that didn't reach the model (Trace 0.3 §5, Trace 0.2 §5). */
export function loreSentence(ctx, e) {
  if (e.result === 'fired_empty') return say('fired, but has no text to send (or a prompt rule removed all of it)');
  if (e.result === 'delivered') return viaSentence(ctx, e);
  const [one, many] = ctx.unit;
  const keys = arr(e.regex_errors).map((k) => ({ code: textView(k).label }));
  switch (e.reason) {
    case 'disabled': return say('switched off');
    case 'invalid': return say('has a mistake, so it never runs', keys.length ? [': a pattern key is broken: ', joinParts(keys)] : '');
    case 'unsupported_condition': return say('uses something this app can’t do');
    case 'delay': {
      const left = e.timers?.delay_left;
      return say(typeof left === 'number' ? `waits ${plural(left, 'more message', 'more messages')} before it can fire` : 'waits until later in the chat');
    }
    case 'cooldown': {
      const left = e.timers?.cooldown_left;
      return say(typeof left === 'number' ? `resting for ${left} more ${left === 1 ? one : many}` : 'resting after it fired');
    }
    case 'window': return say('outside its message range');
    case 'generation_type': return say('doesn’t fire for this kind of generation', ctx.turn.generation ? [' (', { code: ctx.turn.generation }, ')'] : '');
    case 'character_filter': return say('not for this character');
    case 'greeting': return say('only for another greeting');
    case 'manual_not_requested': return say('only fires when someone asks for it by hand');
    case 'routed': return say('sent another way');
    case 'max_activations': return say('already fired as many times as it may in this chat');
    case 'state_condition': return say('its condition on the story state is false right now');
    case 'no_key_match': {
      const depth = scanDepth(ctx, e.ref);
      return say('its key didn’t match in ', typeof depth === 'number' ? `the last ${plural(depth, 'message', 'messages')}` : 'the messages', ' the app scanned');
    }
    case 'secondary_logic': return say('mentioned, but its extra condition failed');
    case 'regex_error': return say('a pattern key is broken', keys.length ? [': ', joinParts(keys)] : '');
    case 'exclude_recursion': return say('only other entries mention it, and it ignores them');
    case 'recursion_limit': return say('the chain of entries pulling each other in was too long');
    case 'chance': {
      const r = e.roll;
      return say('the random roll said no this time', isObj(r) ? ` (${Number(r.value).toFixed(2)}, needed under ${Number(r.needed).toFixed(2)})` : '');
    }
    case 'group_lost': {
      const g = isObj(e.group) ? e.group : {};
      const group = g.name !== undefined ? [' ', { code: textView(g.name).label }] : '';
      return say('it lost its group', group, ' to ', g.winner ? nameOf(ctx, g.winner) : 'another entry');
    }
    case 'budget_cut': {
      const c = isObj(e.cost) ? e.cost : {};
      if (typeof c.units === 'number' && typeof c.left === 'number') return say(`didn’t fit: needs ${c.units}, ${c.left} left`);
      return say('didn’t fit in the lore budget', typeof c.units === 'number' ? ` (needs ${c.units})` : '');
    }
    case 'budget_overflowed': return say('not tried: the lore budget was already full');
    case 'unbound_outlet': {
      const outlet = e.placement?.requested?.outlet;
      return say('fired, but your preset never places ', outlet ? { code: outlet } : 'its outlet');
    }
    case 'unbound_slot': {
      const anchor = e.placement?.requested?.anchor;
      if (anchor === 'author_note_top' || anchor === 'author_note_bottom') return say('fired, but the Author’s Note is not in the prompt');
      return say('fired, but your preset has no place for it', anchor ? [' (', { code: anchorLabel({ anchor }) }, ')'] : '');
    }
    case 'disallowed_role': return say('fired, but its place doesn’t allow its role');
    case 'dropped': return say('fired, but its text was lost while the request was built');
    default: return say(e.reason ? ['stopped: ', { code: String(e.reason) }] : 'not sent');
  }
}

/** The scan depth for an entry's book: its book's `depth` setting, else the run's (MORS Lore ScanSettings). */
function scanDepth(ctx, ref) {
  const book = arr(ctx.run.books).find((b) => b?.binding === ref?.binding);
  const s = isObj(book?.settings) ? book.settings : {};
  const r = isObj(ctx.run.settings) ? ctx.run.settings : {};
  for (const v of [s.depth, s.scan_depth, r.depth, r.scan_depth]) if (typeof v === 'number') return v;
  return null;
}

/** Why an entry passed match (Trace 0.3 §5 "via" rows). */
export function viaSentence(ctx, e) {
  const keys = arr(e.matched_keys).map((k) => ({ code: textView(k).label }));
  const woken = arr(e.woken_by).map((r) => nameOf(ctx, r));
  switch (e.via) {
    case 'constant': return say('always on');
    case 'key': case 'secondary': return say(keys.length ? ['the chat mentioned ', joinParts(keys)] : 'the chat mentioned one of its keys');
    case 'regex': return say(keys.length ? ['a pattern matched: ', joinParts(keys)] : 'a pattern key matched');
    case 'recursion': return say('pulled in by another entry', woken.length ? [': ', joinParts(woken)] : '');
    case 'tag': return say('pulled in by ', woken.length ? joinParts(woken) : 'another entry');
    case 'sticky': {
      const left = e.timers?.sticky_left;
      const [one, many] = ctx.unit;
      return say('still active from an earlier reply', typeof left === 'number' ? ` (${left} more ${left === 1 ? one : many})` : '');
    }
    case 'semantic': return say('found by meaning (retrieval)');
    case 'manual': return say('asked for by hand');
    default: return say(e.via ? { code: String(e.via) } : '');
  }
}

function notInPromptView(ctx) {
  const t = ctx.turn;
  const a = isObj(t.assembly) ? t.assembly : null;
  const noPreset = isObj(t.prompt) && !a;
  const blocksNote = noPreset ? 'This app built the prompt without a MORS preset, so there are no blocks.' : 'Preset blocks were not recorded for this turn.';
  const notRun = [];
  const gaveNothing = [];
  const changed = [];
  if (a) {
    for (const b of arr(a.blocks)) {
      if (!isObj(b)) continue;
      const item = { id: b.id, title: ctx.blocks.get(b.id)?.title ?? null, reason: b.reason, sentence: blockSentence(ctx, b) };
      if (b.ran === false) notRun.push(item);
      else if (['source_empty', 'empty', 'limit', 'trimmed'].includes(b.reason)) gaveNothing.push(item);
      else if (b.reason === 'override_applied' || b.reason === 'override_blocked') {
        changed.push({ kind: 'override', sentence: say('block ', { code: b.id }, ': ', item.sentence.parts) });
      }
    }
  }
  const lore = Array.isArray(t.entries)
    ? { recorded: true, items: t.entries.filter((e) => isObj(e) && e.result !== 'delivered').map((e) => ({
      ref: e.ref, name: entryName(ctx, e.ref), stage: e.stopped_at ?? null, reason: e.reason ?? null, result: e.result, sentence: loreSentence(ctx, e),
    })) }
    : { recorded: false, note: 'Lore decisions were not recorded for this turn.' };
  const removed = a && Array.isArray(a.removed)
    ? { recorded: true, items: a.removed.filter(isObj).map((r) => (r.kind === 'history'
      ? r.count === 1
        ? { kind: 'history', sentence: say('chat message ', { code: r.from }, ' was left out to fit the context') }
        : { kind: 'history', sentence: say(`${r.count} chat messages, `, { code: r.from }, ' to ', { code: r.to }, ', were left out, oldest first, to fit the context') }
      : { kind: 'examples', sentence: say(`example dialogue ${(Number(r.index) || 0) + 1} was left out to fit the context`) })) }
    : { recorded: false, note: 'Removals were not recorded for this turn.' };
  let transformsRecorded = false;
  if (a && Array.isArray(a.transforms)) {
    transformsRecorded = true;
    for (const tr of a.transforms) {
      if (!isObj(tr)) continue;
      const name = { code: transformName(ctx, tr.transform) };
      const where = targetWords(ctx, tr.on);
      if (tr.result === 'matched') changed.push({ kind: 'transform', sentence: say(name, ' changed ', where, ` before it reached the model (${plural(tr.matches ?? 1, 'match', 'matches')})`) });
      else if (tr.reason === 'timeout') changed.push({ kind: 'transform', sentence: say(name, ' took too long and was skipped on ', where) });
      else if (tr.reason === 'error') changed.push({ kind: 'transform', sentence: say(name, ' couldn’t run on ', where, ' and was skipped') });
      else changed.push({ kind: 'transform', sentence: say(name, ' hit a limit on ', where, ' and was skipped') });
    }
    for (const wf of arr(a.when_false)) {
      if (!isObj(wf)) continue;
      const on = arr(wf.on);
      const msgs = on.filter((x) => typeof x?.message === 'string').length;
      const lores = on.filter((x) => isObj(x?.lore)).length;
      const what = [msgs ? plural(msgs, 'message', 'messages') : '', lores ? plural(lores, 'lore entry', 'lore entries') : ''].filter(Boolean).join(' and ') || plural(on.length, 'place', 'places');
      const cond = ctx.transforms.get(wf.transform)?.when;
      changed.push({ kind: 'when_false', sentence: say({ code: transformName(ctx, wf.transform) }, ` did not run on ${what}: its condition was false`, typeof cond === 'string' ? [' (', { code: cond }, ')'] : '') });
    }
    for (const u of arr(a.unmatched)) {
      if (isObj(u)) changed.push({ kind: 'unmatched', sentence: say({ code: transformName(ctx, u.transform) }, ' ran but found nothing to change') });
    }
  }
  return {
    blocks: a ? { recorded: true, items: notRun } : { recorded: false, note: blocksNote },
    gaveNothing: a ? { recorded: true, items: gaveNothing } : { recorded: false, note: blocksNote },
    lore,
    removed,
    changed: { recorded: Boolean(a) && (transformsRecorded || changed.length > 0), transformsRecorded, items: changed },
  };
}

// --- State --------------------------------------------------------------------------------------------------------

const OP_WORDS = {
  set: 'set to', push: 'added at the end:', remove: 'removed', append: 'appended', add: 'added', merge: 'merged',
  patch: 'patched with',
};

/** An operation in words: "set chat.mood to "uneasy"". */
export function opSentence(op, { hidden = false } = {}) {
  if (!isObj(op)) return say('an operation');
  const target = [{ code: `${op.var}${op.key !== undefined ? `[${JSON.stringify(op.key)}]` : ''}` }];
  const v = hidden ? { code: NARRATOR_LABEL } : { code: valueText(op.value, 120) };
  switch (op.op) {
    case 'unset': return say('removed ', target);
    case 'pop': return say('took the last item off ', target);
    case 'shift': return say('took the first item off ', target);
    case 'set': return say('set ', target, ' to ', v);
    default: return say(target, ': ', OP_WORDS[op.op] ?? String(op.op), ' ', 'value' in op ? v : '');
  }
}

const varOf = (path) => (typeof path === 'string' && path.startsWith('chat.') ? path.slice(5).split(/[.[]/)[0] : null);

function stateView(ctx) {
  const t = ctx.turn;
  const a = isObj(t.assembly) ? t.assembly : null;
  const c = isObj(t.commit) ? t.commit : null;
  const before = isObj(a?.snapshot?.chat) ? a.snapshot.chat : null;
  const staged = isObj(a?.staged?.chat) ? a.staged.chat : null;
  const after = isObj(c?.state_after?.chat) ? c.state_after.chat : null;
  if (!before && !after) {
    return { recorded: false, note: isObj(t.prompt) ? 'This app doesn’t keep MORS chat state, so there is no state to show.' : 'Chat state was not recorded for this turn.' };
  }
  const writers = new Map();
  const addWriter = (name, sentence) => { if (!writers.has(name)) writers.set(name, []); writers.get(name).push(sentence); };
  const hiddenVar = (name) => ctx.narratorVars.has(name) && !ctx.reveal;
  const turnValues = [];
  for (const w of arr(a?.writes)) {
    if (!isObj(w)) continue;
    const hidden = w.visibility === 'narrator' && !ctx.reveal;
    const value = { code: hidden ? NARRATOR_LABEL : valueText(w.value, 120) };
    const name = varOf(w.target);
    if (name) addWriter(name, say('block ', { code: w.block }, ' set ', { code: w.target }, ' to ', value));
    else turnValues.push({ block: w.block, target: w.target, sentence: say('block ', { code: w.block }, ' set ', { code: w.target }, ' to ', value, ' (for this turn only)') });
  }
  for (const cap of arr(c?.captures)) {
    for (const op of arr(cap?.ops)) {
      const name = varOf(op?.var);
      if (name) addWriter(name, say('capture ', { code: cap.id }, ': ', opSentence(op, { hidden: hiddenVar(name) }).parts));
    }
  }
  const names = [...new Set([...Object.keys(before ?? {}), ...Object.keys(staged ?? {}), ...Object.keys(after ?? {})])];
  const show = (obj, name) => {
    if (!obj) return NOT_RECORDED;
    if (!(name in obj)) return 'not set';
    return hiddenVar(name) ? NARRATOR_LABEL : valueText(obj[name], 200);
  };
  const variables = names.map((name) => {
    const changed = before && after ? stableJson(before[name]) !== stableJson(after[name]) : null;
    return {
      name: `chat.${name}`, before: show(before, name), after: show(after, name), staged: staged && name in staged ? show(staged, name) : null,
      changed, narrator: ctx.narratorVars.has(name), writers: writers.get(name) ?? [],
    };
  });
  const picksBefore = isObj(a?.snapshot?.picks) ? a.snapshot.picks : null;
  const picksAfter = isObj(c?.state_after?.picks) ? c.state_after.picks : null;
  const picks = [];
  for (const p of arr(a?.picks)) {
    if (isObj(p)) picks.push(say('block ', { code: p.block }, ' picked ', { code: valueText(p.value, 120) }, ' for ', { code: p.key }, ' (it stays for the rest of the chat)'));
  }
  for (const r of arr(a?.reads)) {
    if (isObj(r) && typeof r.pick === 'string') picks.push(say('block ', { code: r.block }, ' reused the pick ', { code: valueText(r.value, 120) }, ' for ', { code: r.pick }, ' (no new draw)'));
  }
  const draws = arr(a?.draws).filter(isObj).map((d) => say(`draw ${d.index}: `, { code: String(d.fn) }, ' in block ', { code: d.block }, ' gave ', { code: valueText(d.result, 120) }));
  const agentsPresent = isObj(a?.snapshot?.agents) || isObj(c?.state_after?.agents) || t.agents !== undefined;
  let commit = null;
  if (c && c.commit !== undefined) {
    if (c.commit === null) commit = { committed: false, sentence: say('Nothing was committed on this turn.') };
    else {
      // Preset §9.5 (revision 15): one capture record per capture that applied, and one item of `capture_errors` per
      // capture that failed
      const recordSentences = (rec) => arr(rec?.ops).map((op) => say('capture ', { code: String(rec.capture) }, ': ', opSentence(op, { hidden: hiddenVar(varOf(op?.var)) }).parts));
      commit = {
        committed: true,
        template: arr(c.commit.template).map((op) => opSentence(op, { hidden: hiddenVar(varOf(op?.var)) })),
        captures: arr(c.commit.captures).filter(isObj).flatMap(recordSentences),
        picks: isObj(c.commit.picks) ? Object.entries(c.commit.picks).map(([k, v]) => ({ key: k, value: valueText(v, 120) })) : [],
        errors: captureErrorsOf(c.commit).map(captureErrorSentence),
      };
    }
  }
  return {
    recorded: true,
    beforeRecorded: Boolean(before),
    afterRecorded: Boolean(after),
    afterNote: after ? null : c ? 'The state after the reply was not recorded.' : 'The reply’s part of the turn was not recorded, so the state after it isn’t known.',
    variables,
    picks,
    pickMap: { before: picksBefore ? valueText(picksBefore, 400) : NOT_RECORDED, after: picksAfter ? valueText(picksAfter, 400) : NOT_RECORDED },
    turnValues,
    draws,
    drawsRecorded: Array.isArray(a?.draws),
    agents: agentsPresent
      ? { present: true, note: 'This turn records agent state. MORS Agents will define how to read it.', value: ctx.reveal ? valueText({ before: a?.snapshot?.agents, after: c?.state_after?.agents, turn: t.agents }, 2000) : null }
      : { present: false },
    commit,
  };
}

const CAPTURE_ERROR = { not_numeric: 'isn’t a number', timeout: 'took too long to match', no_match: 'didn’t match' };

/** The failed captures of a commit (Preset §9.5 `capture_errors`), in document order. */
function captureErrorsOf(commit) {
  return arr(commit?.capture_errors).filter(isObj);
}

function captureErrorSentence(err) {
  const why = CAPTURE_ERROR[err.reason] ?? `failed (${err.reason})`;
  return say('capture ', { code: String(err.capture) }, err.match !== undefined ? ` (match ${err.match + 1})` : '', ` ${why}, so none of its operations was applied and its tags stay visible (the other captures are not affected): fix the text and reprocess`);
}

// --- Reply --------------------------------------------------------------------------------------------------------

const STATUS = {
  committed: 'The reply was accepted: its captures ran and it was stored.',
  kept_stopped: 'The reply was stopped early and kept as it was: no captures, no commit.',
};
const DISCARD = {
  failed: 'Nothing was stored: the generation failed.',
  stopped: 'Nothing was stored: the reply was stopped and not kept.',
  quiet: 'Nothing was stored: a quiet generation keeps no reply.',
  impersonate: 'Nothing was stored: the text was written for the user (impersonate).',
};

/**
 * R split into segments at capture ranges and stripped ranges (UTF-16 code units, Trace 0.3 §2.9). Each segment is
 * `{start, end, kind: "text"|"match", captures: [ids], stripped, view}`, `view` being a text view of that slice.
 */
export function replySegments(R, captures, stripped) {
  const length = textLength(R);
  if (length === null) return { mappable: false, segments: [], length: 0 };
  const plain = typeof R === 'string';
  const caps = arr(captures).filter(isObj).flatMap((c) => arr(c.ranges).map((r) => ({ id: c.id, r })));
  const strip = arr(stripped);
  const valid = (r) => Array.isArray(r) && Number.isInteger(r[0]) && Number.isInteger(r[1]) && r[0] >= 0 && r[0] <= r[1];
  const all = [...caps.map((x) => x.r), ...strip];
  if (all.some((r) => !valid(r) || r[1] > length)) return { mappable: false, segments: [], length };
  const points = [...new Set([0, length, ...all.flat()])].sort((x, y) => x - y);
  const segments = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [start, end] = [points[i], points[i + 1]];
    if (end <= start) continue;
    const inside = (r) => r[0] <= start && end <= r[1];
    const ids = [...new Set(caps.filter((x) => inside(x.r)).map((x) => x.id))];
    segments.push({
      start, end, kind: ids.length ? 'match' : 'text', captures: ids, stripped: strip.some(inside),
      view: plain ? { kind: 'text', text: R.slice(start, end), label: R.slice(start, end) } : { kind: 'hidden', length: end - start, label: hiddenLabel(end - start) },
    });
  }
  return { mappable: true, segments, length };
}

function captureSentence(ctx, cap, c) {
  const reads = whenReads(ctx, c.reads, (r) => r.capture === cap.id);
  const err = captureErrorsOf(c.commit).find((e) => e.capture === cap.id) ?? null;
  if (err) return captureErrorSentence(err);
  if (cap.ran === false) {
    const cond = ctx.captures.get(cap.id)?.when;
    if (reads.length || typeof cond === 'string') {
      return say('didn’t run: its condition was false', typeof cond === 'string' ? [': ', { code: cond }] : '', reads.length ? [' (', joinParts(reads, '; '), ')'] : '');
    }
    return say('didn’t run: its condition was false, or it has a mistake');
  }
  if (cap.no_match) {
    const pattern = ctx.captures.get(cap.id)?.pattern;
    return say('the model didn’t write it this time', typeof pattern === 'string' ? [' (nothing matched ', { code: pattern }, ')'] : '');
  }
  const n = arr(cap.matches).length;
  return say(`matched ${n === 1 ? 'once' : `${n} times`}`, arr(cap.ops).length ? '' : ', with nothing to apply');
}

function replyView(ctx) {
  const t = ctx.turn;
  const c = isObj(t.commit) ? t.commit : null;
  if (!c) {
    const preview = t.mode === 'preview' || ctx.run.mode === 'preview' || t.generation === 'preview';
    return { recorded: false, note: preview ? 'A preview has no reply.' : 'The reply’s part of the turn was not recorded.' };
  }
  const statusSentence = c.status === 'discarded' ? DISCARD[c.reason] ?? 'Nothing was stored.' : STATUS[c.status] ?? `Status: ${c.status}.`;
  const continued = t.generation === 'continue' && typeof t.target === 'string';
  const seg = continued ? { mappable: false, segments: [], length: textLength(c.R) ?? 0 } : replySegments(c.R, c.captures, c.stripped);
  const R = {
    view: textView(c.R),
    nothingBack: c.R === null,
    length: seg.length,
    mappable: seg.mappable,
    segments: seg.segments,
    note: continued ? 'A continue’s capture ranges count from the start of the message it extends, which the trace doesn’t carry; the matches are listed below.'
      : seg.mappable ? null : c.R === null ? null : 'The capture ranges don’t fit this reply, so they are listed without highlighting.',
  };
  const captures = arr(c.captures).filter(isObj).map((cap) => {
    const hidden = (op) => ctx.narratorVars.has(varOf(op?.var)) && !ctx.reveal;
    return {
      id: cap.id, ran: cap.ran !== false, noMatch: Boolean(cap.no_match),
      sentence: captureSentence(ctx, cap, c),
      matches: arr(cap.matches).map((m) => textView(m)),
      ranges: arr(cap.ranges),
      ops: arr(cap.ops).map((op) => opSentence(op, { hidden: hidden(op) })),
    };
  });
  const transforms = [];
  for (const tr of arr(c.transforms)) {
    if (!isObj(tr)) continue;
    const name = { code: transformName(ctx, tr.transform) };
    const effect = tr.effect === 'display' ? 'the text shown' : 'the stored text';
    const input = tr.input === 'reasoning' ? ' (reasoning)' : '';
    if (tr.result === 'matched') transforms.push(say(name, ` changed ${effect}${input} (${plural(tr.matches ?? 1, 'match', 'matches')})`));
    else if (tr.reason === 'timeout') transforms.push(say(name, ` took too long and was skipped on ${effect}${input}`));
    else transforms.push(say(name, ` was skipped on ${effect}${input} (${tr.reason ?? 'skipped'})`));
  }
  for (const wf of arr(c.when_false)) if (isObj(wf)) transforms.push(say({ code: transformName(ctx, wf.transform) }, ` did not run on ${wf.effect === 'display' ? 'the text shown' : 'the stored text'}: its condition was false`));
  for (const u of arr(c.unmatched)) if (isObj(u)) transforms.push(say({ code: transformName(ctx, u.transform) }, ` found nothing to change in ${u.effect === 'display' ? 'the text shown' : 'the stored text'}`));
  const reasoning = c.reasoning === undefined ? { recorded: false } : c.reasoning === null ? { recorded: true, none: true }
    : { recorded: true, none: false, R: textView(c.reasoning.R), stored: textView(c.reasoning.stored), display: textView(c.reasoning.display) };
  return {
    recorded: true,
    status: c.status,
    reason: c.reason ?? null,
    statusSentence,
    R,
    captures,
    stripped: arr(c.stripped),
    stored: textView(c.stored),
    display: textView(c.display),
    reasoning,
    transforms,
    transformsRecorded: Array.isArray(c.transforms),
  };
}

// --- Lore ---------------------------------------------------------------------------------------------------------

function loreView(ctx) {
  const t = ctx.turn;
  if (!Array.isArray(t.entries)) return { recorded: false, note: 'Lore decisions were not recorded for this turn.' };
  const rows = t.entries.filter(isObj).map((e) => ({
    ref: e.ref,
    entry: entryName(ctx, e.ref),
    id: e.ref?.entry ?? null,
    result: e.result,
    resultLabel: RESULT[e.result] ?? e.result,
    stage: e.stopped_at ?? null,
    stageLabel: e.stopped_at ? `${e.stopped_at} (${STAGE[e.stopped_at] ?? ''})`.replace(' ()', '') : null,
    reason: e.reason ?? null,
    sentence: e.result === 'delivered' ? viaSentence(ctx, e) : loreSentence(ctx, e),
    via: e.via ?? null,
    viaSentence: e.via ? viaSentence(ctx, e) : null,
    pass: typeof e.pass === 'number' ? e.pass : null,
    matchedKeys: e.matched_keys === undefined ? null : arr(e.matched_keys).map((k) => textView(k).label),
    cost: isObj(e.cost) ? e.cost.units ?? null : null,
  }));
  const b = isObj(t.budget) ? t.budget : null;
  const budget = b ? {
    limit: b.limit ?? null, used: b.used, overflowed: Boolean(b.overflowed),
    sentence: say(typeof b.limit === 'number' ? `Used ${b.used} of ${b.limit}` : `Used ${b.used}, with no overall limit`, b.overflowed ? '; the budget ran out on this turn.' : '.'),
  } : null;
  const deliveries = arr(t.deliveries).filter(isObj).map((d) => ({
    index: d.index, at: anchorLabel(d.at), entries: arr(d.entries).map((r) => entryName(ctx, r)), units: d.units ?? null,
    prefill: d.in === 'prefill',
  }));
  const sent = rows.filter((r) => r.result === 'delivered').length;
  return {
    recorded: true,
    policy: ctx.policy,
    policyLabel: ctx.policy === 'portable' ? 'the portable MORS rules' : ctx.policy ? `the app’s own rules (${ctx.policy.replace(/^native:/, '')})` : null,
    summary: say(`${sent} of ${plural(rows.length, 'entry', 'entries')} reached the model.`),
    budget,
    passes: typeof t.passes === 'number' ? t.passes : null,
    rows,
    deliveries,
    filtered: isObj(ctx.run.filter),
  };
}

// --- Diagnostics --------------------------------------------------------------------------------------------------

const PLACES = [['turn', 'the turn'], ['assembly', 'building the prompt'], ['prompt', 'the app’s prompt'], ['commit', 'the reply']];

function diagnosticItem(ctx, d, place) {
  const about = [];
  if (isObj(d.ref)) about.push(`entry ${entryName(ctx, d.ref)}`);
  if (typeof d.id === 'string') about.push(d.id);
  if (typeof d.agent === 'string') about.push(`agent ${d.agent}`);
  if (typeof d.path === 'string') about.push(d.path);
  if (isObj(d.pos)) about.push(`line ${d.pos.line}, column ${d.pos.col}`);
  return {
    place, code: String(d.code ?? 'unknown'), severity: ['error', 'warning', 'info'].includes(d.severity) ? d.severity : 'info',
    message: typeof d.message === 'string' ? d.message : null, about: about.join(' · ') || null,
  };
}

function diagnosticsView(ctx) {
  const t = ctx.turn;
  const items = [];
  for (const [key, place] of PLACES) {
    const list = key === 'turn' ? t.diagnostics : t[key]?.diagnostics;
    for (const d of arr(list)) if (isObj(d)) items.push(diagnosticItem(ctx, d, place));
  }
  return { items };
}

// --- raw ----------------------------------------------------------------------------------------------------------

/** A copy of a record with narrator content masked (Trace 0.3 §3.7), for a raw view; unchanged with `reveal`. */
export function maskNarrator(node, reveal = false) {
  if (reveal) return node;
  if (Array.isArray(node)) return node.map((x) => maskNarrator(x));
  if (!isObj(node)) return node;
  const out = {};
  const narrator = node.visibility === 'narrator';
  for (const [k, v] of Object.entries(node)) out[k] = narrator && (k === 'content' || k === 'value' || k === 'keys') ? `‹${NARRATOR_LABEL}›` : maskNarrator(v);
  return out;
}

// --- turns, events, the run ---------------------------------------------------------------------------------------

/**
 * Explain one turn.
 * @param {object} doc the trace
 * @param {object|number} turn a turn of `doc.turns`, or its position
 * @param {{preset?: object, reveal?: boolean, position?: number}} [opts] `preset`: the preset file the turn ran, for its
 *   conditions and names (used only when its id matches); `reveal`: show narrator content
 */
export function explainTurn(doc, turn, opts = {}) {
  const position = typeof turn === 'number' ? turn : opts.position ?? arr(doc?.turns).indexOf(turn);
  const tr = typeof turn === 'number' ? arr(doc?.turns)[turn] : turn;
  if (!isObj(tr)) throw new Error('explainTurn: no such turn');
  const ctx = context(doc, tr, opts);
  const parts = partsOf(tr);
  const unavailable = tr.status === 'unavailable';
  const loreOnly = parts.lore && !parts.assembly && !parts.prompt && !parts.commit;
  return {
    position,
    header: headerView(ctx, Math.max(0, position)),
    unavailable,
    loreOnly,
    parts,
    // the explanation tabs this turn has; a viewer adds its own raw view
    tabs: unavailable ? [] : loreOnly ? ['lore'] : ['prompt', 'notInPrompt', 'state', 'reply', 'lore'],
    presetUsed: Boolean(ctx.preset),
    narrator: { count: narratorCount(tr), revealed: Boolean(opts.reveal) },
    prompt: promptView(ctx),
    notInPrompt: notInPromptView(ctx),
    state: stateView(ctx),
    reply: replyView(ctx),
    lore: loreView(ctx),
    diagnostics: diagnosticsView(ctx),
    raw: maskNarrator(tr, Boolean(opts.reveal)),
  };
}

const EVENT_TITLE = {
  reprocess: (e) => say('The captures ran again over ', { code: String(e.message_id) }),
  manual: (e) => say('A manual change on ', e.message_id === null ? 'the start of the chat' : { code: String(e.message_id) }),
  edit: (e) => say('Message ', { code: String(e.message_id) }, ' was edited'),
  send: (e) => say('The user sent ', { code: String(e.message_id) }),
  agent_run: () => say('An agent ran (MORS Agents will define the details)'),
  select_swipe: (e) => say(`Swipe ${(Number(e.swipe) || 0) + 1} of `, { code: String(e.message_id) }, ' was chosen'),
  hide: (e) => say('Message ', { code: String(e.message_id) }, e.hidden ? ' was hidden from the prompt' : ' was shown in the prompt again'),
  delete: (e) => say('Message ', { code: String(e.message_id) }, ' was deleted'),
  fork: (e) => say('The chat was forked after ', { code: String(e.message_id) }),
};

/** Explain one event (Trace 0.3 §2.7): a title, the texts it holds, its changes and its findings. */
export function explainEvent(doc, ev, { reveal = false } = {}) {
  if (!isObj(ev)) throw new Error('explainEvent: no such event');
  const ctx = context(doc, {}, { reveal });
  const title = (EVENT_TITLE[ev.kind] ?? (() => say(`An event: ${ev.kind}`)))(ev);
  const texts = [];
  const lines = [];
  if (ev.kind === 'edit') texts.push({ label: 'Before', view: textView(ev.before) }, { label: 'What the user wrote', view: textView(ev.edited) }, { label: 'Stored', view: textView(ev.stored) });
  if (ev.kind === 'send') texts.push({ label: 'Sent', view: textView(ev.sent) }, { label: 'Stored', view: textView(ev.stored) });
  if (ev.kind === 'reprocess' && ev.text !== undefined) texts.push({ label: 'Text the captures read', view: textView(ev.text) });
  if (ev.kind === 'manual') {
    for (const op of arr(ev.ops)) lines.push(opSentence(op));
    const names = [...new Set([...Object.keys(isObj(ev.before) ? ev.before : {}), ...Object.keys(isObj(ev.after) ? ev.after : {})])];
    for (const n of names) lines.push(say({ code: `chat.${n}` }, ': ', { code: valueText(ev.before?.[n], 120) }, ' → ', { code: valueText(ev.after?.[n], 120) }));
  }
  if (ev.kind === 'reprocess') {
    for (const cap of arr(ev.captures)) if (isObj(cap)) lines.push(say('capture ', { code: cap.id }, ': ', captureSentence(ctx, cap, { reads: ev.reads, commit: ev.after }).parts));
    if (stableJson(ev.before) === stableJson(ev.after)) lines.push(say('The commit stayed as it was.'));
  }
  for (const tr of arr(ev.transforms)) if (isObj(tr) && tr.result === 'matched') lines.push(say({ code: tr.transform }, ` changed the stored text (${plural(tr.matches ?? 1, 'match', 'matches')})`));
  return {
    kind: ev.kind, seq: ev.seq ?? null, title, texts, lines,
    diagnostics: arr(ev.diagnostics).filter(isObj).map((d) => diagnosticItem(ctx, d, 'the event')),
    raw: maskNarrator(ev, reveal),
  };
}

const RECORD_WORDS = {
  lore: 'lore decisions', assembly: 'how the prompt was built', 'assembly.reads': 'what conditions read',
  'assembly.transforms': 'prompt rules', 'assembly.units': 'sizes', commit: 'what happened to the reply',
  'commit.reads': 'what reply rules read', 'commit.transforms': 'reply rules', events: 'actions between turns',
  prompt: 'the app’s own prompt', agents: 'agents',
};

/** What a trace is, where it came from, and what it shows about privacy (Trace 0.3 §2.2, §3.7). */
export function explainRun(doc) {
  const run = isObj(doc?.run) ? doc.run : {};
  const records = Array.isArray(doc?.producer?.records) ? doc.producer.records : ['lore'];
  const includesText = run.includes_text === true;
  const replayable = run.replayable === true;
  const privacy = [];
  if (includesText || replayable) privacy.push(say('This trace holds the story’s text', replayable ? ' and the model’s replies' : '', '. Think twice before you share it.'));
  else privacy.push(say('This trace holds no story text: texts show as “hidden” with their length.'));
  if (run.includes_titles === false) privacy.push(say('Entry titles are left out.'));
  if (run.includes_keys === false) privacy.push(say('Matched keys and book names are hidden.'));
  if (run.narrator === 'omitted') privacy.push(say('Narrator content is left out.'));
  const testKey = run.redaction?.key_id === '1a7d6d4517c9b9fa';
  if (testKey) privacy.push(say('It uses the published test key: fine for examples, never for a real chat.'));
  const books = arr(run.books).filter(isObj).map((b) => ({ binding: b.binding, name: textView(b.name).label, scope: b.scope, entries: b.entries ?? null, shadowedBy: b.shadowed_by ?? null }));
  const narrator = arr(doc?.turns).reduce((n, t) => n + narratorCount(t), 0) + arr(doc?.events).reduce((n, e) => n + narratorCount(e), 0);
  return {
    version: doc?.version ?? null,
    producer: [doc?.producer?.name, doc?.producer?.version].filter((x) => typeof x === 'string').join(' ') || null,
    policy: typeof doc?.producer?.policy === 'string' ? doc.producer.policy : null,
    mode: run.mode ?? null,
    modeLabel: MODE[run.mode] ?? run.mode ?? null,
    records: records.map((k) => ({ kind: k, label: RECORD_WORDS[k] ?? k })),
    preset: isObj(run.preset) ? { id: run.preset.id, version: run.preset.preset_version ?? null } : null,
    books,
    privacy,
    shareWarning: includesText || replayable,
    testKey,
    narrator,
    diagnostics: arr(run.diagnostics).filter(isObj).map((d) => diagnosticItem({ titles: new Map() }, d, 'the whole trace')),
    turns: arr(doc?.turns).length,
    events: arr(doc?.events).length,
  };
}

export { plainValue };
