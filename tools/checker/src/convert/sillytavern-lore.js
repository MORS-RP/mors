// SPDX-License-Identifier: Apache-2.0
// SillyTavern World Info <-> MORS Lore 0.1.
//
// Field names, numeric codes and defaults are taken from SillyTavern 1.20.1 (public/scripts/world-info.js:
// newWorldInfoEntryDefinition, world_info_position, world_info_logic, convertCharacterBook, matchKeys,
// parseRegexFromString; default/content/settings.json for a fresh install).
//
// Goal: the converted book behaves in MORS the way the original behaved in SillyTavern, and the other way round.
// Where that is impossible, the converter says so in plain words (notes), and keeps SillyTavern-only data in
// extensions["x-st"] (Lore D8) so a round trip loses nothing.
import { stDecorators, LIMITING } from './decorators.js';
import { isObj, arr } from '../common.js';
import { makeCollector } from './notes.js';

export const ST_VERSION = '1.20.1';

/** SillyTavern's World Info settings on a fresh install. A World Info file does not carry them. */
export const ST_SETTINGS_DEFAULTS = Object.freeze({
  depth: 2,
  includeNames: true,
  matchWholeWords: true,
  caseSensitive: false,
  recursive: true,
  maxRecursionSteps: 0, // 0 = no limit
  useGroupScoring: false,
  budgetPercent: 25,
});

const POSITIONS = ['before_character', 'after_character', 'author_note_top', 'author_note_bottom', 'at_depth',
  'before_examples', 'after_examples', 'named'];
const SLOT_TO_POSITION = Object.fromEntries(POSITIONS.map((slot, i) => [slot, i]));
const LOGIC = ['and_any', 'not_all', 'not_any', 'and_all'];
const ROLES = ['system', 'user', 'assistant'];
const ST_DEFAULT_DEPTH = 4;
const ST_MAX_SCAN_DEPTH = 1000;

/** Defaults of a new SillyTavern entry (newWorldInfoEntryTemplate, 1.20.1). */
const ST_ENTRY_TEMPLATE = Object.freeze({
  key: [], keysecondary: [], comment: '', content: '', constant: false, vectorized: false, selective: true,
  selectiveLogic: 0, addMemo: false, order: 100, position: 0, disable: false, ignoreBudget: false,
  excludeRecursion: false, preventRecursion: false, matchPersonaDescription: false, matchCharacterDescription: false,
  matchCharacterPersonality: false, matchCharacterDepthPrompt: false, matchScenario: false, matchCreatorNotes: false,
  delayUntilRecursion: 0, probability: 100, useProbability: true, depth: ST_DEFAULT_DEPTH, outletName: '', group: '',
  groupOverride: false, groupWeight: 100, scanDepth: null, caseSensitive: null, matchWholeWords: null,
  useGroupScoring: null, automationId: '', role: 0, sticky: null, cooldown: null, delay: null, triggers: [],
});

// --- notes ----------------------------------------------------------------------------------------------------------

