// SPDX-License-Identifier: Apache-2.0
// SillyTavern chat completion preset -> MORS Preset 0.1.
//
// Read from SillyTavern 1.20.1: PromptManager (prompt_order, getPromptCollection: prompts are evaluated in list
// order, enabled ones only, filtered by injection_trigger), openai.js (preparePromptsForChatCompletion and
// populateChatCompletion: markers, formats, new-chat and nudge prompts, depth injections ordered by
// injection_order ascending, prefill), extensions/regex/engine.js (regex scripts) and both macro engines.
//
// The result keeps every switch SillyTavern shows (one block toggle per prompt). Turning switches that mean
// "pick one" into one MORS choice needs the author's intent; the converter does not guess it.
import { isObj, arr, CONNECTION_NAMES, placeholdersIn } from '../common.js';
import { makeCollector } from './notes.js';
import { parse, variableEvents, translator, toId } from './st-macros.js';
import { compileError, portableProblems, backtrackingFeatures } from '../regex.js';

export const ST_PRESET_VERSION = '1.20.1';
const NATIVE_KEY = `sillytavern@${ST_PRESET_VERSION}`;
const GEN_TYPES = ['normal', 'continue', 'regenerate', 'swipe', 'impersonate', 'quiet'];
const ROLES = new Set(['system', 'user', 'assistant']);

const KNOWN_IDS = {
  main: 'main', nsfw: 'nsfw', jailbreak: 'jailbreak', enhanceDefinitions: 'enhance_definitions',
  charDescription: 'char_description', charPersonality: 'char_personality', scenario: 'scenario',
  personaDescription: 'persona_description', worldInfoBefore: 'lore_before', worldInfoAfter: 'lore_after',
  dialogueExamples: 'examples', chatHistory: 'history',
};

