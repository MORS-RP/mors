// SPDX-License-Identifier: Apache-2.0
// MORS Preset 0.1 -> a SillyTavern chat completion preset, "baked": the reader's answers are fixed, templates are
// evaluated with them, and what depends on the chat becomes SillyTavern's own macros ({{char}}, {{description}},
// {{random::…}}). The result runs in a stock SillyTavern (its default macro engine, 1.17 or newer). Chat state lives
// in SillyTavern's chat variables (state level S1). Block switches stay switches. What SillyTavern can't express is
// listed in plain words.
import { isObj, arr } from '../common.js';
import { makeCollector } from './notes.js';
import { parseTemplate, render } from '../template.js';
import { evaluate, parseExpr, truthy, text, UNKNOWN } from '../expr.js';
import { optionValues } from '../runs.js';

export const BAKE_NOTES = {
  answer_count: { kind: 'changed', text: 'These questions got more or fewer answers than they allow; the export uses them as given, which the preset may not expect.' },
  baked: { kind: 'info', text: 'Your answers to the preset\'s questions are built in. To change one, export again with other answers.' },
  switches_live: { kind: 'info', text: 'Block switches stay switches in SillyTavern, on or off as you chose.' },
  assumed_condition: {
    kind: 'changed',
    text: 'These conditions depend on the chat (its length, the generation type, the card), which a SillyTavern preset can\'t test. The export decided them as for an ongoing one-on-one chat with a normal reply.',
  },
  runtime_value: { kind: 'lost', text: 'These values depend on the chat in a way SillyTavern\'s macros can\'t express, so they are left empty.' },
  chat_state: {
    kind: 'changed',
    text: 'Chat state became SillyTavern chat variables ({{getvar}}, {{setvar}}). They are kept in the chat, but swipes, regenerations and deleted messages don\'t undo their changes (state level S1).',
  },
  chat_condition_baked: {
    kind: 'changed',
    text: 'SillyTavern\'s macros can\'t test these conditions on chat state, so they were decided with the starting values.',
  },
  chat_write_lost: {
    kind: 'lost',
    text: 'SillyTavern\'s macros can\'t compute these changes to chat state, so they were left out.',
  },
  turn_vars_st: {
    kind: 'info',
    text: 'Some values the preset computes during a turn depend on conditions SillyTavern decides, so they are SillyTavern variables too, reset at the start of every generation.',
  },
  needs_engine: {
    kind: 'info',
    text: 'The preset uses {{if}} and variable comparisons. They need SillyTavern 1.17 or newer with its default macro engine (it is on unless you switched it off).',
  },
  wrapper_always: {
    kind: 'changed',
    text: 'In MORS these wrappers disappear when the card field is empty; in SillyTavern the surrounding text stays.',
  },
  wi_format_shared: { kind: 'changed', text: 'SillyTavern has one wrapper for lore before and after the character; the first one is used for both.' },
  slot_unplaced: {
    kind: 'info',
    text: 'SillyTavern places this lore by itself (around the examples, at the Author\'s Note), so these blocks have no prompt of their own.',
  },
  slot_lost: { kind: 'lost', text: 'SillyTavern has no place for lore here; entries for these places go after the character there.' },
  author_note: { kind: 'info', text: 'SillyTavern places the Author\'s Note by its own settings; set its depth there.' },
  channel_lost: {
    kind: 'lost',
    text: 'These blocks show text from app features (summaries, memory). In SillyTavern use the matching extension, such as Summarize.',
  },
  group_only: { kind: 'lost', text: 'These blocks run only in group chats; a SillyTavern preset can\'t test that, so they were left out.' },
  captures_st: {
    kind: 'changed',
    text: 'These captures became SillyTavern regex scripts: they read the tag in the model\'s reply, put the value into a chat variable and remove the tag. Like the other chat variables here, swipes don\'t undo them (S1). SillyTavern reads the captured text as macros, so a {{…}} the model writes inside a tag would run.',
  },
  capture_ops_lost: {
    kind: 'lost',
    text: 'SillyTavern runs reply scripts again on every streamed chunk, so only captures that set a value can become scripts. These add to a value, change a list or a key, and were left out; their tags stay in the reply.',
  },
  capture_when: { kind: 'changed', text: 'These captures have a condition. In SillyTavern the tag is removed even when it is false; only the change waits for it.' },
  capture_bool: { kind: 'changed', text: 'SillyTavern keeps the captured text as written (yes, on, 1) rather than turning it into true or false.' },
  transform_state: { kind: 'changed', text: 'These transforms depend on chat state; they are kept and always run.' },
  transform_effects: { kind: 'changed', text: 'SillyTavern can\'t change the stored text and the display with one script; the stored change was kept.' },
  macro_lookalike: { kind: 'info', text: 'This text contains {{…}} or <% … %> that SillyTavern, or one of its extensions, may read as its own macro or code.' },
  bias_separate: {
    kind: 'info',
    text: 'SillyTavern keeps logit bias lists in its own settings; a preset only names the list it uses. Add these entries in its Logit Bias panel, under the list name the preset selects.',
  },
  switch_baked: {
    kind: 'changed',
    text: 'The text of these blocks depends on block switches. It was built with the switches as you set them here, so flipping those switches in SillyTavern won\'t update it; export again instead.',
  },
};

const ST_MACROS = {
  char: '{{char}}', user: '{{user}}', 'card.name': '{{char}}', 'card.description': '{{description}}',
  'card.personality': '{{personality}}', 'card.scenario': '{{scenario}}', 'persona.name': '{{user}}',
  'persona.description': '{{persona}}', 'history.last_user': '{{lastUserMessage}}',
  'history.last_assistant': '{{lastCharMessage}}', 'time.time': '{{isotime}}', 'time.date': '{{isodate}}',
  'time.weekday': '{{weekday}}', 'model.id': '{{model}}', 'model.context': '{{maxContext}}', 'gen.speaker': '{{char}}',
  'gen.type': '{{lastGenerationType}}',
};
const SOURCE_MACRO = { 'card.description': '{{description}}', 'card.personality': '{{personality}}',
  'card.scenario': '{{scenario}}', 'persona.description': '{{persona}}', examples: '{{mesExamples}}' };

// whole expressions that are one SillyTavern macro (the MORS converter writes them for these macros)
const EXPR_MACROS = new Map([
  ["(gen.group ? join(group.members, ', ') : char)", '{{group}}'],
  ["(gen.group ? join(group.active, ', ') : char)", '{{groupNotMuted}}'],
  ["(gen.group ? join(push(remove(group.members, gen.speaker), user), ', ') : user)", '{{notChar}}'],
].map(([src, macro]) => [JSON.stringify(parseExpr(src)), macro]));

const GEN_TYPES = ['normal', 'continue', 'regenerate', 'swipe', 'impersonate', 'quiet'];
const ROLE = { system: 'system', user: 'user', assistant: 'assistant' };
const LETTERS = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** "card.description" for a name/member chain, else null. */
function pathOf(n) {
  if (n.op === 'name') return n.v;
  if (n.op === 'get' && n.key.op === 'lit' && typeof n.key.v === 'string') { const p = pathOf(n.x); return p ? `${p}.${n.key.v}` : null; }
  return null;
}
const literal = (n) => (n.op === 'lit' && typeof n.v === 'string' ? n.v : n.op === 'lit' && typeof n.v === 'number' ? String(n.v) : null);
const sourceOfExpr = (n) => (n.op === 'name' ? n.v : null);

const ST_TEMPLATE_PROMPTS = [
  ['main', 'Main Prompt', false], ['nsfw', 'Auxiliary Prompt', false], ['jailbreak', 'Post-History Instructions', false],
  ['enhanceDefinitions', 'Enhance Definitions', false], ['worldInfoBefore', 'World Info (before)', true],
  ['worldInfoAfter', 'World Info (after)', true], ['charDescription', 'Char Description', true],
  ['charPersonality', 'Char Personality', true], ['scenario', 'Scenario', true], ['personaDescription', 'Persona Description', true],
  ['dialogueExamples', 'Chat Examples', true], ['chatHistory', 'Chat History', true],
];

