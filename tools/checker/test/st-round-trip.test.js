// SPDX-License-Identifier: Apache-2.0
// SillyTavern -> MORS -> SillyTavern with the reduced cases of issue #5. Expected SillyTavern output was taken from
// SillyTavern 1.20.1's own macro engine (default engine), run on the original and on the round-tripped preset.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertToMors, convertToSillyTavern, checkText } from '../src/index.js';

/** A chat completion preset with these prompts switched on, in this order, before the chat history. */
function preset(prompts, extra = {}) {
  const ps = prompts.map((content, k) => ({ identifier: `p${k}`, name: `P${k}`, role: 'system', content, system_prompt: false, marker: false }));
  return {
    ...extra,
    prompts: [...ps, { identifier: 'chatHistory', name: 'Chat History', system_prompt: true, marker: true }],
    prompt_order: [{ character_id: 100001, order: [...ps.map((p) => ({ identifier: p.identifier, enabled: true })), { identifier: 'chatHistory', enabled: true }] }],
  };
}
function roundTrip(prompts, extra) {
  const m = convertToMors(JSON.stringify(preset(prompts, extra)), { filename: 'Repro.json' });
  assert.equal(m.check.verdict, 'pass', JSON.stringify(m.check.items.filter((i) => i.level === 'error')));
  const back = convertToSillyTavern(m.text);
  const text = (id) => back.output.prompts.find((p) => p.identifier === id)?.content;
  return { mors: m.output, morsNotes: m.notes, st: back.output, notes: back.notes, text };
}
const vars = (doc) => Object.fromEntries((doc.variables ?? []).map((v) => [v.name, v.scope]));
const codes = (notes) => notes.map((n) => n.code);

test('1. addvar after setvar in the same turn is a turn value, not chat state', () => {
  const r = roundTrip(['{{setvar::t0::A}}', '{{addvar::t0::B}}', '[{{getvar::t0}}]']);
  assert.equal(vars(r.mors).t0, 'turn');
  assert.equal(r.text('p2'), '[AB]');
});

