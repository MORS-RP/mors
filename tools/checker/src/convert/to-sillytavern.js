// SPDX-License-Identifier: Apache-2.0
// MORS Preset 0.1 -> a SillyTavern chat completion preset, "baked": the reader's answers are fixed, templates are
// evaluated with them, and what depends on the chat becomes SillyTavern's own macros ({{char}}, {{description}},
// {{random::…}}). The result runs in a stock SillyTavern (its default macro engine), at state level S0.
// Block switches stay switches. What SillyTavern can't express is listed in plain words.
import { isObj, arr } from '../common.js';
import { makeCollector } from './notes.js';
import { parseTemplate, render } from '../template.js';
import { evaluate, parseExpr, truthy, text, UNKNOWN } from '../expr.js';
import { optionValues } from '../runs.js';

export const BAKE_NOTES = {
  baked: { kind: 'info', text: 'Your answers to the preset\'s questions are built in. To change one, export again with other answers.' },
  switches_live: { kind: 'info', text: 'Block switches stay switches in SillyTavern, on or off as you chose.' },
  assumed_condition: {
    kind: 'changed',
    text: 'These conditions depend on the chat (its length, the generation type, the card), which a SillyTavern preset can\'t test. The export decided them as for an ongoing one-on-one chat with a normal reply.',
  },
  runtime_value: { kind: 'lost', text: 'These values depend on the chat in a way SillyTavern\'s macros can\'t express, so they are left empty.' },
  chat_state: {
    kind: 'lost',
    text: 'SillyTavern presets have no chat state that follows swipes, so the preset runs without it (state level S0): chat variables keep their starting values, and captures don\'t run.',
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
  captures_lost: { kind: 'lost', text: 'Captures (state read from the model\'s replies) don\'t exist in SillyTavern presets and are left out.' },
  transform_state: { kind: 'changed', text: 'These transforms depend on chat state; they are kept and always run.' },
  transform_effects: { kind: 'changed', text: 'SillyTavern can\'t change the stored text and the display with one script; the stored change was kept.' },
  macro_lookalike: { kind: 'info', text: 'This text contains {{…}} or <% … %> that SillyTavern, or one of its extensions, may read as its own macro or code.' },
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
  const notes = makeCollector(BAKE_NOTES);
  const nativeKey = Object.keys(isObj(doc.native) ? doc.native : {}).find((k) => k.startsWith('sillytavern@'));
  const native = nativeKey ? doc.native[nativeKey] : null;
  const opt = optionValues(doc, selection);
  const options = new Map(arr(doc.options).filter(isObj).map((o) => [o.id, o]));
  const blocks = arr(doc.blocks).filter(isObj);
  if (options.size) notes.add('baked');

  // roots: known values, and the chat-dependent ones (UNKNOWN), with stand-ins for deciding conditions
  const chatDefaults = {};
  const turn = {};
  for (const v of arr(doc.variables).filter(isObj)) {
    if (v.scope === 'chat') chatDefaults[v.name] = v.default ?? null;
    if (v.scope === 'turn') turn[v.name] = v.default ?? null;
  }
  if (Object.keys(chatDefaults).length || arr(doc.captures).length) notes.add('chat_state');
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
    opt: optP, chat: chatDefaults, turn: turnP, global: UNKNOWN, char: UNKNOWN, user: UNKNOWN,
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

  // render a template for SillyTavern; `emitted` holds the macros the export wrote itself
  const emitted = new Set(['{{match}}']);
  const emit = (m) => { emitted.add(m); return m; };
  const bake = (src, label, sourceMacro, { transform = false, quiet = false } = {}) => {
    let tree;
    try { tree = parseTemplate(src); } catch { return src; }
    // an expression as SillyTavern text: known parts evaluated, chat parts as its macros; null when impossible
    const toSt = (e, scope, src = '') => {
      const p = pathOf(e);
      if (p === 'source' && sourceMacro !== undefined) return sourceMacro;
      const whole = EXPR_MACROS.get(JSON.stringify(e));
      if (whole) return emit(whole);
      if (p && !(p.split('.')[0] in scope) && ST_MACROS[p]) return emit(ST_MACROS[p]);
      if (p && p.startsWith('global.') && p.split('.').length === 2) return emit(`{{getglobalvar::${p.slice(7)}}}`);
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
          const total = w.reduce((a, b) => (a === null || b === null ? null : a + b), 0);
          if (vals && list(vals) && vals.length === w.length && total && total <= 100) pickList = vals.flatMap((v, k) => Array(w[k]).fill(v));
        }
        if (pickList) return pickList.length === 1 || new Set(pickList).size === 1 ? pickList[0] : emit(`{{${e.f === 'pick' ? 'pick' : 'random'}::${pickList.join('::')}}}`);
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
      const v = evalKnown(e, scope);
      if (v !== UNKNOWN) return text(v);
      if (e.op === '~') { const l = toSt(e.l, scope, src); const r = l === null ? null : toSt(e.r, scope, src); return r === null ? null : l + r; }
      if (e.op === '?:') return toSt(decide(e.c, src, label, { scope, quiet }) ? e.a : e.b, scope, src);
      return null;
    };
    const hooks = {
      output: (n, scope) => {
        const out = toSt(n.expr, scope, n.src);
        if (out === null) { if (!quiet) addNote('runtime_value', `${label}: {{ ${n.src} }}`); return ''; }
        return out;
      },
      condition: (b, scope) => decide(b.expr, b.src, label, { scope, quiet }),
      iterate: (n, scope) => {
        const v = evalKnown(n.expr, scope);
        if (v === UNKNOWN) { if (!quiet) addNote('runtime_value', `${label}: {{#each … in ${n.src}}}`); return null; }
        return Array.isArray(v) ? v : v && typeof v === 'object' ? Object.keys(v).sort().map((k) => v[k]) : null;
      },
      value: (n, scope) => evalKnown(n.expr, scope),
      assign: (target, value) => {
        const [root, name] = target.split('.');
        if (root === 'turn' && name) turn[name] = value;
      },
    };
    const out = render(tree, hooks);
    if (!quiet) for (const m of out.matchAll(/\{\{[\s\S]*?\}\}|<%[\s\S]*?%>/g)) if (!emitted.has(m[0]) && !(sourceMacro && m[0] === sourceMacro)) addNote('macro_lookalike', `${label}: ${m[0]}`);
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
  for (const b of blocks) {
    if (typeof b.when !== 'string' || followsOf(b) || groupOnly(b)) { runs.set(b.id, true); continue; }
    let ok;
    reads = new Set();
    try { ok = decide(b.when, b.when, b.title ?? b.id, { prefill: /\bmodel\.prefill\b/.test(b.when), block: true }); } catch { ok = false; }
    if (switchDeps(b, reads)) notes.add('switch_baked', b.title ?? b.id);
    reads = null;
    runs.set(b.id, ok);
  }
  // the text right before the chat history is SillyTavern's "new chat" text, with a variant for group chats
  const hIndex = blocks.findIndex((b) => b.source?.from === 'history');
  const chatStart = hIndex > 0 && (() => {
    const b = blocks[hIndex - 1];
    const plain = !b.source && !isObj(b.toggle) && !followsOf(b) && b.on === undefined && b.when === undefined && typeof b.content === 'string'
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
        return /^\{\{[a-z]+\}\}$/.test(out) ? out : `(?:${LETTERS(out)})`;
      });
    }
    let replace = typeof t.replace === 'string' ? t.replace : '';
    replace = replace.replace(/\$\$|\$&|\{\{\s*match\s*\}\}/g, (m) => (m === '$$' ? '$' : '{{match}}'));
    if (replace.includes('{{') && /\{\{(?!match\}\})/.test(replace)) {
      replace = replace.replace(/\{\{(?!match\}\})([\s\S]*?)\}\}/g, (m, inner) => {
        const h = inner.replace(/^~|~$/g, '').trim();
        if (/^(char|user)$/i.test(h)) return `{{${h.toLowerCase()}}}`;
        if (h.startsWith('//')) return '';
        return bake(`{{ ${h} }}`, label, undefined, { transform: true });
      });
    }
    const flags = t.flags === undefined ? 'g' : t.flags;
    scripts.push({
      id: `mors-${t.id}`, scriptName: label, findRegex: `/${find.replace(/(^|[^\\])\//g, '$1\\/')}/${flags}`, replaceString: replace,
      trimStrings: arr(t.trim), placement, disabled: t.enabled === false,
      markdownOnly: !stored && effects.includes('display'), promptOnly: !stored && effects.includes('prompt'),
      runOnEdit: t.on_edit !== false, substituteRegex: substitute,
      minDepth: t.depth?.min ?? null, maxDepth: t.depth?.max ?? null,
    });
  }
  if (arr(doc.captures).length) notes.add('captures_lost');

  // ---- samplers, budget, settings kept from SillyTavern
  const s = isObj(doc.sampling) ? doc.sampling : {};
  for (const k of ['temperature', 'top_p', 'top_k', 'top_a', 'min_p', 'frequency_penalty', 'presence_penalty', 'repetition_penalty']) if (typeof s[k] === 'number') settings[k] = s[k];
  if (s.reasoning_effort) settings.reasoning_effort = s.reasoning_effort;
  if (Array.isArray(s.stop)) settings.stop = s.stop;
  if (Number.isInteger(doc.budget?.reply_tokens)) settings.openai_max_tokens = doc.budget.reply_tokens;
  if (Number.isInteger(doc.budget?.context_tokens)) settings.openai_max_context = doc.budget.context_tokens;
  const keep = isObj(native?.settings) ? native.settings : {};
  for (const [k, v] of Object.entries(keep)) if (!(k in settings) && !(k === 'names_behavior' && namesSet)) settings[k] = v;
  if (!('names_behavior' in settings)) settings.names_behavior = 0;
  if (!('continue_prefill' in settings)) settings.continue_prefill = false;

  const file = {
    ...settings,
    prompts,
    prompt_order: [{ character_id: 100001, order: orderList }],
    ...(scripts.length || isObj(native?.extensions) ? { extensions: { ...(isObj(native?.extensions) ? native.extensions : {}), ...(scripts.length ? { regex_scripts: scripts } : {}) } } : {}),
  };
  return { file, notes: notes.list(), selection: opt };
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
