// SPDX-License-Identifier: Apache-2.0
// Which lorebook features other apps can express, taken from the mapping tables in MORS Lore 0.1 and 0.2 §7, §7.1 and §7.2,
// which cite each app's public documentation (December 2026). Not yet tested against the apps.
//   yes    = the app has this feature
//   partly = the app has it with a difference (see the note), or the book keeps working with a fallback
//   no     = the app has no such feature
//   ?      = not documented in the sources we used
// Corrections are welcome: open an issue with a link to the app's documentation or code.

export const ENGINES = ['SillyTavern', 'Lumiverse', 'Marinara Engine', 'RisuAI', 'JanitorAI', 'Agnai', 'Card V2/V3'];

export const ENGINE_NOTE = 'From the public documentation of each app, as summarised in MORS Lore 0.1 §7 (December 2026). ' +
  'Not yet tested against the apps; "?" means we found no documentation. Corrections welcome.';

/**
 * feature -> { label, support: [one value per ENGINES entry], note? }
 * Order of support: SillyTavern, Lumiverse, Marinara Engine, RisuAI, JanitorAI, Agnai, Card V2/V3.
 */
export const LORE_FEATURES = {
  secondary: { label: 'Secondary keys', support: ['yes', 'yes', 'yes', 'yes', 'yes', 'no', 'yes'] },
  secondary_logic: {
    label: 'Secondary keys other than "and any"',
    support: ['yes', 'partly', 'yes', '?', 'yes', 'no', 'no'],
    note: 'Lumiverse has "not any" and "not all" but no "and all".',
  },
  regex: { label: 'Regex keys', support: ['yes', 'yes', 'yes', 'yes', 'no', 'no', 'yes'] },
  prefix: {
    label: 'Prefix keys (stem*)',
    support: ['partly', 'partly', 'partly', 'partly', 'yes', 'yes', 'partly'],
    note: '"partly": a converter can write the key as a regex instead.',
  },
  probability: {
    label: 'Chance',
    support: ['yes', 'partly', 'yes', 'yes', 'yes', 'no', 'no'],
    note: 'Lumiverse rolls before checking cooldown; MORS checks cooldown first.',
  },
  group: {
    label: 'Groups',
    support: ['yes', 'yes', 'partly', 'no', 'yes', 'no', 'no'],
    note: 'Marinara Engine documents groups without weights.',
  },
  recursion: {
    label: 'Entries waking other entries',
    support: ['yes', 'yes', 'partly', '?', '?', '?', 'partly'],
    note: 'Marinara Engine: up to 10 passes, off unless the book turns it on. Card V2: on or off, no pass count.',
  },
  emits: { label: 'Tags between entries', support: ['no', '?', '?', 'no', 'yes', 'no', 'no'] },
  timing: {
    label: 'Sticky and cooldown',
    support: ['yes', 'yes', 'yes', 'no', 'no', 'no', 'partly'],
    note: 'Card V3 has partial decorators for this.',
  },
  window_min: { label: 'Minimum chat length', support: ['yes', 'no', 'yes', 'no', 'yes', 'no', 'yes'] },
  window_max: { label: 'Maximum chat length', support: ['no', 'no', 'no', 'no', 'yes', 'no', 'no'] },
  greetings: { label: 'Only with some greetings', support: ['no', '?', '?', '?', 'no', 'no', 'yes'] },
  at_depth: { label: 'Placed at a depth in the chat', support: ['yes', 'yes', 'yes', 'yes', 'no', 'no', 'yes'] },
  named: {
    label: 'Named outlets',
    support: ['yes', 'no', 'yes', '?', 'no', 'no', 'no'],
    note: 'Where outlets are missing, these entries are left out.',
  },
  author_note: {
    label: "Author's Note slots",
    support: ['yes', 'yes', 'partly', '?', 'partly', '?', '?'],
    note: '"partly": the entry falls back to after the character.',
  },
  example_slots: {
    label: 'Before or after example dialogue',
    support: ['yes', 'yes', 'partly', '?', 'partly', '?', '?'],
    note: '"partly": the entry falls back to after the character.',
  },
  append_slots: {
    label: 'Appended to personality or scenario',
    support: ['partly', 'partly', 'partly', '?', 'yes', '?', '?'],
    note: '"partly": the entry falls back to after the character.',
  },
  other_slots: {
    label: 'Other places in the prompt',
    support: ['partly', 'partly', 'partly', '?', 'partly', '?', '?'],
    note: '"partly": the entry falls back to after the character.',
  },
  budget_book: {
    label: 'Token budget per book',
    support: ['partly', 'partly', 'yes', '?', '?', '?', 'yes'],
    note: 'SillyTavern and Lumiverse have one budget for all books.',
  },
  max_entries: { label: 'Cap on activated entries', support: ['?', 'yes', 'yes', '?', '?', '?', '?'] },
  retrieval: { label: 'Retrieval (embeddings)', support: ['yes', 'yes', 'yes', 'no', 'no', 'no', 'no'] },
  max_activations: {
    label: 'A limit on how often an entry fires',
    support: ['no', 'no', 'yes', 'no', 'no', 'no', 'no'],
    note: 'Marinara Engine calls it "Ephemeral".',
  },
  conditions: {
    label: 'Conditions on chat state',
    support: ['no', 'no', 'partly', 'no', '?', 'no', 'no'],
    note: 'Marinara Engine has activation conditions on its game state, without a place in its editor. Elsewhere the text is wrapped in {{if}} instead.',
  },
  effects: { label: 'Entries that change chat state', support: ['no', 'no', 'no', 'no', '?', 'no', 'no'] },
  book_captures: { label: 'Captures in the lorebook', support: ['no', 'no', 'no', 'no', 'no', 'no', 'no'] },
};