/**
 * @param {object} doc a valid MORS preset
 * @param {{selection?: object}} [opts] answers {optionId: value}; block switches too ({blockId: true})
 */
export function bakePresetToSt(doc, { selection = {} } = {}) {
  // Turn values the export can't compute (they are built inside conditions SillyTavern decides) become SillyTavern
  // variables too; a second pass renders them that way.
  let spill = new Set();
  for (let pass = 0; pass < 8; pass++) {
    const r = bakeOnce(doc, selection, spill);
    const more = [...r.spillWanted].filter((x) => !spill.has(x));
    if (!more.length) return r.result;
    spill = new Set([...spill, ...more]);
  }
  return bakeOnce(doc, selection, spill).result;
}

function bakeOnce(doc, selection, spill) {
  const notes = makeCollector(BAKE_NOTES);
  const nativeKey = Object.keys(isObj(doc.native) ? doc.native : {}).find((k) => k.startsWith('sillytavern@'));
  const native = nativeKey ? doc.native[nativeKey] : null;
  const opt = optionValues(doc, selection);
  const options = new Map(arr(doc.options).filter(isObj).map((o) => [o.id, o]));
  for (const q of presetQuestions(doc, selection)) {
    if (q.active && q.type === 'choice' && Array.isArray(q.value) && (q.value.length > q.max || q.value.length < q.min)) notes.add('answer_count', q.label);
  }
  const blocks = arr(doc.blocks).filter(isObj);
  if (options.size) notes.add('baked');

  // roots: known values, and the chat-dependent ones (UNKNOWN), with stand-ins for deciding conditions
  const chatDefaults = {};
  const turn = {};
  for (const v of arr(doc.variables).filter(isObj)) {
    if (v.scope === 'chat') chatDefaults[v.name] = v.default ?? null;
    if (v.scope === 'turn') turn[v.name] = v.default ?? null;
  }
  // Chat state lives in SillyTavern's chat variables ({{getvar}}, {{setvar}}): kept in the chat, but not undone by
  // swipes or deletions (state level S1). The names come back as they were in SillyTavern where the file says so.
  const chatNames = Object.keys(chatDefaults);
  const nativeVars = isObj(native?.variables) ? native.variables : {};
  const stName = (id) => (typeof nativeVars[id] === 'string' && nativeVars[id] ? nativeVars[id] : id);
  if (chatNames.length) notes.add('chat_state');
  const declaredDefaults = Object.entries(chatDefaults).filter(([, v]) => v !== null && v !== '');
  // a turn value SillyTavern computes itself (it holds macros such as {{user}}): its text, for outputs
  const turnSt = new Map();
  // turn variables kept in SillyTavern variables (`spill`), and the ones this pass found it can't compute
  for (const x of spill) turn[x] = UNKNOWN;
  const spillWanted = new Set();
  const turnDefaults = arr(doc.variables).filter((v) => isObj(v) && v.scope === 'turn' && spill.has(v.name));
  if (spill.size) notes.add('turn_vars_st');
  const unknownObj = (keys) => Object.fromEntries(keys.map((k) => [k, UNKNOWN]));
  // reads of opt.* and turn.* are recorded, to tell which blocks depend on block switches
  let reads = null;
  const track = (obj, prefix) => new Proxy(obj, {
    get(t, k) { if (reads && typeof k === 'string') reads.add(`${prefix}.${k}`); return t[k]; },
    getOwnPropertyDescriptor(t, k) { if (reads && typeof k === 'string') reads.add(`${prefix}.${k}`); return Object.getOwnPropertyDescriptor(t, k); },
  });
  const optP = track(opt, 'opt');
  const turnP = track(turn, 'turn');
  let assumeGroup = false;
  const known = () => ({
    opt: optP, chat: unknownObj(chatNames), turn: turnP, global: UNKNOWN, char: UNKNOWN, user: UNKNOWN,
    card: unknownObj(['name', 'description', 'personality', 'scenario', 'tags']),
    persona: unknownObj(['name', 'description', 'pronouns']),
    history: unknownObj(['count', 'user_count', 'assistant_count', 'last_user', 'last_assistant']),
    time: unknownObj(['date', 'time', 'weekday', 'zone']), gen: unknownObj(['type', 'group', 'speaker']),
    model: unknownObj(['id', 'context', 'prefill', 'system_role', 'reasoning']), group: unknownObj(['members', 'active']),
  });
  const assumed = (prefill) => ({
    opt: optP, chat: chatDefaults, turn: turnP, global: {}, char: 'Char', user: 'User',
    card: { name: 'Char', description: 'x', personality: 'x', scenario: 'x', tags: [] },
    persona: { name: 'User', description: 'x', pronouns: null },
    history: { count: 10, user_count: 5, assistant_count: 5, last_user: 'x', last_assistant: 'x' },
    time: { date: '2026-01-01', time: '12:00', weekday: 'Thursday', zone: 'UTC' },
    gen: { type: 'normal', group: assumeGroup, speaker: 'Char' },
    model: { id: 'model', context: 32000, prefill, system_role: true, reasoning: false }, group: { members: [], active: [] },
  });
  const funcs = {
    choice_label: (id, value) => options.get(id)?.choices?.find((c) => c.value === value)?.label ?? null,
    choice_text: (id) => {
      const o = options.get(id);
      if (!o) return '';
      const sel = [].concat(opt[id] ?? []);
      return arr(o.choices).filter((c) => sel.includes(c.value) && typeof c.text === 'string').map((c) => c.text).join(o.separator ?? '\n\n');
    },
  };
  const evalKnown = (expr, scope) => evaluate(expr, { ...known(), ...scope }, funcs);

  // notes from rendering can be held back (and dropped) while the export tries a variant
  let buffer = null;
  const addNote = (code, label) => (buffer ? buffer.push([code, label]) : notes.add(code, label));
  // conditions on the chat are decided as for an ongoing one-on-one chat; `prefill` decides model.prefill
  const decide = (expr, src, label, { scope = {}, prefill = false, quiet = false, block = false } = {}) => {
    const v = truthy(evalKnown(expr, scope));
    if (v !== UNKNOWN) return v;
    const r = truthy(evaluate(expr, { ...assumed(prefill), ...scope }, funcs)) === true;
    if (quiet || /\bmodel\.prefill\b/.test(src)) return r;
    if (block && !r && /\bgen\.group\b/.test(src)) addNote('group_only', label);
    else addNote('assumed_condition', `${label}: ${src}`);
    return r;
  };

  // `emitted` holds the macros the export wrote itself
  const emitted = new Set(['{{match}}']);
  const emit = (m) => { emitted.add(m); return m; };
  // a value kept in a SillyTavern variable: chat state, or a spilled turn variable
  const chatPath = (e) => {
    const p = pathOf(e);
    if (!p) return null;
    if (/^chat\.[^.]+$/.test(p)) return p.slice(5);
    if (/^turn\.[^.]+$/.test(p) && spill.has(p.slice(5))) return p.slice(5);
    return null;
  };
  const refsChat = (e) => {
    const j = JSON.stringify(e);
    return j.includes('"v":"chat"') || (spill.size > 0 && j.includes('"v":"turn"') && [...spill].some((x) => j.includes(`"v":"${x}"`)));
  };
  // a turn value read while unknown, with no SillyTavern text for it: it wants to be a SillyTavern variable
  // (in a condition even a value with SillyTavern text needs a variable: {{if}} tests variables)
  const wantSpill = (e, condition = false) => {
    const s = JSON.stringify(e);
    for (const m of s.matchAll(/\{"op":"get","x":\{"op":"name","v":"turn"\},"key":\{"op":"lit","v":"([^"]+)"\}\}/g)) {
      const x = m[1];
      if (!spill.has(x) && turn[x] === UNKNOWN && (condition || !turnSt.has(x))) spillWanted.add(x);
    }
  };
  const ST_VAR = /^[A-Za-z_][A-Za-z0-9_]*(?:-[A-Za-z0-9_]+)*$/;
  const getvar = (id) => emit(`{{getvar::${stName(id)}}}`);
  // the variable an operand reads, through the wrappers the MORS converter writes (text(), number(default(…, 0)))
  const operandVar = (e) => {
    if (chatPath(e)) return { id: chatPath(e), numeric: false };
    if (e.op === 'call' && e.f === 'text' && e.args.length === 1 && chatPath(e.args[0])) return { id: chatPath(e.args[0]), numeric: false };
    if (e.op === 'call' && e.f === 'number' && e.args.length === 1) {
      const d = e.args[0];
      if (chatPath(d)) return { id: chatPath(d), numeric: true };
      if (d.op === 'call' && d.f === 'default' && chatPath(d.args[0]) && d.args[1]?.op === 'lit' && d.args[1].v === 0) return { id: chatPath(d.args[0]), numeric: true };
    }
    return null;
  };
  // text that can be a macro's last argument as it is: no spaces at its ends (SillyTavern trims arguments), no line
  // breaks, and no "::" or "}}" outside the macros it holds
  const inlineArg = (v) => {
    if (!v || v !== v.trim() || /[\r\n]/.test(v)) return false;
    let top = v;
    for (let k = 0; k < 20 && /\{\{[^{}]*\}\}/.test(top); k++) top = top.replace(/\{\{[^{}]*\}\}/g, '');
    return !top.includes('::') && !top.includes('}}') && !top.includes('{{');
  };
  const MIRROR = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '==': '==', '!=': '!=' };

  /**
   * One renderer per text. `sourceMacro`: what {{ source }} becomes; `transform`: a regex replacement (no random
   * values); `quiet`: notes are not kept (the text is not exported).
   */
  const renderer = (label, { sourceMacro, transform = false, quiet = false } = {}) => {
    const note = (code, detail) => { if (!quiet) addNote(code, detail); };
    // an expression as SillyTavern text: known parts evaluated, chat parts as its macros; null when impossible
    const toSt = (e, scope, src = '') => {
      const p = pathOf(e);
      if (p === 'source' && sourceMacro !== undefined) return sourceMacro;
      const whole = EXPR_MACROS.get(JSON.stringify(e));
      if (whole) return emit(whole);
      if (p && !(p.split('.')[0] in scope) && ST_MACROS[p]) return emit(ST_MACROS[p]);
      if (p && p.startsWith('global.') && p.split('.').length === 2) return emit(`{{getglobalvar::${p.slice(7)}}}`);
      if (chatPath(e) && !(p.split('.')[0] in scope)) return getvar(chatPath(e));
      if (p && /^turn\.[^.]+$/.test(p) && turnSt.has(p.slice(5)) && evalKnown(e, scope) === UNKNOWN) return turnSt.get(p.slice(5));
      if (e.op === 'call' && !transform) {
        // SillyTavern splits the list at "::" and ends the macro at the first "}"
        const list = (items) => (items.length && items.every((a) => a !== null && !a.includes('::') && !a.includes('}')) ? items : null);
        const items = (n) => (n?.op === 'list' ? n.items.map(literal) : null);
        let pickList = null;
        if (e.f === 'random') pickList = list(e.args.length === 1 && e.args[0].op === 'list' ? items(e.args[0]) : e.args.map(literal));
        if (e.f === 'pick') pickList = items(e.args[0]) && list(items(e.args[0]));
        // weighted: small whole weights become repeats in SillyTavern's uniform {{random}}
        if (e.f === 'weighted' && e.args.length === 2 && e.args[1].op === 'list') {
          const vals = items(e.args[0]);
          const w = e.args[1].items.map((n) => (n.op === 'lit' && Number.isInteger(n.v) && n.v >= 0 ? n.v : null));
          const total = w.reduce((x, y) => (x === null || y === null ? null : x + y), 0);
          if (vals && list(vals) && vals.length === w.length && total && total <= 100) pickList = vals.flatMap((v, k) => Array(w[k]).fill(v));
        }
        if (pickList) return pickList.length === 1 || new Set(pickList).size === 1 ? pickList[0] : emit(`{{${e.f === 'pick' ? 'pick' : 'random'}::${pickList.join('::')}}}`);
        // a list SillyTavern holds itself ({{random::{{getvar::pool}}}}): it fills the list in, then picks
        if ((e.f === 'random' || e.f === 'pick') && e.args.length >= 1 && e.args[0].op !== 'list' && (e.f === 'pick' || e.args.length === 1)) {
          const known = evalKnown(e.args[0], scope);
          // a list computed here: its items; text (as SillyTavern held it): SillyTavern splits it at "::" or ","
          if (Array.isArray(known)) { const l = list(known.map((x) => text(x))); if (l) return l.length === 1 ? l[0] : emit(`{{${e.f}::${l.join('::')}}}`); }
          const inner = known === UNKNOWN ? toSt(e.args[0], scope, src) : typeof known === 'string' && !known.includes('}') ? known : null;
          if (inner !== null) return `${emit(`{{${e.f}::`)}${inner}${emit('}}')}`;
        }
        if (e.f === 'randint' && e.args.length === 2) {
          const [lo, hi] = e.args.map((n) => (n.op === 'lit' && Number.isInteger(n.v) ? n.v : n.op === 'neg' && n.x.op === 'lit' && Number.isInteger(n.x.v) ? -n.x.v : null));
          if (lo !== null && hi !== null && lo <= hi && hi - lo < 1000) {
            if (lo === hi) return String(lo);
            const m = lo - 1;
            return emit(`{{roll:1d${hi - lo + 1}${m > 0 ? `+${m}` : m < 0 ? `${m}` : ''}}}`);
          }
        }
        const dice = e.f === 'roll' && e.args.length === 1 ? literal(e.args[0]) : null;
        if (dice !== null && /^([0-9]+)?d([0-9]+)([+-][0-9]+)?$/.test(dice)) return emit(`{{roll:${dice}}}`);
      }
      // text(x) and default(x, '') of a chat value read the same in SillyTavern
      if (e.op === 'call' && e.f === 'text' && e.args.length === 1 && chatPath(e.args[0])) return getvar(chatPath(e.args[0]));
      if (e.op === 'call' && e.f === 'default' && chatPath(e.args[0]) && e.args[1]?.op === 'lit' && e.args[1].v === '') return getvar(chatPath(e.args[0]));
      const v = evalKnown(e, scope);
      if (v !== UNKNOWN) return text(v);
      if (e.op === '~') { const l = toSt(e.l, scope, src); const r = l === null ? null : toSt(e.r, scope, src); return r === null ? null : l + r; }
      if (e.op === '?:') {
        const c = stCond(e.c, scope, src);
        if (c === true || c === false) return toSt(c ? e.a : e.b, scope, src);
        const ta = toSt(e.a, scope, src);
        const tb = ta === null ? null : toSt(e.b, scope, src);
        return tb === null ? null : emitIf(c, () => ta, () => tb);
      }
      return null;
    };
    /** An ST condition atom for a comparison or a chat value, or null. */
    const atom = (e, scope) => {
      if (chatPath(e) || operandVar(e)) {
        const id = (operandVar(e) ?? { id: chatPath(e) }).id;
        return ST_VAR.test(stName(id)) ? `.${stName(id)}` : getvar(id);
      }
      if (!MIRROR[e.op]) return null;
      let [l, r, op] = [e.l, e.r, e.op];
      if (!operandVar(l) && operandVar(r)) [l, r, op] = [r, l, MIRROR[op]];
      const ov = operandVar(l);
      if (!ov || !ST_VAR.test(stName(ov.id))) return null;
      if (refsChat(r)) return null;
      const value = toSt(r, scope);
      if (value === null || value.includes('}}') || value !== value.trim() || (op === '==' || op === '!=' ? false : value === '')) return null;
      return emit(`{{.${stName(ov.id)} ${op} ${value}}}`);
    };
    /** true, false, or a condition SillyTavern decides: {atom} | {not} | {and: [a, b]} | {or: [a, b]}. */
    const stCond = (e, scope, src) => {
      const v = truthy(evalKnown(e, scope));
      if (v !== UNKNOWN) return v;
      wantSpill(e, true);
      if (!refsChat(e)) return decide(e, src, label, { scope, quiet });
      if (e.op === 'not') { const c = stCond(e.x, scope, src); return c === true ? false : c === false ? true : { not: c }; }
      if (e.op === 'and' || e.op === 'or') {
        const and = e.op === 'and';
        const l = stCond(e.l, scope, src);
        if (l === !and) return !and;
        const r = stCond(e.r, scope, src);
        if (r === !and) return !and;
        if (l === and) return r;
        if (r === and) return l;
        return and ? { and: [l, r] } : { or: [l, r] };
      }
      const a = atom(e, scope);
      if (a) return { atom: a };
      // a condition on chat state that SillyTavern's macros can't test: decided with the starting values
      note('chat_condition_baked', `${label}: ${src}`);
      return truthy(evaluate(e, { ...assumed(false), chat: chatDefaults, ...scope }, funcs)) === true;
    };
    // turn values seen in a branch SillyTavern decides are no longer known afterwards
    const branchOut = (fn) => {
      const before = { ...turn };
      const beforeSt = new Map(turnSt);
      const text = fn();
      const after = { ...turn };
      const afterSt = new Map(turnSt);
      Object.assign(turn, before);
      turnSt.clear();
      for (const [k, v] of beforeSt) turnSt.set(k, v);
      return { text, after, afterSt };
    };
    const emitIf = (c, thenFn, elseFn) => {
      if (c.not && c.not.atom) c = { atom: `!${c.not.atom}` };
      if (c.atom) {
        const t = branchOut(thenFn);
        const f = branchOut(elseFn);
        for (const k of new Set([...Object.keys(t.after), ...Object.keys(f.after)])) {
          if (t.after[k] === f.after[k] && t.afterSt.get(k) === f.afterSt.get(k)) { turn[k] = t.after[k]; if (t.afterSt.has(k)) turnSt.set(k, t.afterSt.get(k)); else turnSt.delete(k); } else { turn[k] = UNKNOWN; turnSt.delete(k); }
        }
        return `${emit(`{{#if ${c.atom}}}`)}${t.text}${f.text ? `${emit('{{else}}')}${f.text}` : ''}${emit('{{/if}}')}`;
      }
      if (c.not) return emitIf(c.not, elseFn, thenFn);
      if (c.and) return emitIf(c.and[0], () => emitIf(c.and[1], thenFn, elseFn), elseFn);
      return emitIf(c.or[0], thenFn, () => emitIf(c.or[1], thenFn, elseFn));
    };
    /** SillyTavern text that performs `#set chat.<id> = expr`, or null. */
    const stWrite = (id, e, scope) => {
      const nm = stName(id);
      const self = (x) => chatPath(x) === id || (operandVar(x)?.id === id);
      const lit = (x) => {
        if (x.op === 'lit' && typeof x.v === 'number') return x.v;
        if (x.op === 'neg' && x.x.op === 'lit' && typeof x.x.v === 'number') return -x.x.v;
        // number(default('2', 0)), as older conversions wrote a number
        if (x.op === 'call' && x.f === 'number' && x.args[0]?.op === 'call' && x.args[0].f === 'default' && x.args[0].args[0]?.op === 'lit') {
          const v = Number(x.args[0].args[0].v);
          return x.args[0].args[0].v !== '' && Number.isFinite(v) ? v : null;
        }
        return null;
      };
      if (e.op === 'lit' && e.v === null) return emit(`{{deletevar::${nm}}}`);
      // counting: x + n, x - n
      if ((e.op === '+' || e.op === '-') && self(e.l) && lit(e.r) !== null) return emit(`{{addvar::${nm}::${e.op === '-' ? -lit(e.r) : lit(e.r)}}}`);
      // SillyTavern's own addvar, as the MORS converter writes it
      if (e.op === '?:' && e.b?.op === '~' && e.b.l?.op === 'call' && e.b.l.f === 'default' && chatPath(e.b.l.args[0]) === id && e.a?.op === '+' && self(e.a.l)) {
        const v = toSt(e.b.r, scope);
        // SillyTavern trims arguments, so a value with spaces at its ends can't go through addvar
        if (v !== null && inlineArg(v)) return emit(`{{addvar::${nm}::${v}}}`);
      }
      // appending text: x ~ v
      if (e.op === '~' && (self(e.l) || (e.l.op === 'call' && e.l.f === 'default' && chatPath(e.l.args[0]) === id))) {
        const v = toSt(e.r, scope);
        if (v !== null) return setvar(nm, `${getvar(id)}${v}`);
      }
      const v = toSt(e, scope);
      return v === null ? null : setvar(nm, v);
    };
    const setvar = (nm, v) => (inlineArg(v) ? emit(`{{setvar::${nm}::${v}}}`) : `${emit(`{{#setvar::${nm}}}`)}${v}${emit('{{/setvar}}')}`);
    const hasStMacros = (t) => /\{\{[\s\S]*?\}\}/.test(t) && [...t.matchAll(/\{\{[\s\S]*?\}\}/g)].some((m) => emitted.has(m[0]));

    const hooks = {
      output: (n, scope) => {
        const out = toSt(n.expr, scope, n.src);
        if (out === null) { wantSpill(n.expr); note('runtime_value', `${label}: {{ ${n.src} }}`); return ''; }
        return out;
      },
      condition: (b, scope) => stCond(b.expr, scope, b.src),
      symbolic: (c, thenFn, elseFn) => emitIf(c, thenFn, elseFn),
      iterate: (n, scope) => {
        const v = evalKnown(n.expr, scope);
        if (v === UNKNOWN) { note('runtime_value', `${label}: {{#each … in ${n.src}}}`); return null; }
        return Array.isArray(v) ? v : v && typeof v === 'object' ? Object.keys(v).sort().map((k) => v[k]) : null;
      },
      value: (n, scope) => evalKnown(n.expr, scope),
      write: (n, scope, body) => {
        const [root, name] = n.target.split('.');
        if (root === 'turn' && name && spill.has(name) && !transform) {
          if (n.type === 'setblock') return setvar(stName(name), body);
          const t = stWrite(name, n.expr, scope);
          if (t === null) { wantSpill(n.expr); note('chat_write_lost', `${label}: {{#set ${n.target} = ${n.src}}}`); return ''; }
          return t;
        }
        if (root === 'turn' && name) {
          const v = n.type === 'set' ? evalKnown(n.expr, scope) : body;
          const st = n.type === 'set' ? (v === UNKNOWN ? toSt(n.expr, scope, n.src) : null) : (hasStMacros(body) ? body : null);
          if (n.type === 'set' && v === UNKNOWN && st === null) wantSpill(n.expr);
          turn[name] = st !== null || v === UNKNOWN ? UNKNOWN : v;
          if (st !== null) turnSt.set(name, st); else turnSt.delete(name);
          return '';
        }
        if (root === 'chat' && name && !transform) {
          if (n.type === 'setblock') return setvar(stName(name), body);
          const t = stWrite(name, n.expr, scope);
          if (t === null) { wantSpill(n.expr); note('chat_write_lost', `${label}: {{#set ${n.target} = ${n.src}}}`); return ''; }
          return t;
        }
        return '';
      },
      assign: () => {},
    };
    return { hooks, toSt, stCond, emitIf };
  };

  // render a template for SillyTavern
  const bake = (src, label, sourceMacro, { transform = false, quiet = false } = {}) => {
    let tree;
    // SillyTavern's {{trim}}, which the MORS converter writes as {{~// trim ~}}, goes back as itself: SillyTavern
    // removes the line breaks around it after the macros are filled in, which MORS can't say.
    if (src.includes('{{~// trim ~}}')) { emit('{{trim}}'); src = src.split('{{~// trim ~}}').join('{{#raw}}{{trim}}{{/raw}}'); }
    try { tree = parseTemplate(src); } catch { return src; }
    const { hooks } = renderer(label, { sourceMacro, transform, quiet });
    const out = render(tree, hooks);
    if (!quiet && /\{\{|<%/.test(out)) {
      // what is left after the macros the export wrote itself (longest first, since they nest)
      let rest = out;
      for (const m of [...emitted, ...(sourceMacro ? [sourceMacro] : [])].sort((x, y) => y.length - x.length)) if (rest.includes(m)) rest = rest.split(m).join('');
      for (const m of rest.matchAll(/\{\{[\s\S]*?\}\}|<%[\s\S]*?%>/g)) addNote('macro_lookalike', `${label}: ${m[0]}`);
    }
    return out;
  };

  // ---- which blocks exist in the export
  const byId = new Map(blocks.map((b) => [b.id, b]));
  // `when: opt.<block>` is how MORS makes a block follow another block's switch; in SillyTavern it shares that switch
  const followsOf = (b) => {
    const m = typeof b.when === 'string' && /^\s*opt\.([A-Za-z][A-Za-z0-9_]*)\s*$/.exec(b.when);
    return m && isObj(byId.get(m[1])?.toggle) ? m[1] : null;
  };
  const isOn = (b) => { const f = followsOf(b); return f ? Boolean(opt[f]) : !isObj(b.toggle) || Boolean(opt[b.id]); };
  // which switch a block belongs to, and which turn variables switched blocks set
  const switchOf = (b) => (isObj(b.toggle) ? b.id : followsOf(b));
  const switchedTurn = new Map();
  for (const b of blocks) {
    const sw = switchOf(b);
    if (!sw || typeof b.content !== 'string') continue;
    for (const m of b.content.matchAll(/\{\{~?\s*#set\s+turn\.([A-Za-z][A-Za-z0-9_]*)/g)) switchedTurn.set(m[1], [...(switchedTurn.get(m[1]) ?? []), sw]);
  }
  const switchDeps = (b, seen) => [...seen].some((r) => {
    const [root, name] = r.split('.');
    if (root === 'opt') return isObj(byId.get(name)?.toggle) && name !== switchOf(b);
    return root === 'turn' && (switchedTurn.get(name) ?? []).some((sw) => sw !== switchOf(b));
  });
  // a block for group chats only: SillyTavern's group nudge when it can be, else left out
  const groupOnly = (b) => typeof b.when === 'string' && b.when.trim() === 'gen.group';
  const runs = new Map();
  const whenSt = new Map();
  for (const b of blocks) {
    if (typeof b.when !== 'string' || followsOf(b) || groupOnly(b)) { runs.set(b.id, true); continue; }
    let ok;
    reads = new Set();
    try {
      if (/\bchat\./.test(b.when) && !/\bmodel\.prefill\b/.test(b.when)) {
        const label = b.title ?? b.id;
        const c = renderer(label).stCond(parseExpr(b.when), {}, b.when);
        if (c === true || c === false) ok = c;
        else if (!b.source) { ok = true; whenSt.set(b.id, c); } else {
          notes.add('chat_condition_baked', `${label}: ${b.when}`);
          ok = truthy(evaluate(b.when, { ...assumed(false), chat: chatDefaults }, funcs)) === true;
        }
      } else ok = decide(b.when, b.when, b.title ?? b.id, { prefill: /\bmodel\.prefill\b/.test(b.when), block: true });
    } catch { ok = false; }
    if (switchDeps(b, reads)) notes.add('switch_baked', b.title ?? b.id);
    reads = null;
    runs.set(b.id, ok);
  }
  // the text right before the chat history is SillyTavern's "new chat" text, with a variant for group chats
  const hIndex = blocks.findIndex((b) => b.source?.from === 'history');
  const chatStart = hIndex > 0 && (() => {
    const b = blocks[hIndex - 1];
    // it may follow the history block's switch, as the converter writes it (SillyTavern sends it with the history)
    const free = b.when === undefined || followsOf(b) === blocks[hIndex].id;
    const plain = !b.source && !isObj(b.toggle) && free && b.on === undefined && typeof b.content === 'string'
      && (b.role ?? 'system') === 'system' && (b.placement === undefined || (isObj(b.placement) && b.placement.position === 'sequence'));
    return plain ? b.id : null;
  })();
  // what a block's {{ source }} becomes; null: the block has no place in SillyTavern
  const sourceMacroOf = (b) => {
    const f = b.source?.from;
    if (!f) return undefined;
    if (SOURCE_MACRO[f]) return SOURCE_MACRO[f];
    if (f === 'lore' && ['before_character', 'after_character'].includes(b.source.anchor)) return '{0}';
    if (f === 'lore' && b.source.anchor === 'named' && typeof b.source.outlet === 'string') return emit(`{{outlet::${b.source.outlet}}}`);
    return null;
  };
  // evaluation order (early, normal, late; then document order); switched-on blocks first, so their #set statements count
  const phase = { early: 0, normal: 1, late: 2 };
  const order = blocks.map((b, i) => [b, i]).sort((x, y) => (phase[x[0].evaluate] ?? 1) - (phase[y[0].evaluate] ?? 1) || x[1] - y[1]);
  const content = new Map();
  const groupContent = new Map();
  for (const pass of [true, false]) {
    for (const [b] of order) {
      if (!runs.get(b.id) || isOn(b) !== pass || typeof b.content !== 'string') continue;
      const sm = sourceMacroOf(b);
      const label = b.title ?? b.id;
      reads = new Set();
      if (b.id === chatStart || groupOnly(b)) {
        assumeGroup = true;
        groupContent.set(b.id, bake(b.content, label, sm ?? '', { quiet: true }));
        assumeGroup = false;
      }
      if (b.id === chatStart) buffer = [];
      content.set(b.id, bake(b.content, label, sm ?? '', { quiet: sm === null }));
      if (buffer) {
        // with a group variant the block becomes SillyTavern's new chat texts, and gen.group is no assumption
        const variants = groupContent.get(b.id) !== content.get(b.id);
        const held = buffer;
        buffer = null;
        for (const [code, l] of held) if (!(variants && code === 'assumed_condition' && /\bgen\.group\b/.test(l))) notes.add(code, l);
        if (!variants) groupContent.delete(b.id);
      }
      if (switchDeps(b, reads)) notes.add('switch_baked', label);
      reads = null;
      if (whenSt.has(b.id)) { const body = content.get(b.id); content.set(b.id, renderer(label).emitIf(whenSt.get(b.id), () => body, () => '')); }
    }
  }
  if (blocks.some((b) => isObj(b.toggle))) notes.add('switches_live');

  // ---- layout into SillyTavern prompts
  const prompts = [];
  const orderList = [];
  const used = new Set();
  const nativeIdOf = new Map(arr(native?.prompts).filter((p) => isObj(p) && p.block).map((p) => [p.block, p]));
  const nativeGroup = new Map(arr(native?.prompts).filter((p) => isObj(p) && p.group).map((p) => [p.group, p]));
  const groups = new Map(arr(doc.groups).filter(isObj).map((g) => [g.id, g]));
  const settings = {
    wi_format: '{0}', scenario_format: '{{scenario}}', personality_format: '{{personality}}',
    new_chat_prompt: '', new_group_chat_prompt: '', new_example_chat_prompt: '', continue_nudge_prompt: '',
    group_nudge_prompt: '', impersonation_prompt: '', assistant_prefill: '', assistant_impersonation: '',
  };
  let wiFormatSet = false;
  let lastAdded = null;
  let curGroup;
  const claim = (identifier) => {
    let id = identifier;
    for (let k = 2; used.has(id); k++) id = `${identifier}_${k}`;
    used.add(id);
    return id;
  };
  const header = (b) => {
    if (!b.group || b.group === curGroup) return;
    curGroup = b.group;
    const g = groups.get(b.group);
    if (!g) return;
    const nat = nativeGroup.get(g.id);
    const desc = typeof g.description === 'string' && !g.description.includes('}}') ? g.description : '';
    const id = claim(nat?.identifier ?? `group_${g.id}`);
    prompts.push({ identifier: id, name: g.label ?? g.id, system_prompt: false, marker: false, role: 'system', content: desc ? `{{// ${desc} }}` : '',
      injection_position: 0, injection_depth: 4, injection_order: 100, injection_trigger: [], forbid_overrides: false });
    orderList.push({ identifier: id, enabled: nat?.enabled !== false });
    lastAdded = null;
  };
  const add = (b, body, extra = {}, identifier = null) => {
    header(b);
    const enabled = isOn(b);
    const f = followsOf(b);
    // parts of one prompt that MORS split around a lore outlet are joined again
    if (f && lastAdded?.head === f && (extra.injection_position ?? 0) === 0 && lastAdded.prompt.injection_position === 0
      && (extra.role ?? 'system') === lastAdded.prompt.role && JSON.stringify(extra.injection_trigger ?? []) === JSON.stringify(lastAdded.prompt.injection_trigger)) {
      lastAdded.prompt.content += body;
      return;
    }
    const nat = nativeIdOf.get(b.id);
    const id = claim(identifier ?? (nat?.identifier && !used.has(nat.identifier) ? nat.identifier : b.id));
    const special = id === 'main' || id === 'jailbreak';
    const prompt = { identifier: id, name: b.title ?? nat?.name ?? b.id, system_prompt: special, marker: false, role: 'system', content: body,
      injection_position: 0, injection_depth: 4, injection_order: 100, injection_trigger: [], forbid_overrides: special && !b.override, ...extra };
    prompts.push(prompt);
    orderList.push({ identifier: id, enabled });
    lastAdded = { prompt, head: f ?? b.id };
  };
  const marker = (b, identifier) => {
    if (used.has(identifier)) return false;
    header(b);
    used.add(identifier);
    const nat = nativeIdOf.get(b.id);
    prompts.push({ identifier, name: nat?.name ?? b.title ?? identifier, system_prompt: true, marker: true });
    orderList.push({ identifier, enabled: isOn(b) });
    lastAdded = null;
    return true;
  };
  const placementOf = (b) => {
    let p = b.placement;
    if (isObj(p) && 'by' in p) p = p.cases?.[opt[p.by]] ?? p.default ?? { position: 'sequence' };
    const extra = {};
    const role = p?.role ?? b.role;
    if (ROLE[role]) extra.role = role;
    if (p?.position === 'depth') Object.assign(extra, { injection_position: 1, injection_depth: p.depth ?? 4, injection_order: p.order ?? 100 });
    if (Array.isArray(b.on) && GEN_TYPES.some((t) => !b.on.includes(t))) extra.injection_trigger = b.on.filter((t) => GEN_TYPES.includes(t));
    return extra;
  };
  // the prompts SillyTavern adds itself after the chat (nudges, prefill) have fields of their own
  const lastHistory = blocks.map((b) => b.source?.from).lastIndexOf('history');
  const plainTail = (b, i) => i > lastHistory && lastHistory >= 0 && !b.source && !isObj(b.toggle) && !followsOf(b)
    && (b.placement === undefined || (isObj(b.placement) && b.placement.position === 'sequence'));
  const namesMap = { none: -1, group: 0, always: 2 };
  let namesSet = false;

  blocks.forEach((b, i) => {
    if (!runs.get(b.id)) return;
    const label = b.title ?? b.id;
    const body = content.get(b.id) ?? '';
    const src = b.source;
    const when = typeof b.when === 'string' ? b.when.trim() : '';
    const on = Array.isArray(b.on) ? b.on : null;
    if (b.role === 'assistant' && /\bmodel\.prefill\b/.test(when) && plainTail(b, i)) {
      const key = on && on.length === 1 && on[0] === 'impersonate' ? 'assistant_impersonation' : 'assistant_prefill';
      if (!settings[key]) { settings[key] = body; return; }
    }
    if (groupOnly(b)) {
      if (plainTail(b, i) && !settings.group_nudge_prompt && (b.role ?? 'system') === 'system') settings.group_nudge_prompt = groupContent.get(b.id) ?? body;
      else notes.add('group_only', label);
      return;
    }
    // the text before the history that came from SillyTavern's new-chat fields goes back there
    if (b.id === chatStart && !groupContent.has(b.id) && native?.new_chat_block === b.id) {
      settings.new_chat_prompt = body;
      settings.new_group_chat_prompt = body;
      return;
    }
    if (b.id === chatStart && groupContent.has(b.id)) {
      settings.new_chat_prompt = body;
      settings.new_group_chat_prompt = groupContent.get(b.id) ?? body;
      return;
    }
    if (!when && on && on.length === 1 && plainTail(b, i) && (b.role ?? 'system') === 'system') {
      const key = { continue: 'continue_nudge_prompt', impersonate: 'impersonation_prompt' }[on[0]];
      if (key === 'continue_nudge_prompt' && !settings[key]) {
        // in SillyTavern's continue nudge, the message being continued is {{lastChatMessage}}
        settings[key] = body.replace(/\{\{lastCharMessage\}\}/g, '{{lastChatMessage}}');
        settings.continue_prefill = false;
        return;
      }
      if (key && !settings[key]) { settings[key] = body; return; }
    }
    if (b.override === 'card.system_prompt' && !used.has('main')) { add(b, body, placementOf(b), 'main'); return; }
    if (b.override === 'card.post_history' && !used.has('jailbreak')) { add(b, body, placementOf(b), 'jailbreak'); return; }
    if (!src) {
      if (!body.trim() && !isObj(b.toggle) && !followsOf(b)) return;
      add(b, body, placementOf(b));
      return;
    }
    switch (src.from) {
      case 'history': {
        const names = src.names ?? b.names;
        if (names in namesMap) { settings.names_behavior = namesMap[names]; namesSet = true; }
        marker(b, 'chatHistory');
        break;
      }
      case 'examples':
        if (typeof src.separator === 'string') settings.new_example_chat_prompt = src.separator;
        if (typeof b.content === 'string') { notes.add('wrapper_always', label); add(b, body, placementOf(b)); } else if (!marker(b, 'dialogueExamples')) add(b, '{{mesExamples}}', placementOf(b));
        break;
      case 'card.description':
      case 'persona.description': {
        const mk = src.from === 'card.description' ? 'charDescription' : 'personaDescription';
        if (typeof b.content === 'string') { notes.add('wrapper_always', label); add(b, body, placementOf(b)); } else if (!marker(b, mk)) add(b, SOURCE_MACRO[src.from], placementOf(b));
        break;
      }
      case 'card.personality':
      case 'card.scenario': {
        const mk = src.from === 'card.scenario' ? 'scenario' : 'charPersonality';
        const fmt = src.from === 'card.scenario' ? 'scenario_format' : 'personality_format';
        if (marker(b, mk)) { if (typeof b.content === 'string') settings[fmt] = body; } else add(b, typeof b.content === 'string' ? body : SOURCE_MACRO[src.from], placementOf(b));
        break;
      }
      case 'lore': {
        const a = src.anchor;
        if (a === 'before_character' || a === 'after_character') {
          if (typeof b.content === 'string') {
            if (!wiFormatSet) { settings.wi_format = body; wiFormatSet = true; } else if (body !== settings.wi_format) notes.add('wi_format_shared', label);
          }
          marker(b, a === 'before_character' ? 'worldInfoBefore' : 'worldInfoAfter');
        } else if (a === 'named') add(b, typeof b.content === 'string' ? body : sourceMacroOf(b), placementOf(b));
        else if (['before_examples', 'after_examples', 'author_note_top', 'author_note_bottom'].includes(a)) notes.add('slot_unplaced', label);
        else notes.add('slot_lost', label);
        break;
      }
      case 'author_note': notes.add('author_note', label); break;
      default: notes.add('channel_lost', label);
    }
  });
  // MORS trims a block's output (§5.2); the text around SillyTavern's macros is trimmed the same way (after the
  // parts of a split prompt are joined again)
  for (const p of prompts) if (!p.marker && typeof p.content === 'string') p.content = p.content.trim();
  // Starting values of chat state: SillyTavern reads a variable nobody set as empty, MORS as its declared default.
  if (declaredDefaults.length || turnDefaults.length) {
    const setOf = (nm, v) => {
      const value = v === null || v === undefined ? '' : typeof v === 'string' ? v : typeof v === 'object' ? JSON.stringify(v) : String(v);
      return !value.includes('::') && !/[\r\n]/.test(value) && value === value.trim() ? `{{setvar::${nm}::${value}}}` : `{{#setvar::${nm}}}${value}{{/setvar}}`;
    };
    // chat state once, when the chat has no value yet; turn values on every generation, as MORS starts them fresh
    const init = declaredDefaults.map(([id, v]) => `{{#if !{{hasvar::${stName(id)}}}}}${setOf(stName(id), v)}{{/if}}`).join('')
      + turnDefaults.map((v) => setOf(stName(v.name), v.default ?? '')).join('');
    const id = claim('mors_chat_defaults');
    prompts.unshift({ identifier: id, name: 'Starting values (MORS state)', system_prompt: false, marker: false, role: 'system', content: init,
      injection_position: 0, injection_depth: 4, injection_order: 100, injection_trigger: [], forbid_overrides: false });
    orderList.unshift({ identifier: id, enabled: true });
  }
  // SillyTavern expects its standard prompts to exist; the unused ones are added switched off
  for (const [identifier, name, isMarker] of ST_TEMPLATE_PROMPTS) {
    if (used.has(identifier)) continue;
    used.add(identifier);
    prompts.push(isMarker ? { identifier, name, system_prompt: true, marker: true }
      : { identifier, name, system_prompt: true, marker: false, role: 'system', content: '', injection_position: 0, injection_depth: 4,
        injection_order: 100, injection_trigger: [], forbid_overrides: false });
    orderList.push({ identifier, enabled: false });
  }
  // prompts the original SillyTavern preset kept outside its order
  for (const p of arr(native?.unused_prompts).filter((x) => isObj(x) && typeof x.identifier === 'string')) {
    if (used.has(p.identifier)) continue;
    used.add(p.identifier);
    prompts.push(p);
  }

  // ---- transforms -> regex scripts
  const scripts = [];
  for (const t of arr(doc.transforms).filter(isObj)) {
    const label = t.name ?? t.id;
    if (typeof t.when === 'string') {
      const v = truthy(evalKnown(t.when, {}));
      if (v === false) continue;
      if (v === UNKNOWN) notes.add('transform_state', label);
    }
    const effects = arr(t.effects);
    const stored = effects.includes('stored');
    if (stored && effects.length > 1) notes.add('transform_effects', label);
    const placement = arr(t.inputs).map((i) => ({ user: 1, assistant: 2, lore: 5, reasoning: 6 }[i])).filter(Boolean);
    let find = String(t.find);
    let substitute = 0;
    if (find.includes('{{')) {
      substitute = 2;
      find = find.replace(/\{\{([\s\S]*?)\}\}/g, (m, inner) => {
        const h = inner.replace(/^~|~$/g, '').trim();
        if (h.startsWith('//')) return '';
        const out = bake(`{{ ${h} }}`, label, undefined, { transform: true });
        // SillyTavern fills its macros in (escaped) before compiling the pattern; other text is matched literally
        return out.split(/(\{\{[\s\S]*?\}\})/).map((part, k) => (k % 2 ? (emitted.has(part) ? part : LETTERS(part)) : part ? `(?:${LETTERS(part)})` : '')).join('');
      });
    }
    // The replacement: MORS's "$$" and "$&" become SillyTavern's "$" and {{match}}; literal text kept in {{#raw}}
    // (such as a SillyTavern macro the MORS converter could not translate) goes back as it was.
    let replace = typeof t.replace === 'string' ? t.replace : '';
    const dollars = (x) => x.replace(/\$\$|\$&/g, (m) => (m === '$$' ? '$' : emit('{{match}}')));
    let rtree = null;
    try { rtree = parseTemplate(replace); } catch { rtree = null; }
    if (rtree) {
      const walk = (nodes) => nodes.forEach((n) => {
        if (n.type === 'text' || n.type === 'raw') n.value = dollars(n.value);
        for (const k of ['body', 'otherwise']) if (Array.isArray(n[k])) walk(n[k]);
        if (Array.isArray(n.branches)) n.branches.forEach((br) => walk(br.body));
      });
      walk(rtree);
      const r = renderer(label, { transform: true, sourceMacro: undefined });
      const output = r.hooks.output;
      r.hooks.output = (n, scope) => (pathOf(n.expr) === 'match' ? emit('{{match}}') : output(n, scope));
      replace = render(rtree, r.hooks);
    } else replace = dollars(replace);
    if (/\{\{\s*match\s*\}\}/.test(replace)) replace = replace.replace(/\{\{\s*match\s*\}\}/g, '{{match}}');
    const flags = t.flags === undefined ? 'g' : t.flags;
    const nativeId = arr(native?.regex).find((x) => isObj(x) && x.transform === t.id)?.id;
    scripts.push({
      id: typeof nativeId === 'string' && nativeId ? nativeId : `mors-${t.id}`, scriptName: label, findRegex: `/${find.replace(/(^|[^\\])\//g, '$1\\/')}/${flags}`, replaceString: replace,
      trimStrings: arr(t.trim), placement, disabled: t.enabled === false,
      markdownOnly: !stored && effects.includes('display'), promptOnly: !stored && effects.includes('prompt'),
      runOnEdit: t.on_edit !== false, substituteRegex: substitute,
      minDepth: t.depth?.min ?? null, maxDepth: t.depth?.max ?? null,
    });
  }
  // ---- captures -> regex scripts on the model's replies that set chat variables (and remove the tag)
  // SillyTavern runs these scripts again on every streamed chunk, over the whole text so far, so only captures whose
  // operations give the same result when repeated (set, unset) can become scripts.
  const captureScripts = [];
  for (const c of arr(doc.captures).filter(isObj)) {
    const label = c.id;
    const ops = arr(c.ops).filter(isObj);
    const target = (op) => (typeof op.var === 'string' ? /^chat\.([A-Za-z][A-Za-z0-9_]*)$/.exec(op.var)?.[1] : null);
    if (!ops.length || ops.some((op) => !['set', 'unset'].includes(op.op) || !target(op) || !chatNames.includes(target(op)))) {
      notes.add('capture_ops_lost', label);
      continue;
    }
    let wrap = (t) => t;
    if (typeof c.when === 'string') {
      const v = truthy(evalKnown(c.when, {}));
      if (v === false) continue;
      if (v !== true) {
        const cond = renderer(label).stCond(parseExpr(c.when), {}, c.when);
        if (cond === false) continue;
        if (cond !== true) { notes.add('capture_when', label); wrap = (t) => renderer(label).emitIf(cond, () => t, () => ''); }
      }
    }
    // MORS capture template -> SillyTavern replacement: $0, $1…, $<name> are the same; "$$" is a dollar sign
    const value = (t) => String(t ?? '').replace(/\$\$/g, '$');
    const body = ops.map((op) => {
      const nm = stName(target(op));
      if (op.op === 'unset') return `{{setvar::${nm}::}}`;
      if (op.as === 'bool') notes.add('capture_bool', label);
      // scoped and with # so the captured text keeps its spaces and may hold "::"
      return `{{#setvar::${nm}}}${value(op.value)}{{/setvar}}`;
    }).join('');
    const flags = [...new Set(`g${typeof c.flags === 'string' ? c.flags : ''}`)].join('');
    const nat = arr(native?.regex).find((x) => isObj(x) && x.capture === c.id);
    captureScripts.push({
      id: typeof nat?.id === 'string' && nat.id ? nat.id : `mors-capture-${c.id}`,
      scriptName: typeof nat?.name === 'string' && nat.name ? nat.name : `Capture: ${c.id}`, findRegex: `/${String(c.pattern).replace(/(^|[^\\])\//g, '$1\\/')}/${flags}`,
      replaceString: `${c.strip === false ? '{{match}}' : ''}${wrap(body)}`, trimStrings: [], placement: [2], disabled: false,
      markdownOnly: false, promptOnly: false, runOnEdit: true, substituteRegex: 0, minDepth: null, maxDepth: null,
    });
  }
  if (captureScripts.length) { for (const x of captureScripts) notes.add('captures_st', x.scriptName.replace(/^Capture: /, '')); scripts.unshift(...captureScripts); }
  const usesEngine = (t) => typeof t === 'string' && /\{\{#if |\{\{#setvar::|\{\{\.[A-Za-z_]/.test(t);
  if (prompts.some((p) => usesEngine(p.content)) || Object.values(settings).some(usesEngine) || scripts.some((x) => usesEngine(x.replaceString))) notes.add('needs_engine');

  // ---- samplers, budget, settings kept from SillyTavern
  const s = isObj(doc.sampling) ? doc.sampling : {};
  for (const k of ['temperature', 'top_p', 'top_k', 'top_a', 'min_p', 'frequency_penalty', 'presence_penalty', 'repetition_penalty']) if (typeof s[k] === 'number') settings[k] = s[k];
  if (s.reasoning_effort) settings.reasoning_effort = s.reasoning_effort;
  const delivery = isObj(doc.delivery) ? doc.delivery : {};
  if (typeof delivery.merge_system_messages === 'boolean') settings.squash_system_messages = delivery.merge_system_messages;
  if (Array.isArray(s.stop)) settings.stop = s.stop;
  if (Number.isInteger(doc.budget?.reply_tokens)) settings.openai_max_tokens = doc.budget.reply_tokens;
  if (Number.isInteger(doc.budget?.context_tokens)) settings.openai_max_context = doc.budget.context_tokens;
  const keep = isObj(native?.settings) ? native.settings : {};
  for (const [k, v] of Object.entries(keep)) if (!(k in settings) && !(k === 'names_behavior' && namesSet)) settings[k] = v;
  if (delivery.names_field === true) settings.names_behavior = 1;
  if (Array.isArray(s.bias) && s.bias.length) Object.assign(settings, biasToSt(s.bias, keep, notes));
  // the continue nudge SillyTavern keeps while continue prefill is on (it has no block in MORS)
  if (!settings.continue_nudge_prompt && typeof keep.continue_nudge_prompt === 'string') settings.continue_nudge_prompt = keep.continue_nudge_prompt;
  if (!('names_behavior' in settings)) settings.names_behavior = 0;
  if (!('continue_prefill' in settings)) settings.continue_prefill = false;

  const file = {
    ...settings,
    prompts,
    prompt_order: [{ character_id: 100001, order: orderList },
      ...arr(native?.other_prompt_orders).filter((o) => isObj(o) && Array.isArray(o.order) && String(o.character_id) !== '100001')],
    ...(scripts.length || isObj(native?.extensions) ? { extensions: { ...(isObj(native?.extensions) ? native.extensions : {}), ...(scripts.length ? { regex_scripts: scripts } : {}) } } : {}),
  };
  return { result: { file, notes: notes.list(), selection: opt }, spillWanted };
}

/**
 * The questions a baked export asks: the preset's options and block switches, in document order, with the answer
 * each one has under `selection` and whether it applies (an option whose `when` is false doesn't).
 * @param {object} doc a valid MORS preset
 * @param {object} [selection]
 */
export function presetQuestions(doc, selection = {}) {
  const opt = optionValues(doc, selection);
  const groups = new Map(arr(doc.groups).filter(isObj).map((g) => [g.id, g.label ?? g.id]));
  const questions = [];
  for (const o of arr(doc.options).filter(isObj)) {
    const active = typeof o.when !== 'string' || opt[o.id] !== (o.type === 'toggle' ? false : null) || truthy(evaluate(o.when, { opt })) !== false;
    questions.push({
      kind: 'option', id: o.id, type: o.type, label: o.label ?? o.id, question: o.question ?? null, description: o.description ?? null,
      group: o.group ? groups.get(o.group) ?? o.group : null, active, value: opt[o.id],
      ...(o.type === 'choice' ? { choices: arr(o.choices).filter(isObj).map((c) => ({ value: c.value, label: c.label ?? c.value, description: c.description ?? null })),
        min: typeof o.min === 'number' ? o.min : 1, max: typeof o.max === 'number' ? o.max : Math.max(1, typeof o.min === 'number' ? o.min : 1) } : {}),
      ...(o.type === 'text' ? { multiline: o.multiline === true, placeholder: o.placeholder ?? null, max_length: o.max_length ?? null } : {}),
      ...(o.type === 'number' ? { minimum: o.minimum ?? null, maximum: o.maximum ?? null, step: o.step ?? (o.integer ? 1 : null) } : {}),
    });
  }
  for (const b of arr(doc.blocks).filter((x) => isObj(x) && isObj(x.toggle))) {
    questions.push({ kind: 'switch', id: b.id, type: 'toggle', label: b.title ?? b.id, question: null, description: b.toggle.description ?? null,
      group: b.group ? groups.get(b.group) ?? b.group : null, active: true, value: Boolean(opt[b.id]) });
  }
  return questions;
}

const TOKEN_IDS = /^\s*\[[\d\s,]*\]\s*$/;
const portableBias = (e) => isObj(e) && typeof e.text === 'string' && e.text && typeof e.value === 'number' && !TOKEN_IDS.test(e.text) && e.value >= -100 && e.value <= 100;

/**
 * `sampling.bias` as SillyTavern's selected logit bias list. A list the preset came with is reused as it was when
 * MORS still says the same thing, so ids and token-number entries survive; otherwise the MORS entries replace its
 * portable ones (ids kept by text) and the token-number entries follow.
 */
function biasToSt(bias, keep, notes) {
  const name = typeof keep.bias_preset_selected === 'string' && keep.bias_preset_selected ? keep.bias_preset_selected : 'MORS';
  const lists = isObj(keep.bias_presets) ? structuredClone(keep.bias_presets) : {};
  const old = Array.isArray(lists[name]) ? lists[name] : [];
  const same = (a, b) => a.length === b.length && a.every((e, i) => e.text === b[i].text && e.value === b[i].value);
  if (!same(old.filter(portableBias), bias)) {
    const ids = new Map(old.filter(portableBias).map((e) => [e.text, e.id]));
    lists[name] = [
      ...bias.map((e) => ({ ...(ids.has(e.text) && ids.get(e.text) ? { id: ids.get(e.text) } : {}), text: e.text, value: e.value })),
      ...old.filter((e) => isObj(e) && !portableBias(e)),
    ];
  }
  for (const e of bias) notes.add('bias_separate', `"${e.text}" ${e.value > 0 ? '+' : ''}${e.value}`);
  return { bias_preset_selected: name, bias_presets: lists };
}
