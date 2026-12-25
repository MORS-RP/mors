// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { convertToMors, convertToSillyTavern, convertToCardBook, checkText, ST_SETTINGS_DEFAULTS as S } from '../src/index.js';
import { parseStRegexKey } from '../src/convert/sillytavern-lore.js';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const here = fileURLToPath(new URL('./fixtures/', import.meta.url));
const read = (p) => readFileSync(p, 'utf8');
const codes = (notes) => notes.map((n) => n.code);
const harbor = () => {
  const spec = read(`${repo}spec/lore/0.1/spec.md`);
  return spec.slice(spec.indexOf('## 10. Example')).match(/```json\n([\s\S]*?)```/)[1];
};

test('SillyTavern World Info -> MORS: a valid book, every loss named', () => {
  const r = convertToMors(read(`${here}st-worldinfo-full.json`), { filename: 'Lighthouse.json' });
  assert.equal(r.filename, 'Lighthouse.mors.json');
  assert.equal(r.output.book.name, 'Lighthouse');
  assert.equal(r.check.verdict, 'pass', JSON.stringify(r.check.items.filter((i) => i.level !== 'note')));
  assert.equal(r.check.counts.warning, 0);
  for (const c of ['whole_words_kept_loose', 'regex_sticky_flag', 'regex_secondary', 'group_both_rules', 'delay_until_recursion',
    'generation_triggers', 'character_filter', 'automation', 'character_source', 'other_sources', 'outlet_without_name',
    'priority_from_order', 'st_settings', 'st_budget']) assert.ok(codes(r.notes).includes(c), c);
  const byTitle = Object.fromEntries(r.output.entries.map((e) => [e.title, e]));
  assert.deepEqual(r.output.scan, { depth: 2, include_names: true, whole_words: true, max_recursion: 'unlimited' });
  // AND ALL secondary, multi-word key kept loose
  assert.equal(byTitle.Keeper.activation.secondary.logic, 'and_all');
  assert.deepEqual(byTitle.Keeper.activation.triggers[0].keys, ['keeper', { text: 'old Tomas', whole_words: false }]);
  // Cyrillic keys: SillyTavern's whole-word check never held them to word boundaries
  assert.deepEqual(byTitle['Котик'].activation.triggers[0].keys, [{ text: 'кот', whole_words: false }, { text: 'смотритель', whole_words: false }]);
  const storm = byTitle.Storm;
  assert.deepEqual(storm.placement, { slot: 'at_depth', depth: 2, role: 'user' });
  assert.equal(storm.activation.probability, 0.6);
  assert.deepEqual(storm.activation.window, { min_messages: 4 });
  assert.deepEqual(storm.activation.timing, { sticky: 2, cooldown: 1 });
  // its group has a "prioritize inclusion" entry, so every member picks by order; the flag comes back on export
  assert.deepEqual(storm.activation.group, { names: ['weather'], weight: 30, select: 'order' });
  assert.ok(codes(r.notes).includes('group_override_mixed'));
  assert.equal(storm.extensions['x-st'].groupOverride, false);
  assert.equal(byTitle['Harbour rules'].activation.mode, 'always');
  assert.equal(byTitle['Harbour rules'].activation.budget_exempt, true);
  assert.deepEqual(byTitle['Harbour rules'].placement, { slot: 'author_note_top' });
  assert.deepEqual(byTitle.Smugglers.activation.recursion, { triggerable_by_lore: false, can_trigger: false });
  assert.deepEqual(byTitle['Secret room'].placement, { slot: 'named', name: 'secrets' });
  assert.equal(byTitle['Broken outlet'].enabled, false);
  const tides = byTitle.Tides;
  assert.equal(tides.activation.retrieval, true);
  assert.deepEqual(tides.activation.scan, { depth: 6, whole_words: false });
  assert.deepEqual(tides.activation.triggers[0].keys, [{ text: 'tide', case_sensitive: true }]);
  assert.equal(byTitle['Old notes'].enabled, false);
  assert.equal(byTitle['Old notes'].activation.secondary, undefined);
  assert.equal(byTitle.Lighthouse.priority, 120);
});

