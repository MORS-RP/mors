// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { convertToMors, checkText } from '../src/index.js';
import { parse, translator } from '../src/convert/st-macros.js';

const here = fileURLToPath(new URL('./fixtures/', import.meta.url));
const read = (p) => readFileSync(p, 'utf8');
const codes = (notes) => notes.map((n) => n.code);
const convert = () => convertToMors(read(`${here}st-preset-full.json`), { filename: 'Harbour Inn.json' });
const block = (doc, id) => doc.blocks.find((b) => b.id === id);

test('SillyTavern preset -> MORS: a valid preset, every change named', () => {
  const r = convert();
  assert.equal(r.kind, 'preset');
  assert.equal(r.filename, 'Harbour Inn.mors.json');
  assert.equal(r.check.verdict, 'pass', JSON.stringify(r.check.items.filter((i) => i.level !== 'note')));
  assert.equal(r.check.counts.warning, 0);
  for (const c of ['toggles', 'headers', 'turn_vars', 'chat_vars', 'if_truthiness', 'constant_condition', 'unknown_macro', 'outlet_split',
    'persona_position', 'authors_note', 'prefill', 'extension_prompts', 'connection_dropped', 'native_kept', 'unused_prompts',
    'regex_slash', 'regex_bad_flags', 'regex_trim_groups', 'pick_key']) assert.ok(codes(r.notes).includes(c), c);
  const unknown = r.notes.find((n) => n.code === 'unknown_macro').entries;
  assert.deepEqual(unknown, ['{{mesExamples}}', '{{lighthouse_status}}', '{{banned}}']);
});

