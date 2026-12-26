// SPDX-License-Identifier: Apache-2.0
// What an agent following the creator skill on a real preset found unclear or misleading (a CC0 preset with
// sections, "pick one" headers, a card macro and a second prompt list), reduced to a small original fixture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertToMors, convertToSillyTavern, checkText } from '../src/index.js';
import { suggestChoices } from '../src/choices.js';
import { compareWithOriginal } from '../src/against.js';
import { compareWithSource, blocksThatRun } from '../src/runs.js';

const prompt = (identifier, name, content, extra = {}) => ({ identifier, name, system_prompt: false, marker: false, role: 'system', content, ...extra });
const markerOf = (identifier, name) => ({ identifier, name, system_prompt: true, marker: true });
const st = () => ({
  temperature: 0.8,
  new_chat_prompt: '[A new crossing begins]',
  new_group_chat_prompt: '[A new crossing begins]',
  prompts: [
    prompt('h_voice', '❗[🔊 = Pick One Max] ❗', ''),
    prompt('v_plain', '🔊Plain Voice', '<Voice>Plain and quiet.</Voice>'),
    prompt('v_salt', '🔊Salt Voice', '<Voice>Salt-worn and wry.</Voice>'),
    prompt('h_cards', '❗[🎴 = ALWAYS ENABLE] ❗', ''),
    prompt('c_card', '🎴Character Card', '<Card>\n{{description}}\n{{charInstruction}}\n</Card>'),
    prompt('c_user', '🎴User Card', '<User>{{persona}}</User>'),
    prompt('h_rest', "❗[DON'T TOUCH ANYTHING BELOW] ❗", ''),
    prompt('wi_start', 'World Info Start', '<Lore>'),
    markerOf('worldInfoBefore', 'World Info (before)'),
    markerOf('worldInfoAfter', 'World Info (after)'),
    prompt('wi_end', 'World Info End', '</Lore>'),
    markerOf('dialogueExamples', 'Chat Examples'),
    markerOf('chatHistory', 'Chat History'),
    prompt('extra', 'Ferry Rules', '{{charPrompt}} and {{oddMacro}}'),
    { identifier: 'jailbreak', name: 'Post-History Instructions', system_prompt: true, role: 'system', content: '' },
  ],
  prompt_order: [
    { character_id: 100000, order: [{ identifier: 'chatHistory', enabled: true }, { identifier: 'worldInfoBefore', enabled: true }] },
    {
      character_id: 100001,
      order: [
        ['h_voice', false], ['v_plain', false], ['v_salt', true], ['h_cards', false], ['c_card', true], ['c_user', true],
        ['ghost-on', true], ['ghost-off', false],
        ['h_rest', false], ['wi_start', true], ['worldInfoBefore', true], ['worldInfoAfter', true], ['wi_end', true],
        ['dialogueExamples', true], ['chatHistory', false], ['extra', true], ['jailbreak', false],
      ].map(([identifier, enabled]) => ({ identifier, enabled })),
    },
  ],
});
const text = () => JSON.stringify(st());
const convert = () => convertToMors(text(), { filename: 'Ferry.json' });
const block = (doc, id) => doc.blocks.find((b) => b.id === id);
const note = (r, code) => r.notes.find((n) => n.code === code);