/** Plain-language notes. `kind`: info (nothing changes), changed (behaviour kept, file looks different), lost. */
export const CONVERSION_NOTES = {
  st_settings: {
    kind: 'info',
    text: 'SillyTavern does not take scan depth, whole-word matching, recursion or name prefixes from a lorebook file: they are your SillyTavern settings. The MORS book uses the settings shown above. Change them if yours were different.',
  },
  st_budget: {
    kind: 'info',
    text: 'The lore budget is a SillyTavern setting for all books together (25% of the context unless you changed it), so the MORS book has no budget of its own. Apps apply their own.',
  },
  priority_from_order: {
    kind: 'info',
    text: 'Each entry\'s priority copies its order. When the budget runs out, SillyTavern keeps higher-order entries first; MORS decides that with priority.',
  },
  card_book: {
    kind: 'info',
    text: 'This is a Character Card V3 lorebook. Card lorebooks don\'t say how entries are chosen, so apps may fire different entries from the same book; keep the MORS file next to it, which pins that down. Settings of one app are kept in each entry\'s extensions, the way SillyTavern writes them.',
  },
  card_regex_keys: {
    kind: 'info',
    text: 'These entries have regex keys, written the SillyTavern way (/…/flags). Apps that follow Card V3 to the letter read them as plain text.',
  },
  decorator_activate: {
    kind: 'info',
    text: 'These entries start with the decorator @@activate, so SillyTavern activates them whatever their keys. The MORS book makes them always active; the decorator line is kept in the entry\'s extensions for the way back and no longer sent to the model.',
  },
  decorator_dont_activate: {
    kind: 'info',
    text: 'These entries start with the decorator @@dont_activate, so SillyTavern never activates them. The MORS book writes them disabled; the decorator line is kept for the way back.',
  },
  decorators_ignored: {
    kind: 'info',
    text: 'These entries start with Character Card V3 decorators (lines beginning with @@). SillyTavern takes those lines out of the text and acts only on @@activate and @@dont_activate; the MORS book does the same and keeps every decorator line in the entry\'s extensions (x-ccv3), so they come back on export.',
  },
  decorators_would_limit: {
    kind: 'changed',
    text: 'These entries have decorators that, in apps that follow Character Card V3, limit when the entry activates (for example @@activate_only_after, @@is_greeting, @@exclude_keys, @@is_user_icon). SillyTavern ignores them, so the entry activates more often there than its author may have meant; the MORS book follows SillyTavern. If you meant the card\'s rule, express it in MORS (window, greetings, secondary keys) or switch the entry off.',
  },
  file_settings_ignored: {
    kind: 'info',
    text: 'This lorebook file also names its own settings (listed). SillyTavern ignores them when it imports the file and uses its global settings, and so does this conversion. To follow the file instead, convert again with the flags shown.',
  },
  card_settings_ignored: {
    kind: 'info',
    text: 'The card\'s lorebook sets its own scan depth, recursion or token budget. SillyTavern ignores those values and uses its global settings, and so does this conversion. To follow the card instead, change the settings above.',
  },
  whole_words_kept_loose: {
    kind: 'changed',
    text: 'SillyTavern\'s whole-word check only works for single words in Latin letters. These keys (in other scripts, or of several words) also matched inside longer words in SillyTavern, for example "кот" in "котик". The MORS book keeps that with whole_words: false on these keys. If you meant whole words, remove that, or mark a key as a prefix to catch word forms.',
  },
  character_source: {
    kind: 'changed',
    text: 'These entries also scan the character\'s description or personality. MORS scans both together ("character"), so they may now also match the other field.',
  },
  group_override_mixed: {
    kind: 'changed',
    text: 'In SillyTavern only the entries marked "prioritize inclusion" compete in these groups. MORS gives a group one rule, so these entries now compete too, by order. An entry with a higher order than the marked ones can now win.',
  },
  group_both_rules: {
    kind: 'changed',
    text: 'These entries use both group scoring and "prioritize inclusion". MORS picks one rule per group; the conversion keeps "prioritize inclusion" (highest order wins).',
  },
  regex_sticky_flag: {
    kind: 'lost',
    text: 'These regex keys use the y (sticky) flag, which MORS does not have. The flag was dropped, so the key can now match anywhere in the scanned text, not only at its start.',
  },
  regex_secondary: {
    kind: 'lost',
    text: 'These entries have regex secondary keys. MORS secondary keys are plain words only, so these were left out of matching (kept in the file for the way back to SillyTavern). The secondary filter may now let the entry through more or less often.',
  },
  delay_until_recursion: {
    kind: 'lost',
    text: 'These entries wait for a recursion pass ("Delay until recursion"). MORS has no such setting, so they can now fire on the first pass too.',
  },
  generation_triggers: {
    kind: 'lost',
    text: 'These entries fire only for some generation types (for example only on swipes). MORS has no such filter yet, so they can fire on any generation.',
  },
  character_filter: {
    kind: 'lost',
    text: 'These entries are limited to certain characters or tags. MORS has no such filter, so they apply with every character. Bind the book to the right characters instead.',
  },
  automation: {
    kind: 'lost',
    text: 'These entries start a SillyTavern automation (STscript). MORS files never run scripts; the automation id is kept only for the way back.',
  },
  other_sources: {
    kind: 'lost',
    text: 'These entries also scan the depth prompt or the creator\'s notes. MORS does not scan those, so those matches are lost.',
  },
  outlet_without_name: {
    kind: 'changed',
    text: 'These entries are set to an outlet but have no outlet name, so SillyTavern never inserted them. They are switched off in the MORS book.',
  },
  unknown_position: {
    kind: 'changed',
    text: 'These entries had a position SillyTavern does not define; they go after the character in the MORS book.',
  },
  v3_regex_keys: {
    kind: 'info',
    text: 'The card marks these entries\' keys as regular expressions (Card V3 use_regex). They became regex triggers. SillyTavern itself reads such keys as plain text.',
  },
  // MORS -> SillyTavern
  st_set_these: {
    kind: 'info',
    text: 'SillyTavern keeps some book settings globally. Set these in SillyTavern\'s World Info settings to match the book:',
  },
  st_explicit: {
    kind: 'info',
    text: 'Scan depth, whole-word matching and case sensitivity are written into every entry, so the book behaves the same whatever your global SillyTavern settings are.',
  },
  keys_as_regex: {
    kind: 'changed',
    text: 'SillyTavern sets case and whole-word matching per entry, not per key, and its whole-word check only knows Latin letters. These keys became regular expressions that behave like the MORS keys.',
  },
  tags_lost: {
    kind: 'lost',
    text: 'SillyTavern has no activation tags. Entries fired only by a tag will never fire there, and tags these entries send are ignored.',
  },
  max_messages_lost: {
    kind: 'lost',
    text: 'SillyTavern has no maximum chat length for entries. These entries keep firing in long chats.',
  },
  greetings_lost: {
    kind: 'lost',
    text: 'SillyTavern can\'t limit entries to some greetings. These entries fire with any greeting.',
  },
  manual_disabled: {
    kind: 'changed',
    text: 'SillyTavern has no "manual" entries. These are switched off there; switch one on when you want it.',
  },
  slot_fallback: {
    kind: 'changed',
    text: 'SillyTavern has no such place in the prompt. These entries go after the character, as MORS does when a preset leaves a place out.',
  },
  priority_lost: {
    kind: 'lost',
    text: 'SillyTavern has no priority. When the budget runs out it keeps higher-order entries first, so the priorities of these entries no longer decide.',
  },
  parent_lost: {
    kind: 'info',
    text: 'SillyTavern has no folders, so the parent of these entries is not shown there. Nothing changes in how they fire.',
  },
  entry_scan_lost: {
    kind: 'lost',
    text: 'These entries set their own recursion passes or scan the lore text. SillyTavern sets recursion for all books together.',
  },
  book_budget_lost: {
    kind: 'lost',
    text: 'SillyTavern has no budget per book; its global budget applies instead.',
  },
  joiner_lost: {
    kind: 'lost',
    text: 'SillyTavern always puts one line break between entries; the book\'s own separator is not used.',
  },
  condition_disabled: {
    kind: 'changed',
    text: 'SillyTavern can\'t check conditions on chat state (MORS Lore 0.2). These entries are switched off there, so they never fire where their condition would be false; switch one on if it should fire anyway.',
  },
  limit_disabled: {
    kind: 'changed',
    text: 'SillyTavern can\'t limit how many times an entry fires (MORS Lore 0.2 max_activations). These entries are switched off there.',
  },
  effects_lost: {
    kind: 'lost',
    text: 'SillyTavern entries can\'t change chat variables. The effects of these entries are not carried over.',
  },
  book_state_lost: {
    kind: 'lost',
    text: 'SillyTavern has no lorebook variables or captures. The book\'s state declarations and captures (book.state) are not carried over.',
  },
  retrieval_info: {
    kind: 'info',
    text: 'These entries accept retrieval (embeddings). In SillyTavern they are marked "vectorized"; the Vector Storage extension must be on to use them.',
  },
};