test('prompt list order, markers and placements', () => {
  const { output: doc } = convert();
  const ids = doc.blocks.map((b) => b.id);
  assert.deepEqual(ids.slice(0, 7), ['main', 'lore_before', 'char_description', 'char_personality', 'scenario', 'persona_description', 'lore_after']);
  assert.deepEqual(block(doc, 'main').override, 'card.system_prompt');
  assert.deepEqual(block(doc, 'jailbreak').override, 'card.post_history');
  assert.deepEqual(block(doc, 'lore_before').content, '[Lore]\n{{ source }}');
  assert.equal(block(doc, 'char_personality').content, undefined); // the default format adds nothing
  assert.equal(block(doc, 'scenario').content, '[Scenario: {{ card.scenario }}]');
  assert.deepEqual(block(doc, 'persona_description').toggle, { default: false });
  assert.deepEqual(block(doc, 'lush_prose').toggle, { default: false });
  assert.deepEqual(block(doc, 'depth_note').placement, { position: 'depth', depth: 2, order: 50 });
  assert.equal(block(doc, 'depth_note').role, 'user');
  assert.deepEqual(block(doc, 'swipe_hint').on, ['swipe', 'regenerate']);
  // examples with lore around them, history with the new-chat prompt before it and the nudges after
  const at = (id) => ids.indexOf(id);
  assert.ok(at('lore_before_examples') + 1 === at('examples') && at('examples') + 1 === at('lore_after_examples'));
  assert.deepEqual(block(doc, 'examples').source, { from: 'examples', separator: '[Example]', names: 'always' });
  assert.ok(at('new_chat') + 1 === at('history') && at('history') + 1 === at('group_nudge'));
  assert.match(block(doc, 'new_chat').content, /^\{\{#if gen\.group\}\}\[The common room fills: .*\{\{#else\}\}\[A new night at the inn begins\]\{\{\/if\}\}$/);
  assert.equal(block(doc, 'group_nudge').when, 'gen.group');
  assert.deepEqual(block(doc, 'authors_note').placement, { position: 'depth', depth: 4 });
  assert.deepEqual(ids.slice(-3), ['continue_nudge', 'impersonation', 'prefill']);
  assert.equal(block(doc, 'continue_nudge').content, '[Continue from: {{ history.last_assistant }}]');
  assert.equal(block(doc, 'prefill').when, 'model.prefill');
  // the header made a group that runs to the next header (here: to the end), placeholders included
  assert.deepEqual(doc.groups, [{ id: 'style_pick_one', label: '── Style: pick one ──' }]);
  assert.equal(block(doc, 'brisk_prose').group, 'style_pick_one');
  assert.equal(block(doc, 'examples').group, 'style_pick_one');
  assert.equal(block(doc, 'history').group, 'style_pick_one');
  assert.equal(block(doc, 'jailbreak').group, 'style_pick_one');
  // placeholders keep their switch; what SillyTavern adds with them follows it
  assert.deepEqual(block(doc, 'examples').toggle, { default: true });
  assert.deepEqual(block(doc, 'history').toggle, { default: true });
  assert.deepEqual(block(doc, 'lore_before').toggle, { default: true });
  assert.equal(block(doc, 'lore_before_examples').when, 'opt.examples');
  assert.equal(block(doc, 'lore_after_examples').when, 'opt.examples');
  assert.equal(block(doc, 'new_chat').when, 'opt.history');
  assert.equal(block(doc, 'new_chat').toggle, undefined);
  // the outlet split the prompt; the parts follow the first part's switch
  assert.deepEqual(block(doc, 'secrets_2').source, { from: 'lore', anchor: 'named', outlet: 'secrets' });
  assert.equal(block(doc, 'secrets_3').when, 'opt.secrets');
  // the empty auxiliary prompt adds nothing
  assert.equal(block(doc, 'nsfw'), undefined);
});

test('macros become MORS Logic', () => {
  const { output: doc } = convert();
  assert.deepEqual(doc.variables.map((v) => `${v.scope}.${v.name}`), ['turn.style', 'chat.sea_turns', 'chat.flag_storm', 'global.inn_mood']);
  assert.equal(block(doc, 'brisk_prose').content, "{{#set turn.style = 'brisk'}}Keep sentences short.");
  const state = block(doc, 'scene_state').content;
  assert.match(state, /^\{\{\/\/ counts turns spent at sea \}\}\{\{#set chat\.sea_turns = number\(default\(chat\.sea_turns, 0\)\) \+ 1\}\}\{\{ chat\.sea_turns \}\}\{\{~\/\/ trim ~\}\}/);
  assert.match(state, /Weather: \{\{ random\('fog', 'rain', 'sun'\) \}\}\./);
  assert.match(state, /Tide table: \{\{ random\('high', 'low'\) \}\}\./);
  assert.match(state, /Omen: \{\{ pick\(\['gull', 'crow', 'heron'\], 'scene_state\.1'\) \}\}\./);
  assert.match(state, /Dice: \{\{ roll\('1d20'\) \}\}\./);
  const mood = block(doc, 'mood').content;
  // without the # flag SillyTavern trims the chosen branch; ~ does the same in MORS
  assert.match(mood, /\{\{#if turn\.style~\}\}Style: \{\{ turn\.style \}\}\.\{\{~#else~\}\}No style chosen\.\{\{~\/if\}\}/);
  assert.match(mood, /\{\{#if not chat\.sea_turns~\}\}Still ashore\.\{\{~\/if\}\}/);
  assert.match(mood, /\{\{#if \(turn\.style ~ chat\.flag_storm\)\}\}Something stirs\.\{\{\/if\}\}/);
  assert.match(mood, /\{\{ time\.time \}\} on \{\{ time\.date \}\}, a \{\{ time\.weekday \}\}\. Global mood: \{\{ global\.inn_mood \}\}/);
  const odd = block(doc, 'odd_macros').content;
  assert.match(odd, /Context \{\{ model\.context \}\} tokens; examples \{\{#raw\}\}\{\{mesExamples\}\}\{\{\/raw\}\}/);
  assert.equal(block(doc, 'jailbreak').content, 'Stay in the scene. \nReply as {{char}} only.');
});

test('regex scripts become transforms', () => {
  const { output: doc } = convert();
  const t = Object.fromEntries(doc.transforms.map((x) => [x.id, x]));
  assert.deepEqual(Object.keys(t), ['hide_thinking', 'shrink_old_status', 'tag_the_name', 'lore_cleanup', 'sticky_flag']);
  assert.deepEqual(t.hide_thinking.effects, ['display', 'prompt']);
  assert.equal(t.hide_thinking.flags, undefined); // "g" is the MORS default
  assert.equal(t.shrink_old_status.replace, '[status: $1] costs $$$$5 and $$& stays');
  assert.deepEqual(t.shrink_old_status.depth, { min: 3 });
  assert.equal(t.tag_the_name.find, '{{ char }} says');
  assert.equal(t.tag_the_name.flags, 'gi');
  assert.equal(t.tag_the_name.replace, '**{{match}}**');
  assert.deepEqual(t.tag_the_name.effects, ['stored']);
  assert.equal(t.tag_the_name.on_edit, false);
  assert.deepEqual(t.lore_cleanup.inputs, ['lore']);
  assert.equal(t.sticky_flag.flags, '');
  assert.equal(t.sticky_flag.enabled, false);
});

test('SillyTavern variables become "any" declarations, so refusing writes of the wrong type (Preset revision 16) changes nothing', () => {
  // Preset §9.2: a write that does not fit the declared type is refused, and a capture without `as` resolves by type
  // (State §6.3). SillyTavern variables hold whatever text a macro wrote, so every chat and turn variable the
  // converter declares must be "any", and its tracker captures must write "any" variables without `as`.
  const tracker = { id: 'turns-id', scriptName: 'Turn tracker', findRegex: '/\\[TURNS: (\\d{1,3})\\]/g', replaceString: '{{setvar::sea_turns::$1}}',
    placement: [2], disabled: false, markdownOnly: false, promptOnly: false, runOnEdit: true, substituteRegex: 0, trimStrings: [] };
  const r = convertToMors(read(`${here}st-preset-full.json`), { filename: 'Harbour Inn.json', regex: [tracker] });
  assert.equal(r.check.verdict, 'pass', JSON.stringify(r.check.items.filter((i) => i.level === 'error')));
  const vars = r.output.variables;
  const written = vars.filter((v) => v.scope === 'chat' || v.scope === 'turn');
  assert.deepEqual(written.map((v) => `${v.scope}.${v.name}`), ['turn.style', 'chat.sea_turns', 'chat.flag_storm']);
  assert.ok(written.every((v) => v.type === 'any'), JSON.stringify(written));
  // globals are read-only in 0.1; without a type they are "any" too (State §3.1)
  assert.ok(vars.filter((v) => v.scope === 'global').every((v) => v.type === undefined || v.type === 'any'));
  const ops = r.output.captures.flatMap((c) => c.ops);
  assert.deepEqual(ops, [{ op: 'set', var: 'chat.sea_turns', value: '$1' }]);
  const declared = new Map(vars.map((v) => [`${v.scope}.${v.name}`, v]));
  for (const op of ops) {
    assert.equal(op.as, undefined);
    assert.equal(declared.get(op.var).type, 'any', op.var);
  }
  // an "any" variable takes no constraints: no State lint, and no default of the wrong type
  assert.ok(!r.check.items.some((i) => i.spec === 'state.lint' || i.spec === 'logic.type'), JSON.stringify(r.check.items));
});

test('connection settings never reach the file; SillyTavern-only settings are kept', () => {
  const { output: doc, text } = convert();
  for (const s of ['openrouter', 'proxy.example', 'reverse_proxy', 'proxy_password', 'custom_url', 'chat_completion_source', 'sk-not-real']) {
    assert.ok(!text.includes(s), s);
  }
  const native = doc.native['sillytavern@1.20.1'];
  assert.equal(native.settings.squash_system_messages, true);
  assert.deepEqual(doc.delivery, { merge_system_messages: true });
  assert.equal(native.settings.openai_max_context, undefined);
  assert.deepEqual(doc.budget, { reply_tokens: 800, context_tokens: 32000 });
  assert.deepEqual(native.extensions, { example_ext: { enabled: true } });
  assert.equal(native.unused_prompts[0].identifier, 'unused-one');
  assert.equal(native.prompt_order.order.length, 20);
  // presence_penalty 0 is the "off" value and is left out
  assert.deepEqual(doc.sampling, { temperature: 0.9, top_p: 0.95, top_k: 40, min_p: 0.05, frequency_penalty: 0.1,
    repetition_penalty: 1.05, reasoning_effort: 'high' });
});

test('the report offers the conversion, and the old preset fixture converts too', () => {
  assert.deepEqual(checkText(read(`${here}st-preset.json`)).conversions, ['mors']);
  const r = convertToMors(read(`${here}st-preset.json`), { filename: 'small.json' });
  assert.equal(r.check.verdict, 'pass', JSON.stringify(r.check.items.filter((i) => i.level === 'error')));
  assert.ok(!r.text.includes('proxy.example'));
  assert.match(block(r.output, 'main').content, /\{\{#set turn\.mood = 'calm'\}\}\{\{ turn\.mood \}\}/);
});

test('macro parsing: nesting, scopes, dialects', () => {
  const vars = new Map([['x', { scope: 'turn', id: 'x' }], ['n', { scope: 'chat', id: 'n' }]]);
  const notes = [];
  const T = (s) => translator({ vars, globals: new Map(), key: 'b', mode: 'template', note: (c) => notes.push(c), picks: { n: 0 } }).template(parse(s));
  // {{#setvar}} keeps its spaces, so it becomes an expression; without # SillyTavern trims, like a MORS {{#set}} block
  assert.equal(T('{{#setvar::x}} a {{char}} b {{/setvar}}'), "{{#set turn.x = (' a ' ~ char ~ ' b ')}}");
  assert.equal(T('{{setvar::x}} a {{char}} b {{/setvar}}'), '{{#set turn.x}} a {{char}} b {{/set}}');
  assert.equal(T('{{setvar::x::{{getvar::n}}!}}'), "{{#set turn.x = (chat.n ~ '!')}}");
  assert.equal(T('{{if {{getvar::x}}::yes}}'), '{{#if turn.x~}}yes{{~/if}}');
  assert.equal(T('{{#if {{getvar::x}}}} yes {{/if}}'), '{{#if turn.x}} yes {{/if}}');
  assert.equal(T('{{addvar::n::2}}'), '{{#set chat.n = number(default(chat.n, 0)) + 2}}');
  assert.equal(T('{{roll 2d6+1}}'), "{{ roll('2d6+1') }}");
  assert.equal(T('a {{ and }} b'), "a {{#raw}}{{ and }}{{/raw}} b");
  assert.equal(T('unclosed {{ brace'), "unclosed {{ '{{' }} brace");
  assert.equal(T('{{.x}} and {{$g}}'), "{{ turn.x }} and {{#raw}}{{$g}}{{/raw}}");
  assert.equal(T('{{.x = 5}}'), "{{#set turn.x = '5'}}");
  assert.equal(T('{{if .x}}A{{if .n}}B{{else}}C{{/if}}{{else}}D{{/if}}'), '{{#if turn.x~}}A{{#if chat.n~}}B{{~#else~}}C{{~/if}}{{~#else~}}D{{~/if}}');
  assert.equal(T('<% if (a) { %>b<% } %>'), '<% if (a) { %>b<% } %>');
});

test('[[…]] slots an extension fills in are named before and after conversion', () => {
  const st = JSON.parse(read(`${here}st-preset-full.json`));
  const p = st.prompts.find((x) => x.identifier === 'main');
  p.content = `${p.content}\n[[weather_slot]]\n[[mood_slot]]`;
  const text = JSON.stringify(st);
  const f = checkText(text).items.find((i) => i.code === 'extension_placeholders');
  assert.ok(f, 'the SillyTavern check names the slots');
  assert.match(f.detail, /2 slots: \[\[weather_slot\]\], \[\[mood_slot\]\]/);
  const m = convertToMors(text, { filename: 'Slots.json' });
  assert.ok(codes(m.notes).includes('extension_placeholders'));
  assert.equal(m.check.verdict, 'pass');
  assert.ok(m.check.items.some((i) => i.code === 'placeholder_text' && i.level === 'note'));
});