test('card macros read the card prompts (Preset §7.3); a literal macro names its blocks', () => {
  const r = convert();
  assert.equal(r.check.verdict, 'pass', JSON.stringify(r.check.items.filter((i) => i.level !== 'note')));
  assert.equal(block(r.output, 'character_card').content, '<Card>\n{{ card.description }}\n{{ card.post_history }}\n</Card>');
  assert.match(block(r.output, 'ferry_rules').content, /^\{\{ card\.system_prompt \}\} and \{\{#raw\}\}\{\{oddMacro\}\}\{\{\/raw\}\}$/);
  assert.deepEqual(note(r, 'card_prompts').entries, ['{{charInstruction}}', '{{charPrompt}}']);
  const lost = note(r, 'unknown_macro');
  assert.deepEqual(lost.entries, ['{{oddMacro}}']);
  assert.deepEqual(lost.where, ['{{oddMacro}} in "Ferry Rules" (on by default)']);
});

test('prompt lists: the converted one and the kept ones are named, and the others come back on export', () => {
  const r = convert();
  assert.deepEqual(note(r, 'other_orders').entries, ['converted: 100001 (17 prompts)', 'kept: 100000 (2 prompts)']);
  const native = r.output.native['sillytavern@1.20.1'];
  assert.deepEqual(native.other_prompt_orders, [st().prompt_order[0]]);
  const back = convertToSillyTavern(JSON.stringify(r.output)).output;
  assert.deepEqual(back.prompt_order.map((o) => o.character_id), [100001, 100000]);
  assert.deepEqual(back.prompt_order[1], st().prompt_order[0]);
});

test('names in the list without a prompt: switched on is lost, switched off is not', () => {
  const r = convert();
  assert.deepEqual(note(r, 'missing_prompt').entries, ['ghost-on']);
  assert.equal(note(r, 'missing_prompt').kind, 'lost');
  assert.deepEqual(note(r, 'missing_prompt_off').entries, ['ghost-off']);
  assert.equal(note(r, 'missing_prompt_off').kind, 'info');
});

test('a section runs to the next header; placeholders keep their switches; what comes with them follows', () => {
  const { output: doc } = convert();
  for (const id of ['world_info_start', 'lore_before', 'lore_after', 'world_info_end', 'examples', 'history', 'ferry_rules', 'jailbreak']) {
    assert.equal(block(doc, id).group, 'don_t_touch_anything_below', id);
  }
  assert.deepEqual(block(doc, 'lore_before').toggle, { default: true });
  assert.deepEqual(block(doc, 'examples').toggle, { default: true });
  assert.deepEqual(block(doc, 'history').toggle, { default: false });
  assert.equal(block(doc, 'new_chat').when, 'opt.history');
  assert.equal(block(doc, 'lore_before_examples').when, 'opt.examples');
  // switched off as in the list: no history, no new-chat line
  const runs = blocksThatRun(doc);
  assert.equal(runs.get('history'), false);
  assert.equal(runs.get('new_chat'), false);
  assert.equal(runs.get('lore_before_examples'), true);
  // and the history switch with its new-chat line comes back as one SillyTavern switch
  const back = convertToSillyTavern(JSON.stringify(doc), { selection: { history: true } }).output;
  assert.equal(back.new_chat_prompt, '[A new crossing begins]');
  assert.equal(back.prompt_order[0].order.find((o) => o.identifier === 'chatHistory').enabled, true);
});

test('choice suggestions: no placeholders or empty slots, no "keep" headers, and a label only when the header names a topic', () => {
  const { output: doc } = convert();
  const s = suggestChoices(doc);
  assert.deepEqual(s.map((c) => c.blocks.map((b) => b.id)), [['plain_voice', 'salt_voice']]);
  assert.equal(s[0].label, '[🔊 = Pick One Max]');
  assert.equal(s[0].option, 'choice');
  assert.ok(s[0].evidence.some((e) => /names no topic: ask the author for a label/.test(e)));
  // a header that names its topic keeps the short label
  const named = JSON.parse(JSON.stringify(doc));
  named.groups.find((g) => g.id === 'pick_one_max').label = '── Narrator voice: pick one ──';
  const t = suggestChoices(named);
  assert.equal(t[0].label, 'Narrator voice');
  assert.equal(t[0].option, 'narrator_voice');
});

test('--against repeats what the conversion lost; --runs gives its denominators', () => {
  const { output: doc } = convert();
  const r = compareWithOriginal(doc, text(), { filename: 'Ferry.json' });
  assert.equal(r.changed.length + r.removed.length + r.added.length, 0);
  assert.deepEqual(r.lost.map((n) => n.code), ['missing_prompt', 'unknown_macro']);
  assert.deepEqual(r.lost[1].where, ['{{oddMacro}} in "Ferry Rules" (on by default)']);
  const src = compareWithSource(doc);
  assert.equal(src.listed, 17);
  assert.deepEqual(src.not_compared, { headings: 3, empty: 0, missing: 2 });
  assert.deepEqual(src.added, ['lore_before_examples', 'lore_after_examples', 'new_chat', 'authors_note']);
  assert.equal(src.added_running, 3);
  assert.equal(checkText(JSON.stringify(doc)).verdict, 'pass');
});

test('a SillyTavern regex export is recognised and points to its preset; a preset without regex scripts says where they are', () => {
  const pack = [{ scriptName: 'Hide ooc', findRegex: '/\\(OOC:.*?\\)/g', replaceString: '', placement: [2] }];
  const r = checkText(JSON.stringify(pack));
  assert.equal(r.kind, 'st-regex');
  assert.ok(r.items.some((i) => i.code === 'format.st_regex' && /Hide ooc/.test(i.detail)));
  assert.equal(checkText(JSON.stringify(pack[0])).kind, 'st-regex');
  const bare = convertToMors(text(), { filename: 'Ferry.json' });
  assert.ok(bare.notes.some((n) => n.code === 'no_regex'));
  const withPack = convertToMors(text(), { filename: 'Ferry.json', regex: [JSON.stringify(pack)] });
  assert.ok(!withPack.notes.some((n) => n.code === 'no_regex'));
  assert.ok(withPack.notes.some((n) => n.code === 'regex_added'));
  assert.equal(withPack.output.transforms.length, 1);
});