const notesCollector = () => makeCollector(CONVERSION_NOTES);

// --- SillyTavern -> MORS --------------------------------------------------------------------------------------------

/** Parse a SillyTavern regex key "/pattern/flags" exactly as SillyTavern does; null = a plain key. */
export function parseStRegexKey(key) {
  const m = typeof key === 'string' && key.match(/^\/([\w\W]+?)\/([gimsuy]*)$/);
  if (!m) return null;
  const [, pattern, flags] = m;
  if (/(^|[^\\])\//.test(pattern)) return null;
  try {
    new RegExp(pattern.replace('\\/', '/'), flags);
  } catch {
    return null;
  }
  return { pattern, flags };
}

/** A Card V2/V3 character_book entry in SillyTavern's shape (as SillyTavern's convertCharacterBook does). */
function stEntryFromCardBook(entry, index) {
  const x = isObj(entry.extensions) ? entry.extensions : {};
  return {
    uid: entry.id ?? index,
    key: arr(entry.keys),
    keysecondary: arr(entry.secondary_keys),
    comment: entry.comment || entry.name || '',
    content: entry.content,
    constant: entry.constant || false,
    selective: entry.selective || false,
    order: entry.insertion_order,
    position: x.position ?? (entry.position === 'before_char' ? 0 : 1),
    excludeRecursion: x.exclude_recursion ?? false,
    preventRecursion: x.prevent_recursion ?? false,
    delayUntilRecursion: x.delay_until_recursion ?? false,
    disable: entry.enabled === false,
    displayIndex: x.display_index ?? index,
    probability: x.probability ?? 100,
    useProbability: x.useProbability ?? true,
    depth: x.depth ?? ST_DEFAULT_DEPTH,
    selectiveLogic: x.selectiveLogic ?? 0,
    outletName: x.outlet_name ?? '',
    group: x.group ?? '',
    groupOverride: x.group_override ?? false,
    groupWeight: x.group_weight ?? 100,
    scanDepth: x.scan_depth ?? null,
    caseSensitive: x.case_sensitive ?? entry.case_sensitive ?? null,
    matchWholeWords: x.match_whole_words ?? null,
    useGroupScoring: x.use_group_scoring ?? null,
    automationId: x.automation_id ?? '',
    role: x.role ?? 0,
    vectorized: x.vectorized ?? false,
    sticky: x.sticky ?? null,
    cooldown: x.cooldown ?? null,
    delay: x.delay ?? null,
    matchPersonaDescription: x.match_persona_description ?? false,
    matchCharacterDescription: x.match_character_description ?? false,
    matchCharacterPersonality: x.match_character_personality ?? false,
    matchCharacterDepthPrompt: x.match_character_depth_prompt ?? false,
    matchScenario: x.match_scenario ?? false,
    matchCreatorNotes: x.match_creator_notes ?? false,
    triggers: arr(x.triggers),
    ignoreBudget: x.ignore_budget ?? false,
    ...(isObj(x.character_filter) ? { characterFilter: x.character_filter } : {}),
    useRegex: entry.use_regex === true,
  };
}

const ASCII_WORD = /[A-Za-z0-9_]/;

/** Does SillyTavern's whole-word check really hold this key to word boundaries (matchKeys, 1.20.1)? */
function stWholeWordsEffective(key) {
  const k = key.trim();
  if (/\s/.test(k)) return false; // several words: SillyTavern falls back to "contains"
  return ASCII_WORD.test(k[0] ?? '') && ASCII_WORD.test(k.at(-1) ?? '');
}

const cleanList = (list) => arr(list).filter((k) => typeof k === 'string' && k.length > 0);

/**
 * Convert a SillyTavern World Info file, a Character Card V2/V3, or a bare card lorebook to MORS Lore 0.1.
 * @param {object} input parsed JSON
 * @param {{settings?: Partial<typeof ST_SETTINGS_DEFAULTS>, name?: string}} [opts]
 * @returns {{doc: object, notes: Array<object>, from: string}}
 */
export function stLoreToMors(input, { settings = {}, name } = {}) {
  const s = { ...ST_SETTINGS_DEFAULTS, ...settings };
  const notes = notesCollector();
  let stEntries;
  let from;
  let bookName = name;
  let description;
  let cardBook = null;
  if (isObj(input.entries)) {
    from = 'SillyTavern World Info';
    stEntries = Object.entries(input.entries).filter(([, e]) => isObj(e)).map(([k, e]) => ({ uid: e.uid ?? k, ...e }));
    // Card-lorebook style settings at the top of a World Info file: SillyTavern does not read them
    const onOff = (v) => (v ? 'on' : 'off');
    const fileSettings = [
      ['scan_depth', (v) => typeof v === 'number' && `--st-depth ${v}`],
      ['recursive_scanning', (v) => typeof v === 'boolean' && `--st-recursive ${onOff(v)}`],
      ['case_sensitive', (v) => typeof v === 'boolean' && `--st-case ${onOff(v)}`],
      ['match_whole_words', (v) => typeof v === 'boolean' && `--st-whole-words ${onOff(v)}`],
      ['token_budget', () => null],
    ];
    for (const [key, flag] of fileSettings) {
      if (input[key] === undefined || input[key] === null) continue;
      const f = flag(input[key]);
      notes.add('file_settings_ignored', `${key}: ${JSON.stringify(input[key])}${f ? ` (${f})` : ''}`);
    }
  } else {
    if ((input.spec === 'chara_card_v2' || input.spec === 'chara_card_v3') && isObj(input.data)) {
      cardBook = input.data.character_book;
      bookName = bookName || cardBook?.name || input.data.name;
      from = `Character Card ${input.spec === 'chara_card_v3' ? 'V3' : 'V2'}`;
    } else if (input.spec === 'lorebook_v3' && isObj(input.data)) {
      cardBook = input.data;
      from = 'Character Card V3 lorebook';
    } else {
      cardBook = input;
      from = 'Character Card lorebook';
    }
    if (!isObj(cardBook)) throw new Error('this card has no lorebook');
    bookName = bookName || cardBook.name;
    description = typeof cardBook.description === 'string' && cardBook.description.trim() ? cardBook.description : undefined;
    stEntries = arr(cardBook.entries).filter(isObj).map(stEntryFromCardBook);
    if (cardBook.scan_depth !== undefined || cardBook.token_budget !== undefined || cardBook.recursive_scanning !== undefined) {
      notes.add('card_settings_ignored');
    }
  }
  stEntries.sort((a, b) => (a.displayIndex ?? Infinity) - (b.displayIndex ?? Infinity) || Number(a.uid) - Number(b.uid));

  // SillyTavern: in a group with "prioritize inclusion" entries, only those compete, by order. A MORS group has one
  // rule, so every member of such a group picks by order (Lore §6 step 6)
  const namesOf = (e) => (typeof e.group === 'string' ? [...new Set(e.group.split(',').map((g) => g.trim()).filter(Boolean))] : []);
  const overrideGroups = new Set(stEntries.filter((e) => e.groupOverride && e.disable !== true).flatMap(namesOf));

  const usedIds = new Set();
  const entries = stEntries.map((e, index) => {
    let id = String(e.uid ?? index);
    while (usedIds.has(id)) id = `${id}_${index}`;
    usedIds.add(id);
    const title = typeof e.comment === 'string' && e.comment.trim() ? e.comment.trim() : undefined;
    const label = title ? `${title}` : `entry ${id}`;
    const out = { id };
    if (title) out.title = title;
    out.content = typeof e.content === 'string' ? e.content : '';
    // Card V3 decorators, read as SillyTavern reads them
    const dec = stDecorators(out.content);
    if (dec.lines.length) out.content = dec.rest;
    if (e.disable === true) out.enabled = false;
    const xst = {};
    if (String(e.uid) !== id) xst.uid = e.uid;
    if (e.displayIndex !== undefined) xst.displayIndex = e.displayIndex;
    if (e.addMemo) xst.addMemo = true;

    // keys
    const caseSensitive = e.caseSensitive ?? s.caseSensitive;
    const wholeWords = e.matchWholeWords ?? s.matchWholeWords;
    const keyPattern = (text) => {
      const o = {};
      if (caseSensitive) o.case_sensitive = true;
      if (wholeWords && !stWholeWordsEffective(text)) {
        o.whole_words = false;
        notes.add('whole_words_kept_loose', label);
      }
      return Object.keys(o).length ? { text, ...o } : text;
    };
    const plain = [];
    const triggers = [];
    for (const k of cleanList(e.key)) {
      const r = e.useRegex ? { pattern: k, flags: '' } : parseStRegexKey(k);
      if (!r) { plain.push(keyPattern(k)); continue; }
      if (r.flags.includes('y')) notes.add('regex_sticky_flag', label);
      const flags = [...new Set(r.flags.replace(/[gy]/g, ''))].join('');
      triggers.push({ type: 'regex', pattern: r.pattern, ...(flags ? { flags } : {}) });
    }
    if (e.useRegex && cleanList(e.key).length) notes.add('v3_regex_keys', label);
    if (plain.length) triggers.unshift({ type: 'keyword', keys: plain });

    const activation = { mode: e.constant ? 'always' : 'triggered' };
    if (triggers.length) activation.triggers = triggers;
    if (e.selective !== false) {
      const secPlain = [];
      const secRegex = [];
      for (const k of cleanList(e.keysecondary)) {
        if (!e.useRegex && parseStRegexKey(k) === null) secPlain.push(keyPattern(k)); else secRegex.push(k);
      }
      if (secRegex.length) { xst.secondaryRegex = secRegex; notes.add('regex_secondary', label); }
      if (secPlain.length) activation.secondary = { logic: LOGIC[e.selectiveLogic] ?? 'and_any', keys: secPlain };
      if (secPlain.length && e.selectiveLogic !== undefined && LOGIC[e.selectiveLogic] === undefined) xst.selectiveLogic = e.selectiveLogic;
    } else if (cleanList(e.keysecondary).length) {
      xst.keysecondary = cleanList(e.keysecondary); // switched off in SillyTavern ("Selective" unchecked)
    }
    if (typeof e.delay === 'number' && e.delay > 0) activation.window = { min_messages: e.delay };
    if (e.vectorized) activation.retrieval = true;
    if (e.useProbability !== false && typeof e.probability === 'number' && e.probability < 100) {
      activation.probability = Math.max(0, e.probability) / 100;
    }
    const groupNames = typeof e.group === 'string' ? [...new Set(e.group.split(',').map((g) => g.trim()).filter(Boolean))] : [];
    if (groupNames.length) {
      const group = { names: groupNames };
      if (typeof e.groupWeight === 'number' && e.groupWeight !== 100) group.weight = Math.max(0, e.groupWeight);
      const scoring = e.useGroupScoring ?? s.useGroupScoring;
      if (e.groupOverride) {
        group.select = 'order';
        if (scoring) { notes.add('group_both_rules', label); xst.useGroupScoring = true; }
      } else if (groupNames.some((g) => overrideGroups.has(g))) {
        group.select = 'order';
        xst.groupOverride = false;
        if (scoring) xst.useGroupScoring = true;
        notes.add('group_override_mixed', label);
      } else if (scoring) group.select = 'score';
      activation.group = group;
    }
    const recursion = {};
    if (e.excludeRecursion) recursion.triggerable_by_lore = false;
    if (e.preventRecursion) recursion.can_trigger = false;
    if (Object.keys(recursion).length) activation.recursion = recursion;
    const timing = {};
    if (typeof e.sticky === 'number' && e.sticky > 0) timing.sticky = e.sticky;
    if (typeof e.cooldown === 'number' && e.cooldown > 0) timing.cooldown = e.cooldown;
    if (Object.keys(timing).length) activation.timing = timing;
    const scan = {};
    if (typeof e.scanDepth === 'number' && e.scanDepth >= 0) scan.depth = e.scanDepth >= ST_MAX_SCAN_DEPTH ? 'all' : e.scanDepth;
    if (typeof e.matchWholeWords === 'boolean' && e.matchWholeWords !== s.matchWholeWords) scan.whole_words = e.matchWholeWords;
    const sources = ['chat'];
    if (e.matchCharacterDescription || e.matchCharacterPersonality) {
      sources.push('character');
      if (!(e.matchCharacterDescription && e.matchCharacterPersonality)) {
        notes.add('character_source', label);
        xst.characterFields = e.matchCharacterDescription ? 'description' : 'personality';
      }
    }
    if (e.matchPersonaDescription) sources.push('persona');
    if (e.matchScenario) sources.push('scenario');
    if (sources.length > 1) scan.sources = sources;
    if (Object.keys(scan).length) activation.scan = scan;
    if (e.ignoreBudget) activation.budget_exempt = true;
    out.activation = activation;
    const x3 = {};
    if (dec.lines.length) {
      x3.decorators = dec.lines;
      if (dec.activate) {
        if (!e.constant) xst.decoratorConstant = true;
        activation.mode = 'always';
        notes.add('decorator_activate', label);
      } else if (dec.dontActivate) {
        if (e.disable !== true) xst.decoratorDisabled = true;
        out.enabled = false;
        notes.add('decorator_dont_activate', label);
      }
      if (dec.ignored.length) notes.add('decorators_ignored', label);
      if (dec.ignored.some((n) => LIMITING.has(n))) notes.add('decorators_would_limit', label);
    }

    // SillyTavern-only settings, kept for the way back
    if (e.delayUntilRecursion) { xst.delayUntilRecursion = e.delayUntilRecursion; notes.add('delay_until_recursion', label); }
    if (cleanList(e.triggers).length) { xst.triggers = cleanList(e.triggers); notes.add('generation_triggers', label); }
    const cf = e.characterFilter;
    if (isObj(cf) && (arr(cf.names).length || arr(cf.tags).length)) { xst.characterFilter = cf; notes.add('character_filter', label); }
    if (typeof e.automationId === 'string' && e.automationId) { xst.automationId = e.automationId; notes.add('automation', label); }
    if (e.matchCharacterDepthPrompt || e.matchCreatorNotes) {
      if (e.matchCharacterDepthPrompt) xst.matchCharacterDepthPrompt = true;
      if (e.matchCreatorNotes) xst.matchCreatorNotes = true;
      notes.add('other_sources', label);
    }

    // placement
    const pos = typeof e.position === 'number' ? e.position : 1;
    const slot = POSITIONS[pos];
    if (slot === undefined) { notes.add('unknown_position', label); xst.position = e.position; }
    else if (slot === 'at_depth') {
      const placement = { slot, depth: typeof e.depth === 'number' && e.depth >= 0 ? e.depth : ST_DEFAULT_DEPTH };
      const role = ROLES[e.role ?? 0];
      if (role && role !== 'system') placement.role = role;
      out.placement = placement;
    } else if (slot === 'named') {
      if (typeof e.outletName === 'string' && e.outletName.trim()) out.placement = { slot, name: e.outletName.trim() };
      else { out.enabled = false; notes.add('outlet_without_name', label); xst.position = 7; xst.disable = e.disable === true; }
    } else if (slot !== 'after_character') out.placement = { slot };

    const order = typeof e.order === 'number' ? e.order : 100;
    out.order = order;
    out.priority = order;
    if (Object.keys(xst).length || Object.keys(x3).length) {
      out.extensions = { ...(Object.keys(xst).length ? { 'x-st': xst } : {}), ...(Object.keys(x3).length ? { 'x-ccv3': x3 } : {}) };
    }
    return out;
  });
  if (entries.length) notes.add('priority_from_order');
  notes.add('st_settings');
  notes.add('st_budget');

  const doc = {
    format: 'mors.lore',
    version: '0.1',
    book: { name: bookName || 'Converted lorebook', ...(description ? { description } : {}) },
    scan: {
      depth: s.depth,
      include_names: s.includeNames,
      whole_words: s.matchWholeWords,
      max_recursion: s.recursive ? (s.maxRecursionSteps > 0 ? s.maxRecursionSteps - 1 : 'unlimited') : 0,
    },
    entries,
    extensions: { 'x-st': { convertedFrom: from, sillyTavern: ST_VERSION, settings: s } },
  };
  return { doc, notes: notes.list(), from };
}

// --- MORS -> SillyTavern --------------------------------------------------------------------------------------------

const BOUNDARY = '[\\p{L}\\p{N}\\p{M}\\p{Pc}]';
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** Escape every `/` that is not escaped yet (SillyTavern refuses regex keys with a bare slash). */
function escapeSlashes(pattern) {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\') { out += c + (pattern[i + 1] ?? ''); i++; continue; }
    out += c === '/' ? '\\/' : c;
  }
  return out;
}