// MORS State features of Lore 0.2: not part of a Lore profile (Lore 0.2 §4.1)
const STATE_FEATURES = new Set(['conditions', 'effects', 'book_captures']);

const EXAMPLE_SLOTS = new Set(['before_examples', 'after_examples']);
const APPEND_SLOTS = new Set(['personality_append', 'scenario_append']);
const AN_SLOTS = new Set(['author_note_top', 'author_note_bottom']);
const CHARACTER_SLOTS = new Set(['before_character', 'after_character']);

const recursionOn = (scan) => scan && scan.max_recursion !== undefined && scan.max_recursion !== 0;

/** Features a MORS lorebook uses explicitly, as keys of LORE_FEATURES. */
export function loreFeatures(book) {
  const used = new Set();
  if (recursionOn(book.scan)) used.add('recursion');
  const budget = book.scan?.budget;
  if (budget && (budget.tokens !== undefined || budget.context_fraction !== undefined)) used.add('budget_book');
  if (budget?.max_entries !== undefined) used.add('max_entries');
  if (typeof book.book?.when === 'string' || (book.groups ?? []).length) used.add('conditions');
  if ((book.book?.state?.captures ?? []).length) used.add('book_captures');
  for (const e of book.entries ?? []) {
    const a = e.activation ?? {};
    if (book.version === '0.2' && typeof a.when === 'string') used.add('conditions');
    if ((e.effects ?? []).length) used.add('effects');
    if (a.timing?.max_activations !== undefined) used.add('max_activations');
    if (a.secondary) {
      used.add('secondary');
      if (a.secondary.logic !== 'and_any') used.add('secondary_logic');
    }
    for (const t of a.triggers ?? []) {
      if (t.type === 'regex') used.add('regex');
      if (t.type === 'tag') used.add('emits');
      if (t.type === 'keyword') for (const k of t.keys ?? []) if (k && typeof k === 'object' && k.prefix) used.add('prefix');
    }
    for (const k of a.secondary?.keys ?? []) if (k && typeof k === 'object' && k.prefix) used.add('prefix');
    if (a.emits?.length) used.add('emits');
    if (typeof a.probability === 'number' && a.probability < 1) used.add('probability');
    if (a.group) used.add('group');
    if (a.timing && (a.timing.sticky || a.timing.cooldown)) used.add('timing');
    if (a.window?.min_messages) used.add('window_min');
    if (a.window?.max_messages !== undefined) used.add('window_max');
    if (a.greetings?.length) used.add('greetings');
    if (a.retrieval) used.add('retrieval');
    if (recursionOn(a.scan) || a.recursion) used.add('recursion');
    const slot = e.placement?.slot;
    if (!slot || CHARACTER_SLOTS.has(slot)) continue;
    if (slot === 'at_depth') used.add('at_depth');
    else if (slot === 'named') used.add('named');
    else if (AN_SLOTS.has(slot)) used.add('author_note');
    else if (EXAMPLE_SLOTS.has(slot)) used.add('example_slots');
    else if (APPEND_SLOTS.has(slot)) used.add('append_slots');
    else used.add('other_slots');
  }
  return Object.keys(LORE_FEATURES).filter((f) => used.has(f));
}

/** Lowest Lore profile that reads the book as intended (Lore §4.1), with "+ State" when it needs MORS State (0.2). */
export function loreProfile(features, book) {
  const state = features.some((f) => STATE_FEATURES.has(f)) ? ' + State' : '';
  const base = features.filter((f) => !STATE_FEATURES.has(f));
  const keywordOnly = new Set(['secondary', 'secondary_logic', 'prefix', 'window_min', 'window_max', 'greetings',
    'budget_book', 'max_entries', 'retrieval']);
  if (base.some((f) => !keywordOnly.has(f))) return `Extended${state}`;
  const usesActivation = (book.entries ?? []).some((e) => e.activation && e.activation.mode !== 'manual') || book.scan;
  if (usesActivation || base.some((f) => f !== 'retrieval')) return `Keyword${state}`;
  return `Core${state}`;
}

/** Per engine: how many used features are yes / partly / no / unknown. */
export function engineSummary(features) {
  return ENGINES.map((name, i) => {
    const counts = { yes: 0, partly: 0, no: 0, '?': 0 };
    const missing = [];
    const partial = [];
    for (const f of features) {
      const s = LORE_FEATURES[f].support[i];
      counts[s]++;
      if (s === 'no') missing.push(LORE_FEATURES[f].label);
      if (s === 'partly') partial.push(LORE_FEATURES[f].label);
    }
    const verdict = counts.no ? 'loses' : counts.partly ? 'partly' : counts['?'] ? 'unknown' : 'full';
    return { name, verdict, counts, missing, partial };
  });
}