test('SillyTavern -> MORS -> SillyTavern keeps every setting except the announced losses', () => {
  const orig = JSON.parse(read(`${here}st-worldinfo-full.json`));
  const back = convertToSillyTavern(convertToMors(orig, { filename: 'x.json' }).text).output;
  // Global settings become explicit per entry; compare what SillyTavern would actually use.
  const eff = (e) => ({ ...e, scanDepth: e.scanDepth ?? S.depth, caseSensitive: e.caseSensitive ?? S.caseSensitive,
    matchWholeWords: e.matchWholeWords ?? S.matchWholeWords, useGroupScoring: e.useGroupScoring ?? S.useGroupScoring,
    group: String(e.group ?? '').split(',').map((g) => g.trim()).filter(Boolean).join(',') });
  const diffs = [];
  for (const [uid, o] of Object.entries(orig.entries)) {
    const a = eff(o);
    const b = eff(back.entries[uid]);
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) diffs.push(`${o.comment}.${k}`);
    }
  }
  assert.deepEqual(diffs, ['Storm.key']); // the y flag (regex_sticky_flag)
});

test('MORS -> SillyTavern: Harbor Town', () => {
  const r = convertToSillyTavern(harbor());
  assert.equal(r.filename, 'Harbor Town.json');
  const e = Object.values(r.output.entries);
  const mill = e.find((x) => x.comment === 'The Old Mill');
  assert.deepEqual(mill.key, ['mill', 'miller']);
  assert.deepEqual(mill.keysecondary, ['windmill']);
  assert.equal(mill.selectiveLogic, 2); // NOT ANY
  assert.equal(mill.scanDepth, 4);
  assert.equal(mill.matchWholeWords, true);
  assert.equal(mill.caseSensitive, false);
  const ghosts = e.find((x) => x.comment === 'Ghosts');
  assert.equal(ghosts.position, 4);
  assert.equal(ghosts.depth, 2);
  assert.equal(ghosts.probability, 50);
  for (const c of ['tags_lost', 'priority_lost', 'parent_lost', 'st_set_these', 'st_explicit']) assert.ok(codes(r.notes).includes(c), c);
  assert.deepEqual(r.settings, ['Recursive scan: on', 'Max recursion steps: 3', 'Include names: on']);
});

test('MORS keys SillyTavern cannot express become equivalent regex keys', () => {
  const book = {
    format: 'mors.lore', version: '0.1', book: { name: 'Keys' }, scan: { whole_words: true },
    entries: [{ id: 'cat', content: 'A cat.', activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: [
      'кот', { text: 'Port', case_sensitive: true }, 'harbor', { text: 'harb', prefix: true }, 'old mill'] }] } }],
  };
  assert.equal(checkText(JSON.stringify(book)).verdict, 'pass');
  const r = convertToSillyTavern(book);
  const keys = r.output.entries[0].key;
  assert.ok(codes(r.notes).includes('keys_as_regex'));
  assert.equal(keys[2], 'harbor'); // a Latin word: SillyTavern's own whole-word check is enough
  const toRe = (k) => { const m = parseStRegexKey(k); assert.ok(m, k); return new RegExp(m.pattern, m.flags); };
  const cat = toRe(keys[0]);
  assert.ok(cat.test('кот сидит') && cat.test('Кот!') && !cat.test('котик'));
  const port = toRe(keys[1]);
  assert.ok(port.test('the Port') && !port.test('the port') && !port.test('Portal'));
  const harb = toRe(keys[3]);
  assert.ok(harb.test('harbour') && harb.test('Harbor') && !harb.test('the dharb'));
  const mill = toRe(keys[4]);
  assert.ok(mill.test('the old mill.') && !mill.test('bold milling'));
});

test('a MORS book survives MORS -> SillyTavern -> MORS', () => {
  const r1 = convertToSillyTavern(harbor());
  const r2 = convertToMors(r1.output, { filename: 'Harbor Town.json', settings: { depth: 4, maxRecursionSteps: 3 } });
  assert.equal(r2.check.verdict, 'pass');
  const mill = r2.output.entries.find((e) => e.title === 'The Old Mill');
  assert.deepEqual(mill.activation.triggers, [{ type: 'keyword', keys: ['mill', 'miller'] }]);
  assert.deepEqual(mill.activation.secondary, { logic: 'not_any', keys: ['windmill'] });
  assert.equal(r2.output.scan.max_recursion, 2);
  assert.equal(r2.output.scan.depth, 4);
});