export const PRESET_NOTES = {
  toggles: {
    kind: 'info',
    text: 'Every prompt you can switch on and off in SillyTavern became a block with its own switch, on or off as in the preset, the placeholders for lore, examples and chat history included; text SillyTavern adds with a placeholder (the new-chat line, lore around the examples) follows that placeholder\'s switch. Switches that mean "pick one of these" are still separate switches: only you know which belong together. The MORS tools can suggest groups for you to confirm (mors-choices, or the instructions for AI agents).',
  },
  headers: {
    kind: 'info',
    text: 'These empty prompts look like section headers, so they became groups that organise the blocks below them, down to the next header, as SillyTavern\'s list shows them. Groups change nothing in the prompt.',
  },
  turn_vars: {
    kind: 'changed',
    text: 'These variables are set before they are read on every turn, so they became turn variables that start empty each turn. In SillyTavern they kept their old value between turns, which only shows if the prompt that sets them is switched off.',
  },
  chat_vars: {
    kind: 'info',
    text: 'These variables keep their value from turn to turn, as in SillyTavern (they are read before they are set, counted up, or set conditionally). In MORS they are chat state, which apps keep correct across swipes and edits; apps without chat state (S0) read them as their starting values, which are empty.',
  },
  global_vars: {
    kind: 'lost',
    text: 'These global variables are written by the preset. MORS presets can read global values but not write them, so the writes stay as literal text.',
  },
  if_truthiness: {
    kind: 'info',
    text: 'Conditions: SillyTavern also treats the text "off" as false; MORS treats empty text, 0 and false as false.',
  },
  constant_condition: {
    kind: 'changed',
    text: 'These conditions are plain text: SillyTavern does not compare anything in them, so they are always true. They were probably written for another app. The MORS preset keeps them always true; rewrite them as MORS options to make them work.',
  },
  unknown_macro: {
    kind: 'lost',
    text: 'These macros have no MORS equivalent, so they stay as literal text and the model sees them as written. Some come from SillyTavern extensions. Find out what each one inserts in your app before you rely on the blocks listed with it.',
  },
  card_prompts: {
    kind: 'info',
    text: 'These macros read the card\'s own system prompt or post-history instructions, as in SillyTavern; apps leave them empty when the user has turned card prompts off. An {{original}} inside those card fields stays as written here.',
  },
  approximate_macro: {
    kind: 'changed',
    text: 'These macros give slightly different text in MORS: {{time}} and {{date}} use 24-hour time and YYYY-MM-DD dates rather than your computer\'s format, and {{notChar}} may list the names in another order.',
  },
  dynamic_name: {
    kind: 'changed',
    text: 'These variable names are built from other values. MORS names its variables in advance, so each one reads (or writes) whichever of the variables it can name, chosen by those values.',
  },
  var_exists: {
    kind: 'changed',
    text: 'SillyTavern\'s ?? and ??= check whether a variable was ever set. MORS variables always exist, so these check for empty text instead.',
  },
  continue_nudge_kept: {
    kind: 'info',
    text: 'The continue nudge is not sent while "continue prefill" is on, so it is not a block. It is kept for the way back to SillyTavern, where it works again if you turn continue prefill off.',
  },
  pick_key: {
    kind: 'info',
    text: '{{pick}} keeps its choice for the whole chat in both apps. In MORS that needs chat state (the State profile); apps without it pick again on every turn.',
  },
  whitespace: {
    kind: 'info',
    text: 'Whitespace around some tags may differ slightly: MORS removes lines that hold only tags.',
  },
  outlet_split: {
    kind: 'changed',
    text: 'Text around an outlet ({{outlet::…}}) became separate blocks, so it reaches the model as separate messages (apps may join messages of the same role).',
  },
  persona_position: {
    kind: 'info',
    text: 'SillyTavern sends the persona description here only when the persona\'s position is "In Story String / Prompt Manager". The MORS preset always places it.',
  },
  authors_note: {
    kind: 'info',
    text: 'SillyTavern places the Author\'s Note by its own per-chat settings. The MORS preset places it 4 messages from the end, SillyTavern\'s default; move the "Author\'s Note" block if you use another depth.',
  },
  prefill: {
    kind: 'info',
    text: 'The prefill (start of the reply) is sent only to models that accept one; in SillyTavern that meant Claude.',
  },
  bias_native: {
    kind: 'info',
    text: 'These logit bias entries are token numbers or go past -100…100. They only fit one model\'s tokenizer, so they are kept for the way back but other apps won\'t use them.',
  },
  send_if_empty: {
    kind: 'lost',
    text: '"Send if empty" (a stand-in user message when the last message is the character\'s) has no MORS equivalent yet.',
  },
  extension_placeholders: {
    kind: 'lost',
    text: 'These prompts contain [[…]] slots that a SillyTavern extension fills in while you chat. The MORS file keeps them as written, so another app (or SillyTavern without that extension) sends them to the model as plain text. Write that text into the preset, as blocks and options, to make it travel.',
  },
  extension_prompts: {
    kind: 'info',
    text: 'Text from SillyTavern extensions (Summarize, Vector Storage, and others) is not part of a preset. In MORS such text comes through channels; add a channel block if you rely on one.',
  },
  connection_dropped: {
    kind: 'info',
    text: 'Connection settings (proxy, endpoint, model choice, custom headers) were left out: MORS files never carry them.',
  },
  native_kept: {
    kind: 'info',
    text: 'Settings MORS has no field for yet are kept in the file for the way back; apps that understand them can read them there.',
  },
  budget_hints: {
    kind: 'info',
    text: 'The context size and the maximum reply length became hints in the preset\'s budget. The app\'s own limits still win.',
  },
  neutral_samplers: {
    kind: 'info',
    text: 'Samplers set to their "off" value (top K 0, min P 0, penalties 0, repetition penalty 1, top P 1) were left out, so the preset doesn\'t switch them on by accident in apps that read 0 differently.',
  },
  other_orders: {
    kind: 'info',
    text: 'The preset has more than one prompt list. The one SillyTavern uses for every character (100001, or the longest when that is missing) was converted; the others are kept for the way back. SillyTavern\'s stock default list is 100000.',
  },
  unused_prompts: {
    kind: 'info',
    text: 'These prompts are in the preset but not in its prompt list, so SillyTavern never sends them. They are kept for the way back, not converted.',
  },
  missing_prompt: {
    kind: 'lost',
    text: 'The prompt list switches these prompts on, but the preset doesn\'t contain them, so they are missing from the converted preset too. Export the preset again from the app if you need them.',
  },
  missing_prompt_off: {
    kind: 'info',
    text: 'The prompt list names these prompts, but the preset doesn\'t contain them. They are switched off, so the prompt you send is not affected; export the preset again if you want them back.',
  },
  unknown_marker: {
    kind: 'lost',
    text: 'These placeholders are filled by the app the preset was made for (or by an extension) in a way the converter does not know, so they are left out.',
  },
  separator_macros: {
    kind: 'changed',
    text: 'The example separator contains macros. MORS separators are plain text, so the macros stay as written.',
  },
  vertep_studio: {
    kind: 'info',
    text: 'The file also carries Vertep studio data (options and groups). It is kept for the way back; converting it to MORS options is coming later.',
  },
  regex_mentioned: {
    kind: 'lost',
    text: 'The preset\'s own text mentions regex scripts, but the file contains none. If the preset relies on a separate regex pack, convert it together with the preset (export it from SillyTavern\'s Regex extension).',
  },
  no_regex: {
    kind: 'info',
    text: 'This preset carries no regex scripts. SillyTavern saves only the regex scripts bound to a preset in its file; global and character-scoped scripts stay in SillyTavern. If you use any with this preset, export them from the Regex extension and convert them together (mors-convert PRESET --regex FILE, or drop both files on the checker).',
  },
  regex_added: {
    kind: 'info',
    text: 'Regex scripts from a separate file were converted together with the preset.',
  },
  regex_converted: {
    kind: 'info',
    text: 'The preset\'s regex scripts became transforms. The checker below says which of them may be refused by stricter apps.',
  },
  depth_joined: {
    kind: 'info',
    text: 'SillyTavern joins prompts placed at the same depth with the same role (and order) into one message. In MORS each stays its own message; apps may join them when they send the prompt.',
  },
  regex_slash: {
    kind: 'lost',
    text: 'These regex scripts only run on slash commands, which MORS does not have.',
  },
  regex_bad_flags: {
    kind: 'lost',
    text: 'These regex scripts use flags MORS does not allow (only g, i, m, s and u); the others were dropped.',
  },
  regex_unreadable: {
    kind: 'lost',
    text: 'SillyTavern could not read the find pattern of these scripts either, so they never ran. They are switched off.',
  },
  regex_raw_macros: {
    kind: 'changed',
    text: 'These scripts put macro values into the pattern as regex syntax ("Substitute: raw"). MORS always inserts values as literal text.',
  },
  regex_capture: {
    kind: 'info',
    text: 'These regex scripts set chat variables from the model\'s replies (trackers), so they became MORS captures. Apps with chat state keep those values right across swipes and edits.',
  },
  regex_trim_groups: {
    kind: 'changed',
    text: 'SillyTavern removes the trim strings from capture groups ($1, $2…) too; MORS removes them from the whole match only.',
  },
  regex_lore_stored: {
    kind: 'info',
    text: 'These scripts are set for world info without "prompt only", so SillyTavern never ran them on lore. That input was left out.',
  },
};