/** MORS always applies the u flag; add it for SillyTavern only where the pattern needs it to compile. */
function stFlags(pattern, flags = '') {
  try {
    new RegExp(pattern, flags.replace('u', ''));
    return flags;
  } catch {
    return flags.includes('u') ? flags : flags + 'u';
  }
}

function keyText(k) {
  return typeof k === 'string' ? k : k.text;
}

/**
 * Convert a MORS Lore 0.1 book to a SillyTavern World Info file.
 * @param {object} doc a valid MORS lorebook
 * @returns {{file: object, notes: Array<object>, settings: Array<string>}}
 */
export function morsLoreToSt(doc) {
  const notes = notesCollector();
  const bookScan = isObj(doc.scan) ? doc.scan : {};
  const bookWhole = bookScan.whole_words ?? true;
  const bookDepth = bookScan.depth ?? 2;
  const usedUids = new Set();
  const list = arr(doc.entries).filter(isObj);
  const wanted = list.map((e) => e.extensions?.['x-st']?.uid ?? (Number.isInteger(Number(e.id)) ? Number(e.id) : undefined));
  const entries = {};
  let next = 0;
  const priorities = new Set(list.map((e) => (typeof e.priority === 'number' ? e.priority : 0)));
  // Lore 0.2: conditions and activation limits SillyTavern can't express write their entries disabled (Lore §7, §3.3)
  const v02 = doc.version === '0.2';
  const bookCondition = v02 && typeof doc.book?.when === 'string';
  const conditionGroups = new Set(v02 ? arr(doc.groups).filter((g) => isObj(g) && typeof g.when === 'string').map((g) => String(g.name).normalize('NFC')) : []);
  list.forEach((m, index) => {
    const xst = isObj(m.extensions?.['x-st']) ? m.extensions['x-st'] : {};
    let uid = wanted[index];
    if (!Number.isInteger(uid) || uid < 0 || usedUids.has(uid)) {
      while (usedUids.has(next) || wanted.includes(next)) next++;
      uid = next++;
    }
    usedUids.add(uid);
    const label = m.title || `entry ${m.id}`;
    const a = isObj(m.activation) ? m.activation : null;
    const e = { uid, ...structuredClone(ST_ENTRY_TEMPLATE) };
    e.comment = m.title ?? m.id;
    e.content = typeof m.content === 'string' ? m.content : '';
    const decorators = arr(m.extensions?.['x-ccv3']?.decorators).filter((l) => typeof l === 'string' && l.startsWith('@@'));
    if (decorators.length) e.content = `${decorators.join('\n')}\n${e.content}`;
    e.disable = m.enabled === false && !(xst.decoratorDisabled && decorators.includes('@@dont_activate'));
    e.displayIndex = xst.displayIndex ?? index;
    e.addMemo = xst.addMemo ?? Boolean(m.title);
    e.order = typeof m.order === 'number' ? m.order : 100;
    if (typeof m.priority === 'number' && m.priority !== e.order && priorities.size > 1) notes.add('priority_lost', label);
    if (m.parent !== undefined) notes.add('parent_lost', label);

    if (a) {
      if (a.mode === 'always') e.constant = !(xst.decoratorConstant && decorators.includes('@@activate'));
      if (a.mode === 'manual') { e.disable = true; notes.add('manual_disabled', label); }
      const entryWhole = a.scan?.whole_words ?? bookWhole;
      // Case sensitivity is per entry in SillyTavern: take the most common setting, express the rest as regex.
      const allKeys = [...arr(a.triggers).filter((t) => t?.type === 'keyword').flatMap((t) => arr(t.keys)), ...arr(a.secondary?.keys)];
      const caseVotes = allKeys.filter((k) => typeof k === 'object' && k.case_sensitive).length;
      const entryCase = caseVotes * 2 > allKeys.length;
      e.caseSensitive = entryCase;
      e.matchWholeWords = entryWhole;
      const toSt = (k) => {
        const text = keyText(k);
        const cs = typeof k === 'object' && k.case_sensitive === true;
        const whole = typeof k === 'object' && typeof k.whole_words === 'boolean' ? k.whole_words : entryWhole;
        const prefix = typeof k === 'object' && k.prefix === true;
        // SillyTavern holds a plain key to word boundaries only if the entry asks for it and the key is one Latin word.
        const plainOk = cs === entryCase && !prefix && whole === (entryWhole && stWholeWordsEffective(text));
        if (plainOk) return text;
        notes.add('keys_as_regex', label);
        const body = escapeRegex(text);
        const left = whole || prefix ? `(?<!${BOUNDARY})` : '';
        const right = whole && !prefix ? `(?!${BOUNDARY})` : '';
        return `/${left}${body}${right}/${cs ? '' : 'i'}u`;
      };
      for (const t of arr(a.triggers)) {
        if (t?.type === 'keyword') e.key.push(...arr(t.keys).map(toSt));
        else if (t?.type === 'regex') e.key.push(`/${escapeSlashes(t.pattern)}/${stFlags(t.pattern, t.flags ?? '')}`);
        else if (t?.type === 'tag') notes.add('tags_lost', label);
      }
      if (arr(a.emits).length) notes.add('tags_lost', label);
      if (a.secondary) {
        e.selective = true;
        e.selectiveLogic = Math.max(0, LOGIC.indexOf(a.secondary.logic));
        e.keysecondary = arr(a.secondary.keys).map(toSt);
      }
      if (arr(xst.secondaryRegex).length) { e.selective = true; e.keysecondary.push(...xst.secondaryRegex); }
      if (arr(xst.keysecondary).length && !a.secondary) { e.selective = false; e.keysecondary = [...xst.keysecondary]; }
      if (xst.selectiveLogic !== undefined) e.selectiveLogic = xst.selectiveLogic;
      if (a.window?.min_messages) e.delay = a.window.min_messages;
      if (a.window?.max_messages !== undefined) notes.add('max_messages_lost', label);
      if (arr(a.greetings).length) notes.add('greetings_lost', label);
      if (a.retrieval) { e.vectorized = true; notes.add('retrieval_info', label); }
      if (typeof a.probability === 'number' && a.probability < 1) e.probability = Math.round(a.probability * 100);
      if (a.group) {
        e.group = arr(a.group.names).join(',');
        if (typeof a.group.weight === 'number') e.groupWeight = a.group.weight;
        e.groupOverride = a.group.select === 'order' && xst.groupOverride !== false;
        e.useGroupScoring = a.group.select === 'score' || (a.group.select === 'order' && xst.useGroupScoring === true);
      }
      if (a.recursion?.triggerable_by_lore === false) e.excludeRecursion = true;
      if (a.recursion?.can_trigger === false) e.preventRecursion = true;
      if (a.timing?.sticky) e.sticky = a.timing.sticky;
      if (a.timing?.cooldown) e.cooldown = a.timing.cooldown;
      const depth = a.scan?.depth ?? bookDepth;
      e.scanDepth = depth === 'all' ? ST_MAX_SCAN_DEPTH : depth;
      const sources = arr(a.scan?.sources ?? bookScan.sources);
      if (sources.includes('character')) {
        e.matchCharacterDescription = xst.characterFields !== 'personality';
        e.matchCharacterPersonality = xst.characterFields !== 'description';
      }
      if (sources.includes('persona')) e.matchPersonaDescription = true;
      if (sources.includes('scenario')) e.matchScenario = true;
      if (sources.includes('lore') || a.scan?.max_recursion !== undefined) notes.add('entry_scan_lost', label);
      if (a.budget_exempt) e.ignoreBudget = true;
    }

    const p = m.placement;
    const slot = p?.slot ?? 'after_character';
    if (slot in SLOT_TO_POSITION) e.position = SLOT_TO_POSITION[slot];
    else { e.position = 1; notes.add('slot_fallback', label); }
    if (slot === 'at_depth') {
      e.depth = p.depth;
      e.role = Math.max(0, ROLES.indexOf(p.role ?? 'system'));
    }
    if (slot === 'named') e.outletName = p.name;

    // restore SillyTavern-only settings
    if (xst.delayUntilRecursion !== undefined) e.delayUntilRecursion = xst.delayUntilRecursion;
    if (Array.isArray(xst.triggers)) e.triggers = [...xst.triggers];
    if (isObj(xst.characterFilter)) e.characterFilter = structuredClone(xst.characterFilter);
    if (typeof xst.automationId === 'string') e.automationId = xst.automationId;
    if (xst.matchCharacterDepthPrompt) e.matchCharacterDepthPrompt = true;
    if (xst.matchCreatorNotes) e.matchCreatorNotes = true;
    if (typeof xst.position === 'number' && slot === 'after_character') {
      e.position = xst.position;
      if (xst.position === 7 && typeof xst.disable === 'boolean' && m.enabled === false) e.disable = xst.disable;
    }
    if (v02) {
      const groups = arr(a?.group?.names).map((n) => String(n).normalize('NFC'));
      if (bookCondition || typeof a?.when === 'string' || groups.some((n) => conditionGroups.has(n))) { e.disable = true; notes.add('condition_disabled', label); }
      if (a?.timing?.max_activations !== undefined) { e.disable = true; notes.add('limit_disabled', label); }
      if (arr(m.effects).length) notes.add('effects_lost', label);
    }
    entries[uid] = e;
  });

  // Book-wide settings SillyTavern keeps globally
  const settings = [];
  const maxRec = bookScan.max_recursion ?? 3;
  if (maxRec === 0) settings.push('Recursive scan: off');
  else settings.push('Recursive scan: on', `Max recursion steps: ${maxRec === 'unlimited' ? '0 (no limit)' : maxRec + 1}`);
  settings.push(`Include names: ${(bookScan.include_names ?? true) ? 'on' : 'off'}`);
  notes.add('st_set_these');
  notes.add('st_explicit');
  if (isObj(bookScan.budget)) notes.add('book_budget_lost');
  if (v02 && isObj(doc.book?.state)) notes.add('book_state_lost');
  if (typeof doc.joiner === 'string' && doc.joiner !== '\n') notes.add('joiner_lost');
  return { file: { entries }, notes: notes.list({ st_set_these: { settings } }), settings };
}