test('card lorebooks and SillyTavern settings', () => {
  const r = convertToMors(read(`${here}card-v2.json`));
  assert.equal(r.output.book.name, 'Ferry lore');
  assert.equal(r.filename, 'Ferry lore.mors.json');
  assert.ok(codes(r.notes).includes('card_settings_ignored'));
  const toll = r.output.entries.find((e) => e.content.includes('toll'));
  assert.deepEqual(toll.activation.window, { min_messages: 3 });
  // extensions.position (1 = after) wins over "position": "before_char", as in SillyTavern's convertCharacterBook
  assert.equal(r.output.entries[0].placement, undefined);
  assert.equal(r.check.verdict, 'pass');

  const off = convertToMors(read(`${here}st-worldinfo.json`), { settings: { recursive: false, matchWholeWords: false, depth: 5 } });
  assert.deepEqual(off.output.scan, { depth: 5, include_names: true, whole_words: false, max_recursion: 0 });
  const keeper = off.output.entries.find((e) => e.title === 'Keeper');
  assert.deepEqual(keeper.activation.triggers[0].keys, ['keeper']);
});

test('regex keys are read exactly as SillyTavern reads them', () => {
  assert.deepEqual(parseStRegexKey('/storm/i'), { pattern: 'storm', flags: 'i' });
  assert.equal(parseStRegexKey('/a/b/'), null); // an unescaped slash: a plain key in SillyTavern
  assert.equal(parseStRegexKey('/[/'), null);
  assert.deepEqual(parseStRegexKey('/a\\/b/'), { pattern: 'a\\/b', flags: '' });
  assert.equal(parseStRegexKey('storm'), null);
});

test('the report offers the right conversion', () => {
  assert.deepEqual(checkText(read(`${here}st-worldinfo.json`)).conversions, ['mors']);
  assert.deepEqual(checkText(read(`${here}card-v2.json`)).conversions, ['mors']);
  assert.deepEqual(checkText(harbor()).conversions, ['sillytavern']);
  assert.deepEqual(checkText(read(`${here}broken-lore.json`)).conversions, []);
});

test('MORS lorebook -> Character Card V3 lorebook -> MORS keeps every entry', () => {
  const m1 = convertToMors(read(`${here}st-worldinfo-full.json`), { filename: 'Lighthouse.json' });
  const card = convertToCardBook(m1.text);
  assert.equal(card.output.spec, 'lorebook_v3');
  assert.equal(card.filename, 'Lighthouse.card-lorebook.json');
  assert.equal(card.output.data.scan_depth, 2);
  assert.equal(card.output.data.recursive_scanning, true);
  assert.ok(card.output.data.entries.every((e) => e.use_regex === false && Array.isArray(e.keys)));
  assert.ok(codes(card.notes).includes('card_book'));
  const check = checkText(card.text);
  assert.deepEqual([check.kind, check.label, check.conversions], ['card-book', 'Character Card V3 lorebook', ['mors']]);
  const m2 = convertToMors(card.text, { filename: 'x.json' });
  assert.equal(m2.check.verdict, 'pass');
  // the card carries each entry's scan depth explicitly (2, the book's own), and SillyTavern's UI-only addMemo is not
  // a card field; everything else comes back as it was
  const norm = (e) => {
    const c = structuredClone(e);
    if (c.activation?.scan?.depth === 2) { delete c.activation.scan.depth; if (!Object.keys(c.activation.scan).length) delete c.activation.scan; }
    if (c.extensions?.['x-st']) delete c.extensions['x-st'].addMemo;
    return c;
  };
  assert.deepEqual(m2.output.entries.map(norm), m1.output.entries.map(norm));
});

test('a Card V2 lorebook comes back as the same card entries', () => {
  const orig = JSON.parse(read(`${here}card-v2.json`)).data.character_book;
  const back = convertToCardBook(convertToMors(read(`${here}card-v2.json`), { filename: 'card.json' }).text).output.data;
  // SillyTavern trusts extensions.position over the card's own position, and so does the conversion
  const pick = (e) => ({ keys: e.keys, content: e.content, order: e.insertion_order, enabled: e.enabled !== false,
    position: e.extensions?.position ?? (e.position === 'before_char' ? 0 : 1), constant: Boolean(e.constant) });
  assert.deepEqual(back.entries.map(pick), orig.entries.map(pick));
});

