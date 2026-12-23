// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkText, convertToMors, convertToSillyTavern, presetQuestions } from '../src/index.js';
import { parseTemplate, render } from '../src/template.js';
import { evaluate } from '../src/expr.js';

const here = fileURLToPath(new URL('./fixtures/', import.meta.url));
const root = fileURLToPath(new URL('../../../', import.meta.url));
const lanternText = readFileSync(`${root}examples/preset/lantern.json`, 'utf8');
const codes = (notes) => notes.map((n) => n.code);
const prompt = (file, id) => file.prompts.find((p) => p.identifier === id);
const enabled = (file, id) => file.prompt_order[0].order.find((o) => o.identifier === id)?.enabled;

test('a valid MORS preset offers the SillyTavern export', () => {
  const r = checkText(lanternText, { filename: 'lantern.json' });
  assert.equal(r.verdict, 'pass');
  assert.deepEqual(r.conversions, ['sillytavern']);
});

test('Lantern with the default answers becomes a working SillyTavern preset', () => {
  const r = convertToSillyTavern(lanternText);
  const f = r.output;
  assert.equal(r.kind, 'preset');
  assert.equal(r.filename, 'Lantern (MORS example).json');
  // every entry in the order has a prompt, and SillyTavern's standard prompts exist
  const ids = new Set(f.prompts.map((p) => p.identifier));
  for (const o of f.prompt_order[0].order) assert.ok(ids.has(o.identifier), o.identifier);
  for (const id of ['main', 'jailbreak', 'nsfw', 'enhanceDefinitions', 'worldInfoBefore', 'worldInfoAfter', 'charDescription', 'charPersonality',
    'scenario', 'personaDescription', 'dialogueExamples', 'chatHistory']) assert.ok(ids.has(id), id);
  assert.equal(f.prompt_order[0].character_id, 100001);
  // runtime values became SillyTavern macros; answers are built in
  assert.match(prompt(f, 'main').content, /You write \{\{char\}\}, every other person/);
  assert.match(prompt(f, 'main').content, /\{\{user\}\} belongs to the user/);
  assert.match(prompt(f, 'main').content, /The narration listens to The Cook\.$/);
  assert.equal(prompt(f, 'pov_third').content, 'Narrate in third person, past tense, one point of view per scene.');
  assert.equal(prompt(f, 'pov_second'), undefined);
  assert.equal(prompt(f, 'char_description').content, '<character name="{{char}}">\n{{description}}\n</character>');
  assert.equal(enabled(f, 'charDescription'), false);
  assert.equal(f.scenario_format, '<scenario>\n{{scenario}}\n</scenario>');
  assert.equal(f.personality_format, "{{char}}'s personality: {{personality}}");
  assert.equal(f.new_example_chat_prompt, '[Example of the style]');
  assert.match(prompt(f, 'greeting_rule').content, /\{\{pick::friend::traveller::stranger::night owl\}\}/);
  // depth placements and switches
  assert.equal(prompt(f, 'mood_state').injection_position, 1);
  assert.equal(prompt(f, 'mood_state').injection_depth, 0);
  assert.equal(enabled(f, 'planning'), false);
  assert.equal(prompt(f, 'jailbreak').content, 'Write about 250 words.');
  assert.equal(prompt(f, 'jailbreak').forbid_overrides, false);
  // the prompts SillyTavern adds by itself have their own fields
  assert.equal(f.continue_nudge_prompt, 'Continue exactly where the last reply stopped, without repeating it.');
  assert.equal(f.impersonation_prompt, "Write only {{user}}'s next turn, in the user's own voice and tense. Stop before anyone answers.");
  assert.equal(f.assistant_prefill, '{{random::The::Outside,::Somewhere near the hearth,}}');
  assert.equal(f.continue_prefill, false);
  assert.equal(f.openai_max_tokens, 900);
  // transforms became regex scripts
  const scripts = f.extensions.regex_scripts;
  assert.equal(scripts.length, 4);
  // the mood capture became a script on the model's replies that sets the chat variable and removes the tag
  assert.deepEqual([scripts[0].scriptName, scripts[0].replaceString, scripts[0].placement, scripts[0].markdownOnly, scripts[0].promptOnly],
    ['Capture: mood', '{{#setvar::mood}}$1{{/setvar}}', [2], false, false]);
  const sign = scripts.find((s) => s.scriptName === 'Signboard card');
  assert.equal(sign.findRegex, '/<sign>([^<]{1,300})<\\/sign>/g');
  assert.equal(sign.markdownOnly, true);
  assert.deepEqual(sign.placement, [2]);
  for (const c of ['baked', 'chat_state', 'assumed_condition', 'switches_live', 'wrapper_always', 'channel_lost', 'captures_st', 'capture_ops_lost', 'macro_lookalike']) {
    assert.ok(codes(r.notes).includes(c), c);
  }
});