test('2. {{#if {{.x == v}}}} is a condition, compared as SillyTavern does (quotes included)', () => {
  const r = roundTrip(['{{setvar::pov::1}}', 'with {{#if {{.pov == "1"}}}}first person{{/if}}, end', 'and {{#if {{.pov == 1}}}}first person{{/if}}, end']);
  const block = (id) => r.mors.blocks.find((b) => b.id === id || b.title === id);
  assert.match(block('P1').content, /\{\{#if text\(turn\.pov\) == '"1"'\}\}first person\{\{\/if\}\}/);
  assert.ok(!codes(r.morsNotes).includes('unknown_macro'));
  // SillyTavern compares the variable with the text "1" in quotes: false
  assert.equal(r.text('p1'), 'with , end');
  assert.equal(r.text('p2'), 'and first person, end');
});

test('3. a variable read above the prompt that sets it stays a SillyTavern variable (state level S1)', () => {
  const r = roundTrip(['Voice: [{{getvar::voice}}]', '{{setvar::voice::Ligotti}}']);
  assert.equal(vars(r.mors).voice, 'chat');
  assert.equal(r.text('p0'), 'Voice: [{{getvar::voice}}]');
  assert.equal(r.text('p1'), '{{setvar::voice::Ligotti}}');
  assert.ok(codes(r.notes).includes('chat_state'));
});

test('4. a value holding {{user}} keeps it', () => {
  const r = roundTrip(['{{setvar::a::Ban {{user}} echo}}', '[{{getvar::a}}]']);
  assert.equal(r.text('p1'), '[Ban {{user}} echo]');
});

test('5. a variable name built from another variable reads the variable it names', () => {
  const r = roundTrip(['{{setvar::turn::1}}{{setvar::ft_1::COLD OPEN}}', '[{{getvar::ft_{{getvar::turn}}}}]']);
  assert.ok(!Object.keys(vars(r.mors)).some((v) => v.includes('getvar')));
  assert.ok(codes(r.morsNotes).includes('dynamic_name'));
  assert.equal(r.text('p1'), '[COLD OPEN]');
});

test('6. an unclosed {{trim} is text, and the macros after it still work', () => {
  const r = roundTrip(['{{// note }}{{trim}\n{{setvar::a::T}}', '[{{getvar::a}}]']);
  assert.equal(r.text('p1'), '[T]');
  assert.match(r.text('p0'), /^\{\{trim\}$/);
});

test('7. a comment that mentions a macro ends at its own closing braces', () => {
  const r = roundTrip(['{{// tip about {{user}}. Tail text. }}BODY']);
  assert.equal(r.text('p0'), 'BODY');
});

test('8. a regex replacement with macros MORS cannot run comes back as it was', () => {
  const script = { id: 'r1', scriptName: 'Keys', findRegex: '/x/g', replaceString: '{{setvar::K::1}}{{getvar::K}}', placement: [2], disabled: false,
    markdownOnly: false, promptOnly: false, runOnEdit: true, substituteRegex: 0, trimStrings: [] };
  const r = roundTrip(['Hello.'], { extensions: { regex_scripts: [script] } });
  const back = r.st.extensions.regex_scripts.find((s) => s.scriptName === 'Keys');
  assert.equal(back.replaceString, '{{setvar::K::1}}{{getvar::K}}');
  assert.equal(back.id, 'r1');
});

test('9. the continue nudge is kept while continue prefill is on', () => {
  const r = roundTrip(['Hello.'], { continue_prefill: true, continue_nudge_prompt: '[Continue from: {{lastChatMessage}}]' });
  assert.ok(codes(r.morsNotes).includes('continue_nudge_kept'));
  assert.ok(!r.mors.blocks.some((b) => b.on?.includes('continue')));
  assert.equal(r.st.continue_nudge_prompt, '[Continue from: {{lastChatMessage}}]');
  assert.equal(r.st.continue_prefill, true);
});

test('11. the switched-on count reads the 100001 prompt list', () => {
  const p = preset(['A', 'B']);
  p.prompt_order.unshift({ character_id: 100000, order: [{ identifier: 'p0', enabled: true }] });
  p.prompt_order[1].order[1].enabled = false;
  const stats = checkText(JSON.stringify(p), { filename: 'x.json' }).summary.stats;
  assert.ok(stats.includes('2 switched on'), stats.join(', '));
});

test('SillyTavern trims macro arguments; {{#setvar}} keeps its spaces', () => {
  const r = roundTrip(['{{setvar::y::\n- one\n}}{{addvar::y::\n- two}}', '{{#setvar::z}}\n z \n{{/setvar}}', '[{{getvar::y}}][{{getvar::z}}]']);
  assert.equal(r.text('p2'), '[- one- two][\n z \n]');
});

test('a scoped setvar holding an inline setvar pairs with its own closing tag', () => {
  const r = roundTrip(['{{#setvar::outer}}{{setvar::inner::{{char}}}}A{{/setvar}}', '[{{getvar::outer}}|{{getvar::inner}}]']);
  assert.equal(r.text('p1'), '[A|{{char}}]');
});

test('{{setvar::x}} without a value stays text, as in SillyTavern', () => {
  const r = roundTrip(['a{{setvar::onlyname}}b']);
  assert.equal(r.text('p0'), 'a{{setvar::onlyname}}b');
});

test('turn values built inside conditions on chat state become SillyTavern variables, reset every generation', () => {
  const r = roundTrip(['Mood: {{getvar::mood}}', '{{setvar::line::No mood.}}{{if .mood}}{{setvar::line::Mood is {{getvar::mood}}.}}{{/if}}[{{getvar::line}}]', '{{setvar::mood::calm}}']);
  assert.equal(vars(r.mors).mood, 'chat');
  assert.equal(vars(r.mors).line, 'turn');
  assert.ok(codes(r.notes).includes('turn_vars_st'));
  assert.equal(r.text('p1'), '{{setvar::line::No mood.}}{{#if .mood}}{{setvar::line::Mood is {{getvar::mood}}.}}{{/if}}[{{getvar::line}}]');
  const init = r.st.prompts.find((p) => p.identifier === 'mors_chat_defaults');
  assert.equal(init.content, '{{setvar::line::}}');
  assert.equal(r.st.prompt_order[0].order[0].identifier, 'mors_chat_defaults');
});

test('a tracker script (setvar from the reply) becomes a MORS capture, and a capture becomes a tracker script', () => {
  const tracker = { id: 'mood-id', scriptName: 'Mood tracker', findRegex: '/\\[MOOD: ([^\\]\\n]{1,40})\\]/g', replaceString: '{{setvar::mood::$1}}',
    placement: [2], disabled: false, markdownOnly: false, promptOnly: false, runOnEdit: true, substituteRegex: 0, trimStrings: [] };
  const keep = { ...tracker, id: 'place-id', scriptName: 'Place tracker', findRegex: '/\\[PLACE: ([^\\]\\n]{1,40})\\]/g', replaceString: '{{match}}{{setvar::place::$1}}' };
  const r = roundTrip(['Mood: {{getvar::mood}}; place: {{getvar::place}}'], { extensions: { regex_scripts: [tracker, keep] } });
  assert.deepEqual(r.mors.captures.map((c) => [c.pattern, c.ops, c.strip]), [
    ['\\[MOOD: ([^\\]\\n]{1,40})\\]', [{ op: 'set', var: 'chat.mood', value: '$1' }], undefined],
    ['\\[PLACE: ([^\\]\\n]{1,40})\\]', [{ op: 'set', var: 'chat.place', value: '$1' }], false],
  ]);
  assert.ok(!r.mors.transforms);
  assert.ok(codes(r.morsNotes).includes('regex_capture'));
  const back = r.st.extensions.regex_scripts;
  assert.deepEqual(back.map((s) => [s.id, s.scriptName, s.replaceString, s.placement, s.markdownOnly, s.promptOnly]), [
    ['mood-id', 'Mood tracker', '{{#setvar::mood}}$1{{/setvar}}', [2], false, false],
    ['place-id', 'Place tracker', '{{match}}{{#setvar::place}}$1{{/setvar}}', [2], false, false],
  ]);
  assert.ok(codes(r.notes).includes('captures_st'));
});

test('captures SillyTavern cannot repeat safely while streaming stay out, and a condition on chat state wraps the change', () => {
  const doc = {
    format: 'mors.preset', version: '0.1', id: 'test.captures', name: 'Captures',
    variables: [{ name: 'mood', scope: 'chat', default: '' }, { name: 'gold', scope: 'chat', type: 'number', default: 0 }, { name: 'awake', scope: 'chat', default: 'yes' }],
    blocks: [{ id: 'a', content: 'Mood {{ chat.mood }}, gold {{ chat.gold }}.' }, { id: 'history', source: { from: 'history' } }],
    captures: [
      { id: 'mood', pattern: '\\[MOOD: ([a-z]+)\\]', ops: [{ op: 'set', var: 'chat.mood', value: '$1' }], when: 'chat.awake' },
      { id: 'gold', pattern: '\\[GOLD: \\+(\\d+)\\]', ops: [{ op: 'add', var: 'chat.gold', value: '$1' }] },
    ],
  };
  const r = convertToSillyTavern(doc);
  const scripts = r.output.extensions.regex_scripts;
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].replaceString, '{{#if .awake}}{{#setvar::mood}}$1{{/setvar}}{{/if}}');
  assert.deepEqual(r.notes.find((n) => n.code === 'capture_ops_lost').entries, ['gold']);
  assert.deepEqual(r.notes.find((n) => n.code === 'capture_when').entries, ['mood']);
});