test('Card V3 decorators are read as SillyTavern reads them, kept for the way back', () => {
  const entry = (uid, content, extra = {}) => ({ uid, key: ['bell'], keysecondary: [], comment: `e${uid}`, content, constant: false, selective: true, order: 100, position: 1, disable: false, ...extra });
  const wi = { entries: {
    0: entry(0, '@@activate\nThe bell rings.'),
    1: entry(1, '@@dont_activate\nNever sent.', { constant: true }),
    2: entry(2, '@@depth 4\n@@activate_only_after 3\nThe tide turns.'),
    3: entry(3, '@@scan_depth 2\n@@@activate\nFallback activates.'),
    4: entry(4, '@@@activate\nA lone fallback is skipped.'),
    5: entry(5, '@@activate'),
    6: entry(6, 'No decorators here.\n@@activate'),
  }, scan_depth: 100, recursive_scanning: false, token_budget: 12288 };
  const r = convertToMors(JSON.stringify(wi), { filename: 'bells.json' });
  assert.equal(r.check.verdict, 'pass', JSON.stringify(r.check.items.filter((i) => i.level === 'error')));
  const e = Object.fromEntries(r.output.entries.map((x) => [x.id, x]));
  assert.equal(e[0].content, 'The bell rings.');
  assert.equal(e[0].activation.mode, 'always');
  assert.deepEqual(e[0].extensions['x-ccv3'].decorators, ['@@activate']);
  assert.equal(e[1].enabled, false, '@@dont_activate wins over constant in SillyTavern');
  assert.equal(e[1].content, 'Never sent.');
  assert.equal(e[2].content, 'The tide turns.');
  assert.equal(e[2].activation.mode, 'triggered');
  assert.deepEqual(e[2].extensions['x-ccv3'].decorators, ['@@depth 4', '@@activate_only_after 3']);
  assert.equal(e[3].activation.mode, 'always', 'an unknown decorator lets its @@@ fallback be read');
  assert.equal(e[4].activation.mode, 'triggered', 'a @@@ line after nothing unknown is skipped');
  assert.equal(e[4].content, 'A lone fallback is skipped.');
  assert.equal(e[5].content, '@@activate', 'with no other line SillyTavern leaves the text as it is');
  assert.equal(e[5].activation.mode, 'always');
  assert.equal(e[6].content, 'No decorators here.\n@@activate');
  assert.equal(e[6].extensions?.['x-ccv3'], undefined);
  const n = Object.fromEntries(r.notes.map((x) => [x.code, x.entries]));
  assert.ok(n.decorator_activate.includes('e0'));
  assert.ok(n.decorator_dont_activate.includes('e1'));
  assert.ok(n.decorators_ignored.includes('e2'));
  assert.ok(n.decorators_would_limit.includes('e2'));
  assert.ok(!(n.decorators_would_limit ?? []).includes('e0'));
  assert.deepEqual(n.file_settings_ignored, ['scan_depth: 100 (--st-depth 100)', 'recursive_scanning: false (--st-recursive off)', 'token_budget: 12288']);

  // the way back: decorator lines return to the text, and SillyTavern's own flags are as they were
  const back = convertToSillyTavern(r.text).output.entries;
  const b = Object.fromEntries(Object.values(back).map((x) => [x.comment, x]));
  assert.equal(b.e0.content, '@@activate\nThe bell rings.');
  assert.equal(b.e0.constant, false);
  assert.equal(b.e1.content, '@@dont_activate\nNever sent.');
  assert.equal(b.e1.disable, false);
  assert.equal(b.e1.constant, true);
  assert.equal(b.e2.content, '@@depth 4\n@@activate_only_after 3\nThe tide turns.');
  // and into a card lorebook (Card V3), where the decorators belong
  const card = convertToCardBook(r.text).output;
  assert.equal(card.data.entries.find((x) => x.comment === 'e2').content, '@@depth 4\n@@activate_only_after 3\nThe tide turns.');
});