test('answers change the baked text and placements', () => {
  const selection = { muses: ['cook', 'liar'], pov: 'second_present', planning: true, plan_place: 'last_user', language: 'Ukrainian', mood_tracker: false };
  const f = convertToSillyTavern(lanternText, { selection }).output;
  assert.equal(prompt(f, 'pov_third'), undefined);
  assert.match(prompt(f, 'pov_second').content, /addressing \{\{user\}\} as "you"/);
  assert.match(prompt(f, 'main').content, /The narration listens to The Cook and The Liar\./);
  assert.match(prompt(f, 'muse_notes').content, /The Liar assumes every stranger/);
  assert.equal(prompt(f, 'mood_state'), undefined);
  const plan = prompt(f, 'planning');
  assert.equal(enabled(f, 'planning'), true);
  assert.deepEqual([plan.injection_position, plan.injection_depth, plan.role], [1, 0, 'user']);
  assert.equal(prompt(f, 'jailbreak').content, 'Write about 250 words. Write the whole reply in Ukrainian.');
});

test('the questions list options and block switches with their answers', () => {
  const doc = JSON.parse(lanternText);
  const q = presetQuestions(doc, { muses: ['liar'] });
  const muses = q.find((x) => x.id === 'muses');
  assert.equal(muses.type, 'choice');
  assert.deepEqual(muses.value, ['liar']);
  assert.ok(muses.choices.some((c) => c.value === 'cartographer'));
  const planning = q.find((x) => x.id === 'planning');
  assert.deepEqual([planning.kind, planning.value], ['switch', false]);
});

test('SillyTavern -> MORS -> SillyTavern keeps the prompts (except what needs chat state)', () => {
  const st = JSON.parse(readFileSync(`${here}st-preset-full.json`, 'utf8'));
  const m = convertToMors(JSON.stringify(st), { filename: 'Harbour Inn.json' });
  assert.equal(m.check.verdict, 'pass');
  const back = convertToSillyTavern(m.text).output;
  const order = (f) => f.prompt_order.find((o) => o.character_id === 100001).order;
  const backIds = order(back).map((o) => o.identifier);
  // same order, apart from the standard prompts the export adds switched off
  assert.deepEqual(backIds.filter((id) => order(st).some((o) => o.identifier === id)), order(st).map((o) => o.identifier));
  // S0: variables and {{newline}} differ by design; everything else matches
  const changed = new Set(['style-brisk', 'style-lush', 'state', 'mood', 'odd', 'jailbreak']);
  for (const o of order(st)) {
    const a = prompt(st, o.identifier);
    const b = prompt(back, o.identifier);
    assert.ok(b, o.identifier);
    if (a.marker || changed.has(o.identifier)) continue;
    assert.equal(b.content ?? '', a.content ?? '', o.identifier);
    assert.equal(b.injection_position ?? 0, a.injection_position ?? 0, o.identifier);
    if (a.injection_position === 1) assert.equal(b.injection_depth, a.injection_depth, o.identifier);
    assert.equal(b.role ?? 'system', a.role ?? 'system', o.identifier);
    if (a.content) assert.equal(enabled(back, o.identifier), o.enabled !== false, o.identifier);
  }
  assert.equal(prompt(back, 'jailbreak').content, 'Stay in the scene. \nReply as {{char}} only.');
  for (const k of ['wi_format', 'scenario_format', 'personality_format', 'new_chat_prompt', 'new_group_chat_prompt', 'new_example_chat_prompt',
    'continue_nudge_prompt', 'group_nudge_prompt', 'impersonation_prompt', 'assistant_prefill', 'assistant_impersonation', 'names_behavior']) {
    assert.deepEqual(back[k], st[k], k);
  }
  const names = (f) => (f.extensions?.regex_scripts ?? []).map((s) => s.scriptName);
  assert.deepEqual(names(back), names(st).filter((n) => n !== 'Slash only'));
});