/**
 * A MORS lorebook as a Character Card V3 lorebook, `{ spec: 'lorebook_v3', data }`, in the shape SillyTavern's
 * convertWorldInfoToCharacterBook writes: card fields for keys, order and position, and SillyTavern's own settings in
 * each entry's `extensions` (the reverse of stEntryFromCardBook). Keys stay in SillyTavern's form (`/…/flags` for a
 * pattern), so `use_regex` is false. The book-level card fields carry the book's scan depth, token budget and whether
 * recursion is on.
 */
export function morsLoreToCardBook(doc) {
  const { file, notes: stNotes } = morsLoreToSt(doc);
  const notes = notesCollector();
  for (const n of stNotes) {
    if (['st_set_these', 'st_explicit', 'book_budget_lost'].includes(n.code)) continue;
    if (n.entries.length) n.entries.forEach((e) => notes.add(n.code, e)); else notes.add(n.code);
  }
  const scan = isObj(doc.scan) ? doc.scan : {};
  const regexKeyed = [];
  const entries = Object.values(file.entries)
    .sort((a, b) => (a.displayIndex ?? 0) - (b.displayIndex ?? 0) || Number(a.uid) - Number(b.uid))
    .map((e) => {
      const keys = arr(e.key);
      const secondary = arr(e.keysecondary);
      if ([...keys, ...secondary].some((k) => parseStRegexKey(k))) regexKeyed.push(e.comment || `entry ${e.uid}`);
      return {
        id: e.uid,
        keys,
        secondary_keys: secondary,
        comment: e.comment ?? '',
        content: e.content ?? '',
        constant: Boolean(e.constant),
        selective: Boolean(e.selective),
        insertion_order: e.order ?? 100,
        enabled: e.disable !== true,
        position: e.position === 0 ? 'before_char' : 'after_char',
        use_regex: false,
        ...(typeof e.caseSensitive === 'boolean' ? { case_sensitive: e.caseSensitive } : {}),
        extensions: {
          position: e.position,
          exclude_recursion: Boolean(e.excludeRecursion),
          display_index: e.displayIndex,
          probability: e.probability ?? 100,
          useProbability: e.useProbability ?? true,
          depth: e.depth ?? ST_DEFAULT_DEPTH,
          selectiveLogic: e.selectiveLogic ?? 0,
          outlet_name: e.outletName ?? '',
          group: e.group ?? '',
          group_override: Boolean(e.groupOverride),
          group_weight: e.groupWeight ?? 100,
          prevent_recursion: Boolean(e.preventRecursion),
          delay_until_recursion: e.delayUntilRecursion ?? false,
          scan_depth: e.scanDepth ?? null,
          match_whole_words: e.matchWholeWords ?? null,
          use_group_scoring: e.useGroupScoring ?? null,
          case_sensitive: e.caseSensitive ?? null,
          automation_id: e.automationId ?? '',
          role: e.role ?? 0,
          vectorized: Boolean(e.vectorized),
          sticky: e.sticky ?? null,
          cooldown: e.cooldown ?? null,
          delay: e.delay ?? null,
          match_persona_description: Boolean(e.matchPersonaDescription),
          match_character_description: Boolean(e.matchCharacterDescription),
          match_character_personality: Boolean(e.matchCharacterPersonality),
          match_character_depth_prompt: Boolean(e.matchCharacterDepthPrompt),
          match_scenario: Boolean(e.matchScenario),
          match_creator_notes: Boolean(e.matchCreatorNotes),
          triggers: arr(e.triggers),
          ignore_budget: Boolean(e.ignoreBudget),
          ...(isObj(e.characterFilter) ? { character_filter: e.characterFilter } : {}),
        },
      };
    });
  regexKeyed.forEach((label) => notes.add('card_regex_keys', label));
  notes.add('card_book');
  const budget = isObj(scan.budget) ? scan.budget : {};
  if (budget.context_fraction !== undefined && budget.tokens === undefined) notes.add('book_budget_lost');
  const description = typeof doc.book?.description === 'string' && doc.book.description.trim() ? doc.book.description : undefined;
  const data = {
    name: typeof doc.book?.name === 'string' && doc.book.name ? doc.book.name : 'Lorebook',
    ...(description ? { description } : {}),
    scan_depth: scan.depth ?? 2,
    ...(typeof budget.tokens === 'number' ? { token_budget: budget.tokens } : {}),
    recursive_scanning: (scan.max_recursion ?? 3) !== 0,
    extensions: {},
    entries,
  };
  return { book: { spec: 'lorebook_v3', data }, notes: notes.list() };
}