const notesCollector = () => makeCollector(PRESET_NOTES);

// Connection settings: endpoints, keys, proxies, provider and model choice, and the custom endpoint's headers and body.
// (custom_prompt_post_processing is a prompt setting, not a connection one.)
const CONNECTION_KEY = /(proxy|_url$|^url$|^api_url|endpoint|api_?key|password|secret|access_token|_model$|^model$|^chat_completion_source$|^custom_(url|model|include|exclude))/i;

/** Copy a value without connection data, at any depth. */
function scrub(value, dropped) {
  if (Array.isArray(value)) return value.map((v) => scrub(v, dropped));
  if (!isObj(value)) return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (CONNECTION_NAMES.has(k) || CONNECTION_KEY.test(k)) { dropped.add(k); continue; }
    out[k] = scrub(v, dropped);
  }
  return out;
}

const SAMPLERS = ['temperature', 'top_p', 'top_k', 'top_a', 'min_p', 'frequency_penalty', 'presence_penalty', 'repetition_penalty'];
const CONSUMED = new Set(['openai_max_tokens', 'openai_max_context', 'prompts', 'prompt_order', 'extensions', 'wi_format', 'scenario_format', 'personality_format',
  'new_chat_prompt', 'new_group_chat_prompt', 'new_example_chat_prompt', 'continue_nudge_prompt', 'group_nudge_prompt',
  'impersonation_prompt', 'assistant_prefill', 'assistant_impersonation', 'continue_prefill', 'names_behavior',
  'send_if_empty', 'studio', 'reasoning_effort', 'stop', ...SAMPLERS]);
const TOKEN_IDS = /^\s*\[[\d\s,]*\]\s*$/;

/**
 * A SillyTavern regex script that only sets chat variables from what it matches in the model's replies, as a MORS
 * capture; null when it does anything else (other text in the replacement, trimmed groups, macros in the pattern, a
 * pattern outside the portable profile).
 */
function asCapture(s, { placements, vars, str }) {
  if (!(placements.includes(2) || placements.includes(0)) || s.markdownOnly || s.promptOnly || s.disabled) return null;
  if (arr(s.trimStrings).some((x) => typeof x === 'string' && x) || (Number(s.substituteRegex) || 0) !== 0) return null;
  const found = readFind(s.findRegex);
  if (!found || /[^gimsu]/.test(found.flags)) return null;
  const flags = [...new Set(found.flags.replace(/g/g, ''))].join('');
  if (compileError(found.pattern, flags) || portableProblems(found.pattern).length || backtrackingFeatures(found.pattern).length) return null;
  let rest = str(s.replaceString);
  let keep = false;
  const k = /^\s*(\{\{match\}\}|\$0)/i.exec(rest) ?? /(\{\{match\}\}|\$0)\s*$/i.exec(rest);
  if (k) { keep = true; rest = rest.slice(0, k.index) + rest.slice(k.index + k[0].length); }
  const nodes = parse(rest).filter((n) => !(n.type === 'text' && !n.text.trim()));
  if (!nodes.length) return null;
  const ops = [];
  for (const n of nodes) {
    if (n.type !== 'macro' || n.name !== 'setvar' || n.args[0]?.some((x) => x.type !== 'text')) return null;
    const value = n.content ?? n.args[1];
    if (!value || value.some((x) => x.type !== 'text') || (!n.content && n.args.length !== 2)) return null;
    const v = vars.get(value && n.args[0].map((x) => x.text).join('').trim());
    if (!v || v.scope !== 'chat') return null;
    // SillyTavern's $1, $<name> and {{match}}; any other "$" is a dollar sign ("$$" in a capture template)
    const text = value.map((x) => x.text).join('').replace(/\{\{match\}\}/gi, '$0').replace(/\$(?!\d|<)/g, '$$$$');
    ops.push({ op: 'set', var: `chat.${v.id}`, value: text });
  }
  return { id: '', pattern: found.pattern, ...(flags ? { flags } : {}), ops, ...(keep ? { strip: false } : {}) };
}

/** SillyTavern's regexFromString: "/pattern/flags", or a bare pattern without flags. */
function readFind(input) {
  if (typeof input !== 'string' || !input) return null;
  const m = input.match(/^\/([\s\S]+)\/([a-z]*)$/);
  const pattern = m ? m[1] : input;
  const flags = m ? m[2] : '';
  try { new RegExp(pattern, flags); } catch { return null; }
  return { pattern, flags };
}

/**
 * @param {object} input a SillyTavern chat completion preset
 * @param {{name?: string}} [opts]
 */