test('logit bias, reasoning levels and delivery hints cross both ways', () => {
  const st = JSON.parse(readFileSync(`${here}st-preset-full.json`, 'utf8'));
  Object.assign(st, { reasoning_effort: 'max', names_behavior: 1, bias_preset_selected: 'Calm' });
  st.bias_presets = { Calm: [{ id: 'a', text: ' shivers', value: -50 }, { id: 'b', text: '[1234, 99]', value: -100 },
    { id: 'c', text: 'ozone', value: -100 }], Other: [] };
  const m = convertToMors(JSON.stringify(st), { filename: 'Bias.json' });
  assert.equal(m.check.verdict, 'pass', JSON.stringify(m.check.items.filter((i) => i.level === 'error')));
  assert.equal(m.output.sampling.reasoning_effort, 'max');
  assert.deepEqual(m.output.sampling.bias, [{ text: ' shivers', value: -50 }, { text: 'ozone', value: -100 }]);
  assert.deepEqual(m.output.delivery, { merge_system_messages: true, names_field: true });
  assert.ok(codes(m.notes).includes('bias_native'));
  const back = convertToSillyTavern(m.text).output;
  assert.equal(back.reasoning_effort, 'max');
  assert.equal(back.names_behavior, 1);
  assert.equal(back.squash_system_messages, true);
  assert.equal(back.bias_preset_selected, 'Calm');
  assert.deepEqual(back.bias_presets, st.bias_presets);
  // an edited list keeps ids by text, and the token-number entries follow
  const doc = JSON.parse(m.text);
  doc.sampling.bias = [{ text: 'ozone', value: -80 }, { text: 'smirk', value: -20 }];
  doc.delivery.merge_system_messages = false;
  const edited = convertToSillyTavern(JSON.stringify(doc));
  assert.deepEqual(edited.output.bias_presets.Calm, [{ id: 'c', text: 'ozone', value: -80 }, { text: 'smirk', value: -20 },
    { id: 'b', text: '[1234, 99]', value: -100 }]);
  assert.equal(edited.output.squash_system_messages, false);
  assert.ok(codes(edited.notes).includes('bias_separate'));
  // SillyTavern's "auto" is its default: MORS says nothing, and it comes back from native
  const auto = convertToMors(JSON.stringify({ ...st, reasoning_effort: 'auto' }), { filename: 'Auto.json' });
  assert.equal(auto.output.sampling?.reasoning_effort, undefined);
  assert.equal(convertToSillyTavern(auto.text).output.reasoning_effort, 'auto');
});

test('random functions become SillyTavern macros where they can', () => {
  const doc = {
    format: 'mors.preset', version: '0.1', id: 'test.random', name: 'Random',
    blocks: [{ id: 'a', content: "{{ randint(1, 20) }} {{ randint(0, 5) }} {{ weighted(['x', 'y'], [3, 1]) }} {{ random(['p', 'q']) }} {{ roll('2d6+1') }}" }],
  };
  const f = convertToSillyTavern(doc).output;
  assert.equal(prompt(f, 'a').content, '{{roll:1d20}} {{roll:1d6-1}} {{random::x::x::x::y}} {{random::p::q}} {{roll:2d6+1}}');
});

test('blocks for group chats and text that depends on other switches are named', () => {
  const doc = {
    format: 'mors.preset', version: '0.1', id: 'test.groups', name: 'Groups',
    blocks: [
      { id: 'group_hint', content: 'You are one of several characters.', when: 'gen.group' },
      { id: 'brisk', title: 'Brisk', content: '{{#set turn.style = "brisk"}}Keep it short.', toggle: { default: true } },
      { id: 'report', content: 'Style: {{ turn.style }}' },
      { id: 'history', source: { from: 'history' } },
      { id: 'nudge', content: 'Write only as {{ char }}.', when: 'gen.group' },
    ],
    variables: [{ name: 'style', scope: 'turn', default: '' }],
  };
  const r = convertToSillyTavern(doc);
  assert.equal(r.output.group_nudge_prompt, 'Write only as {{char}}.');
  assert.equal(prompt(r.output, 'group_hint'), undefined);
  assert.deepEqual(r.notes.find((n) => n.code === 'group_only').entries, ['group_hint']);
  assert.equal(prompt(r.output, 'report').content, 'Style: brisk');
  assert.deepEqual(r.notes.find((n) => n.code === 'switch_baked').entries, ['report']);
});

test('templates: standalone lines and ~ trimming as in the spec', () => {
  const run = (src, roots = {}) => render(parseTemplate(src), {
    output: (n, scope) => String(evaluate(n.expr, { ...roots, ...scope }) ?? ''),
    condition: (b, scope) => Boolean(evaluate(b.expr, { ...roots, ...scope })),
    iterate: (n, scope) => evaluate(n.expr, { ...roots, ...scope }),
    value: (n, scope) => evaluate(n.expr, { ...roots, ...scope }),
    assign: () => {},
  });
  assert.equal(run('A\n{{~#if true}}\nB{{/if}}'), 'AB');
  assert.equal(run('A\n{{#if true~}}\n\nB{{/if}}'), 'A\nB');
  assert.equal(run('Line1\n{{#if true}}\nYes\n{{#else}}\nNo\n{{/if}}\nEnd'), 'Line1\nYes\nEnd');
  assert.equal(run("{{#each x in ['a', 'b']}}{{ x }}{{ loop.last ? '' : ', ' }}{{/each}}"), 'a, b');
  assert.equal(run('x {{#raw}}{{name}}{{/raw}} y{{// gone }} z'), 'x {{name}} y z');
});