export function stPresetToMors(source, { name, regex = [] } = {}) {
  const notes = notesCollector();
  // regex scripts exported separately (SillyTavern's Regex extension) are converted with the preset
  const extra = regex.flatMap((r) => (Array.isArray(r) ? r : isObj(r) && Array.isArray(r.regex_scripts) ? r.regex_scripts : isObj(r) && r.findRegex ? [r] : []));
  const input = extra.length
    ? { ...source, extensions: { ...(isObj(source.extensions) ? source.extensions : {}), regex_scripts: [...arr(source.extensions?.regex_scripts), ...extra] } }
    : source;
  if (extra.length) notes.add('regex_added', `${extra.length} script${extra.length === 1 ? '' : 's'}`);
  else if (!arr(source.extensions?.regex_scripts).length) notes.add('no_regex');
  const prompts = new Map(arr(input.prompts).filter(isObj).map((p) => [p.identifier, p]));
  const orders = arr(input.prompt_order).filter((o) => isObj(o) && Array.isArray(o.order));
  const order = orders.find((o) => String(o.character_id) === '100001') ?? orders.reduce((a, b) => (!a || b.order.length > a.order.length ? b : a), null);
  const otherOrders = orders.filter((o) => o !== order);
  if (otherOrders.length) {
    notes.add('other_orders', `converted: ${order.character_id} (${order.order.length} prompts)`);
    for (const o of otherOrders) notes.add('other_orders', `kept: ${o.character_id} (${o.order.length} prompts)`);
  }
  const list = order
    ? order.order.filter((e) => isObj(e) && typeof e.identifier === 'string')
    : arr(input.prompts).filter(isObj).map((p) => ({ identifier: p.identifier, enabled: p.enabled !== false }));
  const listed = new Set(list.map((e) => e.identifier));
  const unused = [...prompts.values()].filter((p) => !listed.has(p.identifier));
  unused.forEach((p) => notes.add('unused_prompts', p.name || p.identifier));
  for (const e of list) {
    const p = prompts.get(e.identifier);
    const found = p ? placeholdersIn(p.content) : [];
    if (found.length) notes.add('extension_placeholders', `${p.name || p.identifier}: ${found.join(', ')}`);
  }
  const str = (v) => (typeof v === 'string' ? v : '');
  const continuePrefill = input.continue_prefill === true;

  // ---- pass 1: variables, in SillyTavern's evaluation order
  const texts = [];
  const hasMarker = (id) => list.some((e) => e.identifier === id);
  if (hasMarker('scenario')) texts.push([str(input.scenario_format), false]);
  if (hasMarker('charPersonality')) texts.push([str(input.personality_format), false]);
  texts.push([str(input.group_nudge_prompt), true], [str(input.impersonation_prompt), true]);
  for (const e of list) {
    const p = prompts.get(e.identifier);
    if (p && !p.marker) texts.push([str(p.content), e.enabled === false || arr(p.injection_trigger).length > 0]);
  }
  texts.push([str(input.new_chat_prompt), false], [str(input.new_group_chat_prompt), true], [str(input.continue_nudge_prompt), true],
    [str(input.assistant_prefill), true], [str(input.assistant_impersonation), true]);
  const scripts = arr(input.extensions?.regex_scripts).filter(isObj);
  if (!scripts.length && [...prompts.values()].some((p) => /\bregex\b/i.test(str(p.content)))) notes.add('regex_mentioned');
  for (const s of scripts) texts.push([str(s.replaceString), true], [str(s.findRegex), true]);
  const seen = new Map();
  const globalNames = new Set();
  const parsed = texts.filter(([text]) => text.includes('{{')).map(([text, cond]) => [parse(text), cond]);
  // plain variable names first, so that names built from other macros ("ft_{{getvar::turn}}") can be resolved
  const plainNames = new Set();
  for (const [nodes] of parsed) variableEvents(nodes, (v) => plainNames.add(v));
  for (const [nodes, cond] of parsed) {
    variableEvents(nodes, (v, kind, conditional) => {
      const info = seen.get(v) ?? { first: kind, firstConditional: conditional || cond, acc: false };
      if (kind === 'acc') info.acc = true;
      seen.set(v, info);
    }, false, [...plainNames]);
    collectGlobals(nodes, globalNames);
  }
  const usedVarIds = new Set();
  const vars = new Map();
  const variables = [];
  for (const [v, info] of seen) {
    // A variable that every turn sets before anything reads it starts over each turn, even if it is added to later.
    const scope = info.first === 'write' && !info.firstConditional ? 'turn' : 'chat';
    const id = toId(v, usedVarIds, 'var');
    vars.set(v, { scope, id });
    variables.push({ name: id, scope, type: 'any', default: '', ...(id !== v ? { description: `SillyTavern variable "${v}"` } : {}) });
    notes.add(scope === 'turn' ? 'turn_vars' : 'chat_vars', v);
  }
  const globals = new Map();
  for (const g of globalNames) {
    const id = toId(g, usedVarIds, 'global');
    globals.set(g, id);
    variables.push({ name: id, scope: 'global', ...(id !== g ? { description: `SillyTavern global variable "${g}"` } : {}) });
  }

  // ---- pass 2: blocks
  const usedIds = new Set(Object.values(KNOWN_IDS));
  const picks = { n: 0 };
  const note = (code, detail) => notes.add(code, detail);
  // where each macro left literal sits (block id per macro), reported with the note
  const literalAt = new Map();
  const noteAt = (key) => (code, detail) => {
    note(code, detail);
    if (code !== 'unknown_macro') return;
    if (!literalAt.has(detail)) literalAt.set(detail, []);
    if (!literalAt.get(detail).includes(key)) literalAt.get(detail).push(key);
  };
  const T = (text, key, mode = 'template') => translator({ vars, globals, key, mode, note: noteAt(key), picks }).template(parse(text));
  const blocks = [];
  const groups = [];
  const nativePrompts = [];
  let newChatBlock = null;
  let currentGroup;
  const idFor = (p) => KNOWN_IDS[p.identifier] ?? toId(p.name || p.identifier, usedIds, 'prompt');
  const placementOf = (p) => {
    if (p.injection_position !== 1) return undefined;
    const depth = Number.isInteger(p.injection_depth) && p.injection_depth >= 0 ? p.injection_depth : 4;
    const ord = typeof p.injection_order === 'number' ? p.injection_order : 100;
    return { position: 'depth', depth, ...(ord !== 100 ? { order: ord } : {}) };
  };
  const common = (p, e, b) => {
    if (p.role && ROLES.has(p.role) && p.role !== 'system') b.role = p.role;
    const pl = placementOf(p);
    if (pl) b.placement = pl;
    const on = arr(p.injection_trigger).filter((t) => GEN_TYPES.includes(t));
    if (on.length) b.on = [...new Set(on)];
    if (currentGroup) b.group = currentGroup;
    return b;
  };
  const marker = (id, title, source, extra = {}) => ({ id, title, source, ...extra });

  for (const e of list) {
    const p = prompts.get(e.identifier);
    if (!p) { notes.add(e.enabled === false ? 'missing_prompt_off' : 'missing_prompt', e.identifier); continue; }
    const enabled = e.enabled !== false;
    const title = p.name || e.identifier;
    // SillyTavern gives these four their own text even when a preset marks them as markers
    const plainKnown = ['main', 'nsfw', 'jailbreak', 'enhanceDefinitions'].includes(p.identifier);
    if (plainKnown && !str(p.content).trim() && p.identifier !== 'main' && p.identifier !== 'jailbreak') {
      nativePrompts.push({ identifier: p.identifier, name: p.name, enabled, empty: true });
      continue;
    }
    if (p.marker && !plainKnown) {
      // a placeholder belongs to the section above it (a section runs to the next header) and keeps its switch;
      // text SillyTavern adds with it follows that switch
      const id = KNOWN_IDS[p.identifier] ?? toId(p.identifier, usedIds, 'marker');
      nativePrompts.push({ block: id, identifier: p.identifier, name: p.name, marker: true });
      const toggle = { toggle: { default: enabled } };
      const follows = { when: `opt.${id}` };
      const add = (b, sw = toggle) => blocks.push(common(p, e, { ...b, ...sw }));
      switch (p.identifier) {
        case 'worldInfoBefore':
        case 'worldInfoAfter': {
          const anchor = p.identifier === 'worldInfoBefore' ? 'before_character' : 'after_character';
          const fmt = str(input.wi_format);
          const b = marker(id, title, { from: 'lore', anchor });
          if (fmt && fmt !== '{0}' && fmt.includes('{0}')) b.content = T(fmt.replace('{0}', ''), id).replace('', '{{ source }}');
          add(b);
          break;
        }
        case 'charDescription': add(marker(id, title, { from: 'card.description' })); break;
        case 'charPersonality':
        case 'scenario': {
          const field = p.identifier === 'scenario' ? 'scenario' : 'personality';
          const fmt = str(input[`${field}_format`]);
          const b = marker(id, title, { from: `card.${field}` });
          if (fmt && fmt.trim().toLowerCase() !== `{{${field}}}`) b.content = T(fmt, id);
          add(b);
          break;
        }
        case 'personaDescription':
          add(marker(id, title, { from: 'persona.description' }));
          notes.add('persona_position');
          break;
        case 'dialogueExamples': {
          const sep = str(input.new_example_chat_prompt);
          if (sep.includes('{{')) notes.add('separator_macros');
          const names = namesOf(input.names_behavior);
          add(marker(toId('lore_before_examples', usedIds), 'Lore before examples', { from: 'lore', anchor: 'before_examples' }), follows);
          add(marker(id, title, { from: 'examples', ...(sep ? { separator: sep } : {}), ...(names ? { names } : {}) }));
          add(marker(toId('lore_after_examples', usedIds), 'Lore after examples', { from: 'lore', anchor: 'after_examples' }), follows);
          break;
        }
        case 'chatHistory': {
          const nc = str(input.new_chat_prompt);
          const ngc = str(input.new_group_chat_prompt);
          if (nc || ngc) {
            const content = nc === ngc ? T(nc, 'new_chat')
              : `{{#if gen.group}}${T(ngc, 'new_chat')}${nc ? `{{#else}}${T(nc, 'new_chat')}` : ''}{{/if}}`;
            newChatBlock = toId('new_chat', usedIds);
            blocks.push({ id: newChatBlock, title: 'New chat', content, ...follows });
          }
          const names = namesOf(input.names_behavior);
          blocks.push({ id, title, source: { from: 'history', ...(names ? { names } : {}) }, ...toggle, ...(currentGroup ? { group: currentGroup } : {}) });
          if (str(input.group_nudge_prompt)) {
            blocks.push({ id: toId('group_nudge', usedIds), title: 'Group nudge', content: T(str(input.group_nudge_prompt), 'group_nudge'),
              when: 'gen.group', on: ['normal', 'continue', 'regenerate', 'swipe', 'quiet'] });
          }
          blocks.push({ id: toId('authors_note', usedIds), title: 'Author\'s Note', source: { from: 'author_note' }, placement: { position: 'depth', depth: 4 } });
          notes.add('authors_note');
          if (str(input.send_if_empty)) notes.add('send_if_empty');
          break;
        }
        default:
          notes.add('unknown_marker', p.name || p.identifier);
      }
      continue;
    }

    const content = str(p.content);
    const isOverride = p.identifier === 'main' || p.identifier === 'jailbreak';
    // a prompt that sends nothing (empty, or only comments and {{trim}}) works as a section header
    const comments = [...content.matchAll(/\{\{\s*\/\/([\s\S]*?)\}\}/g)].map((m) => m[1].trim()).filter(Boolean);
    const sendsNothing = !content.replace(/\{\{\s*\/\/[\s\S]*?\}\}|\{\{\s*trim\s*\}\}/gi, '').trim();
    // An empty prompt is a heading when its name looks like one: decorated (━━━, ===, 👇) or saying "pick"/"choose".
    // A plain empty prompt ("New Prompt") stays a block, switched as in the preset.
    const DECO = '[\\p{Extended_Pictographic}\\uFE0F━─═=—–_*#~|•◆▼▽↓⬇→]';
    const looksLikeHeading = new RegExp(`^\\s*${DECO}|${DECO}\\s*$|\\b(pick|choose|select)\\b`, 'iu').test(title);
    if (sendsNothing && !isOverride && looksLikeHeading) {
      const gid = toId(p.name || p.identifier, usedIds, 'group');
      groups.push({ id: gid, label: title, ...(comments.length ? { description: comments.join('\n\n') } : {}) });
      currentGroup = gid;
      notes.add('headers', title);
      nativePrompts.push({ group: gid, identifier: p.identifier, name: p.name, enabled });
      continue;
    }
    const id = idFor(p);
    nativePrompts.push({ block: id, identifier: p.identifier, name: p.name, ...(p.forbid_overrides ? { forbid_overrides: true } : {}) });
    const segments = splitOutlets(content);
    if (segments.length > 1) notes.add('outlet_split', title);
    segments.forEach((seg, k) => {
      const bid = k === 0 ? id : toId(`${id}_${k + 1}`, usedIds);
      const b = { id: bid, title: k === 0 ? title : `${title} (${k + 1})` };
      if (seg.outlet) b.source = { from: 'lore', anchor: 'named', outlet: seg.outlet };
      else b.content = T(seg.text, bid);
      if (k === 0 && isOverride && !p.forbid_overrides) b.override = p.identifier === 'main' ? 'card.system_prompt' : 'card.post_history';
      // split parts follow the first part's switch
      if (k === 0) b.toggle = { default: enabled }; else b.when = `opt.${id}`;
      blocks.push(common(p, e, b));
    });
  }
  if (blocks.some((b) => b.toggle)) notes.add('toggles');

  // generation-type prompts SillyTavern adds at the end
  if (!continuePrefill && str(input.continue_nudge_prompt)) {
    blocks.push({ id: toId('continue_nudge', usedIds), title: 'Continue nudge', content: T(str(input.continue_nudge_prompt), 'continue_nudge'), on: ['continue'] });
  } else if (str(input.continue_nudge_prompt)) notes.add('continue_nudge_kept');
  if (str(input.impersonation_prompt)) {
    blocks.push({ id: toId('impersonation', usedIds), title: 'Impersonation prompt', content: T(str(input.impersonation_prompt), 'impersonation'), on: ['impersonate'] });
  }
  if (str(input.assistant_prefill)) {
    blocks.push({ id: toId('prefill', usedIds), title: 'Prefill', role: 'assistant', content: T(str(input.assistant_prefill), 'prefill'),
      when: 'model.prefill', on: continuePrefill ? ['normal', 'regenerate', 'swipe'] : ['normal', 'continue', 'regenerate', 'swipe'] });
    notes.add('prefill');
  }
  if (str(input.assistant_impersonation)) {
    blocks.push({ id: toId('prefill_impersonation', usedIds), title: 'Impersonation prefill', role: 'assistant',
      content: T(str(input.assistant_impersonation), 'prefill_impersonation'), when: 'model.prefill', on: ['impersonate'] });
    notes.add('prefill');
  }
  notes.add('extension_prompts');

  // ---- regex scripts -> transforms (and captures)
  const transforms = [];
  const captures = [];
  const nativeRegex = [];
  for (const s of scripts) {
    const label = s.scriptName || s.id || 'regex script';
    const placements = arr(s.placement);
    const inputs = [];
    if (placements.includes(1)) inputs.push('user');
    if (placements.includes(2) || placements.includes(0)) inputs.push('assistant');
    if (placements.includes(6)) inputs.push('reasoning');
    if (placements.includes(5)) {
      if (s.promptOnly) inputs.push('lore'); else notes.add('regex_lore_stored', label);
    }
    if (!inputs.length) { if (placements.includes(3)) notes.add('regex_slash', label); continue; }
    // a tracker: a script on the model's replies whose replacement only sets chat variables from the match
    const cap = asCapture(s, { placements, vars, str });
    if (cap) {
      cap.id = toId(s.scriptName || 'capture', usedIds, 'capture');
      captures.push(cap);
      nativeRegex.push({ capture: cap.id, id: s.id, name: s.scriptName, placement: placements });
      notes.add('regex_capture', label);
      continue;
    }
    const effects = s.markdownOnly && s.promptOnly ? ['display', 'prompt'] : s.markdownOnly ? ['display'] : s.promptOnly ? ['prompt'] : ['stored'];
    const id = toId(s.scriptName || 'regex', usedIds, 'regex');
    const t = { id, name: label };
    if (typeof s.description === 'string' && s.description.trim()) t.description = s.description;
    const found = readFind(s.findRegex);
    let find = found ? found.pattern : str(s.findRegex) || '(?!)';
    let flags = found ? found.flags : 'g';
    if (!found) { notes.add('regex_unreadable', label); t.enabled = false; }
    if (/[^gimsu]/.test(flags)) { notes.add('regex_bad_flags', label); flags = flags.replace(/[^gimsu]/g, ''); }
    flags = [...new Set(flags)].join('');
    const sub = Number(s.substituteRegex) || 0;
    if (sub === 0) find = find.replace(/\{\{/g, '\\{\\{');
    else {
      if (sub === 1 && find.includes('{{')) notes.add('regex_raw_macros', label);
      find = T(find, id, 'transform');
    }
    t.find = find;
    if (flags !== 'g') t.flags = flags;
    // SillyTavern leaves $$ and $& as they are; in MORS they mean "$" and "the match", so escape them.
    let replace = str(s.replaceString).replace(/\$[$&]/g, (m) => (m === '$$' ? '$$$$' : '$$&'));
    if (replace.includes('{{')) replace = T(replace, id, 'transform');
    if (replace) t.replace = replace;
    const trim = arr(s.trimStrings).filter((x) => typeof x === 'string' && x.length);
    if (trim.length) {
      t.trim = trim;
      if (/\$(\d|<)/.test(str(s.replaceString))) notes.add('regex_trim_groups', label);
    }
    t.inputs = inputs;
    t.effects = effects;
    const depth = {};
    if (Number.isInteger(s.minDepth) && s.minDepth >= 0) depth.min = s.minDepth;
    if (Number.isInteger(s.maxDepth) && s.maxDepth >= 0) depth.max = s.maxDepth;
    if (Object.keys(depth).length && !effects.every((x) => x === 'stored')) t.depth = depth;
    if (effects.includes('stored') && s.runOnEdit === false) t.on_edit = false;
    if (s.disabled) t.enabled = false;
    transforms.push(t);
    nativeRegex.push({ transform: id, id: s.id, placement: placements });
  }
  if (transforms.length) notes.add('regex_converted', `${transforms.length} script${transforms.length === 1 ? '' : 's'}`);
  const atDepth = new Map();
  for (const b of blocks) {
    if (b.placement?.position !== 'depth') continue;
    const key = `${b.placement.depth}|${b.role ?? 'system'}|${b.placement.order ?? 100}`;
    if (!atDepth.has(key)) atDepth.set(key, []);
    atDepth.get(key).push(b.title ?? b.id);
  }
  for (const list of atDepth.values()) if (list.length > 1) list.forEach((t) => notes.add('depth_joined', t));

  // ---- sampling, native settings
  const sampling = {};
  const NEUTRAL = { top_p: 1, top_k: 0, top_a: 0, min_p: 0, frequency_penalty: 0, presence_penalty: 0, repetition_penalty: 1 };
  for (const k of SAMPLERS) {
    if (typeof input[k] !== 'number') continue;
    if (Object.hasOwn(NEUTRAL, k) && input[k] === NEUTRAL[k]) { notes.add('neutral_samplers', k); continue; }
    sampling[k] = input[k];
  }
  const budget = {};
  if (Number.isInteger(input.openai_max_tokens) && input.openai_max_tokens > 0) budget.reply_tokens = input.openai_max_tokens;
  if (Number.isInteger(input.openai_max_context) && input.openai_max_context > 0) budget.context_tokens = input.openai_max_context;
  if (Object.keys(budget).length) notes.add('budget_hints');
  // SillyTavern's "auto" is its default and says nothing, so it stays in native
  if (['min', 'low', 'medium', 'high', 'max'].includes(input.reasoning_effort)) sampling.reasoning_effort = input.reasoning_effort;
  // A SillyTavern preset names a logit bias list; the list itself is in the file only when it carries the app's
  // lists too. Token numbers ("[123, 456]") fit one tokenizer and stay in native with the lists.
  const biasList = isObj(input.bias_presets) && typeof input.bias_preset_selected === 'string' ? input.bias_presets[input.bias_preset_selected] : undefined;
  if (Array.isArray(biasList)) {
    const bias = [];
    for (const e of biasList) {
      if (!isObj(e) || typeof e.text !== 'string' || !e.text || typeof e.value !== 'number' || !Number.isFinite(e.value)) continue;
      if (TOKEN_IDS.test(e.text) || e.value < -100 || e.value > 100) { notes.add('bias_native', e.text); continue; }
      bias.push({ text: e.text, value: e.value });
    }
    if (bias.length) sampling.bias = bias;
  }
  const delivery = {};
  if (input.squash_system_messages === true) delivery.merge_system_messages = true;
  if (input.names_behavior === 1) delivery.names_field = true;
  if (Array.isArray(input.stop) && input.stop.every((x) => typeof x === 'string') && input.stop.length) sampling.stop = input.stop;
  const dropped = new Set();
  const settings = {};
  for (const [k, v] of Object.entries(input)) {
    if (CONSUMED.has(k)) continue;
    if (CONNECTION_NAMES.has(k) || CONNECTION_KEY.test(k)) { dropped.add(k); continue; }
    settings[k] = scrub(v, dropped);
  }
  for (const k of ['names_behavior', 'send_if_empty', 'continue_prefill', 'wi_format', 'scenario_format', 'personality_format']) {
    if (input[k] !== undefined) settings[k] = input[k];
  }
  // the nudge SillyTavern doesn't send while continue prefill is on is kept for the way back
  if (continuePrefill && str(input.continue_nudge_prompt)) settings.continue_nudge_prompt = input.continue_nudge_prompt;
  if (typeof input.reasoning_effort === 'string' && !sampling.reasoning_effort) settings.reasoning_effort = input.reasoning_effort;
  if (dropped.size) notes.add('connection_dropped');
  if (Object.keys(settings).length) notes.add('native_kept');
  const otherExtensions = isObj(input.extensions) ? Object.fromEntries(Object.entries(input.extensions).filter(([k]) => k !== 'regex_scripts')) : {};
  const native = {
    [NATIVE_KEY]: {
      prompt_order: { character_id: order?.character_id ?? 100001, order: list.map((e) => ({ identifier: e.identifier, enabled: e.enabled !== false })) },
      ...(otherOrders.length ? { other_prompt_orders: scrub(otherOrders, dropped) } : {}),
      prompts: nativePrompts,
      ...(vars.size ? { variables: Object.fromEntries([...vars].map(([st, v]) => [v.id, st])) } : {}),
      ...(newChatBlock ? { new_chat_block: newChatBlock } : {}),
      ...(unused.length ? { unused_prompts: scrub(unused, dropped) } : {}),
      ...(nativeRegex.length ? { regex: nativeRegex } : {}),
      ...(Object.keys(otherExtensions).length ? { extensions: scrub(otherExtensions, dropped) } : {}),
      settings,
    },
  };
  if (isObj(input.studio)) {
    native['vertep@studio'] = scrub(input.studio, dropped);
    notes.add('vertep_studio');
  }

  const presetName = name || 'Converted preset';
  const doc = {
    format: 'mors.preset',
    version: '0.1',
    id: `converted.sillytavern.${toId(presetName, new Set(), 'preset')}`,
    name: presetName,
    description: `Converted from a chat completion preset in SillyTavern format by the MORS converter (which follows SillyTavern ${ST_PRESET_VERSION}). Choose your own id before sharing.`,
    ...(groups.length ? { groups } : {}),
    ...(variables.length ? { variables } : {}),
    blocks,
    ...(captures.length ? { captures } : {}),
    ...(transforms.length ? { transforms } : {}),
    ...(Object.keys(sampling).length ? { sampling } : {}),
    ...(Object.keys(budget).length ? { budget } : {}),
    ...(Object.keys(delivery).length ? { delivery } : {}),
    native,
  };
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const where = [];
  for (const [macro, keys] of literalAt) {
    for (const k of keys) {
      const b = byId.get(k);
      if (!b) { where.push(`${macro} in ${k}`); continue; }
      const state = b.toggle ? (b.toggle.default ? 'on by default' : 'off by default') : b.when ? 'when a condition holds' : 'always runs';
      const only = Array.isArray(b.on) && b.on.length ? `, only on ${b.on.join(', ')}` : '';
      where.push(`${macro} in "${b.title ?? b.id}" (${state}${only})`);
    }
  }
  return { doc, notes: notes.list(where.length ? { unknown_macro: { where } } : {}), from: 'SillyTavern chat completion preset' };
}

function namesOf(behavior) {
  if (behavior === -1) return 'none';
  if (behavior === 2) return 'always';
  if (behavior === 1) return 'none'; // names go in the API's name field instead: delivery.names_field
  return undefined; // 0: SillyTavern's default, names in group chats
}

function collectGlobals(nodes, out) {
  for (const n of nodes) {
    if (n.type !== 'macro') continue;
    if (n.name === 'getglobalvar' && n.args[0]) {
      const v = n.args[0].map((x) => (x.type === 'text' ? x.text : '\u0000')).join('').trim();
      if (v && !v.includes('\u0000')) out.add(v);
    }
    if (n.name === 'if' && n.args[0]) {
      const c = n.args[0].map((x) => (x.type === 'text' ? x.text : '\u0000')).join('').trim().replace(/^!\s*/, '');
      if (/^\$[A-Za-z_][A-Za-z0-9_-]*$/.test(c)) out.add(c.slice(1));
    }
    n.args.forEach((a) => collectGlobals(a, out));
    if (n.content) collectGlobals(n.content, out);
  }
}

/** Split prompt text at top-level {{outlet::name}} macros. */
function splitOutlets(text) {
  const nodes = parse(text);
  if (!nodes.some((n) => n.type === 'macro' && n.name === 'outlet' && !n.content)) return [{ text }];
  const segs = [];
  let buf = '';
  for (const n of nodes) {
    if (n.type === 'macro' && n.name === 'outlet' && !n.content && n.args.length === 1 && n.args[0].every((x) => x.type === 'text')) {
      if (buf.trim()) segs.push({ text: buf });
      buf = '';
      segs.push({ outlet: n.args[0].map((x) => x.text).join('').trim() });
    } else buf += n.type === 'text' ? n.text : n.raw;
  }
  if (buf.trim()) segs.push({ text: buf });
  return segs;
}
