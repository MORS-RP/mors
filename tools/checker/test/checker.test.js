// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkText, checkBytes, MESSAGES } from '../src/index.js';
import { portableProblems } from '../src/regex.js';
import { checkLogic } from '../src/logic.js';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const here = fileURLToPath(new URL('./fixtures/', import.meta.url));
const read = (p) => readFileSync(p, 'utf8');
const codes = (r, level) => r.items.filter((i) => !level || i.level === level).map((i) => i.code);

function loreExample() {
  const spec = read(`${repo}spec/lore/0.1/spec.md`);
  const section = spec.slice(spec.indexOf('## 10. Example'), spec.indexOf('## 11.'));
  return section.match(/```json\n([\s\S]*?)```/)[1];
}

test('the examples and fixture presets have no errors', () => {
  const files = [`${repo}examples/preset/lantern.json`, `${repo}examples/lore/harbor-town.json`, `${repo}examples/trace/harbor-town.json`,
    ...readdirSync(`${repo}tests/preset/presets`).map((f) => `${repo}tests/preset/presets/${f}`)];
  for (const f of files) {
    const r = checkText(read(f), { filename: f });
    assert.equal(r.verdict, 'pass', `${f}: ${JSON.stringify(r.items.filter((i) => i.level === 'error'))}`);
  }
  const lore = checkText(loreExample());
  assert.equal(lore.verdict, 'pass', JSON.stringify(lore.items));
  assert.equal(lore.summary.profile, 'Extended');
});

test('fixtures that test warnings get them', () => {
  const signpost = checkText(read(`${repo}tests/preset/presets/signpost.json`));
  assert.ok(codes(signpost, 'warning').includes('not_portable'));
  const lighthouse = checkText(read(`${repo}tests/preset/presets/lighthouse-layout.json`));
  const ft = lighthouse.items.find((i) => i.code === 'foreign_template');
  assert.ok(ft && ft.pos.line >= 1 && ft.spec === 'foreign_template');
});

test('a broken preset reports every planted problem', () => {
  const r = checkText(read(`${here}broken-preset.json`));
  assert.equal(r.verdict, 'fail');
  const errors = codes(r, 'error');
  for (const c of ['duplicate_id', 'group_cycle', 'unknown_group', 'duplicate_choice', 'choice_range', 'option_default',
    'number_range', 'option_cycle', 'history_blocks', 'logic.parse', 'placement_switch', 'not_portable', 'capture_var', 'connection_field']) {
    assert.ok(errors.includes(c), `missing error ${c}`);
  }
  for (const c of ['unknown_option', 'no_character_anchor', 'foreign_template']) assert.ok(codes(r, 'warning').includes(c), `missing warning ${c}`);
  const details = r.items.map((i) => i.detail).join('\n');
  assert.match(details, /\{\{#if\}\} is never closed/);
  assert.match(details, /"random\(\)" is not allowed in a condition/);
  assert.match(details, /can't be used in a transform/);
  assert.ok(r.items.every((i) => i.title && i.explain !== undefined));
});

test('schema problems are explained once, for the branch the file meant', () => {
  const doc = JSON.parse(read(`${repo}examples/preset/lantern.json`));
  doc.options.push({ id: 'weird', label: 'W', type: 'slider' });
  doc.options.push({ id: 'tog', label: 'T', type: 'toggle', default: 'yes' });
  doc.blocks.push({ id: 'empty_one' });
  doc.blocks[0].palcement = 1;
  const r = checkText(JSON.stringify(doc));
  const schema = r.items.filter((i) => i.code === 'schema');
  assert.equal(schema.length, 4, JSON.stringify(schema, null, 1));
  const text = schema.map((i) => `${i.where}: ${i.detail}`).join('\n');
  assert.match(text, /option "weird" › type: "slider" is not allowed; use one of: "choice", "toggle", "text", "number"/);
  assert.match(text, /option "tog" › default: should be true or false/);
  assert.match(text, /block "empty_one": needs at least one of: "content", "source"/);
  assert.match(text, /the field "palcement" is not part of the standard/);
});

test('a broken lorebook reports every planted problem', () => {
  const r = checkText(read(`${here}broken-lore.json`));
  assert.equal(r.verdict, 'fail');
  for (const c of ['duplicate_id', 'regex_pattern', 'window_range', 'zero_weights']) {
    assert.ok(codes(r, 'error').includes(c), `missing error ${c}`);
  }
  // a broken parent only organises the book wrong: a lint, and the entry still works (Lore §3.1)
  for (const c of ['macro_in_content', 'never_fires', 'unknown_parent', 'parent_cycle']) assert.ok(codes(r, 'warning').includes(c), `missing warning ${c}`);
  assert.ok(r.items.filter((i) => ['unknown_parent', 'parent_cycle'].includes(i.code)).every((i) => i.spec === 'lore.lint'));
  for (const c of ['probability_in_group', 'explicit_scan', 'recursion_zero', 'named_outlet']) assert.ok(codes(r, 'note').includes(c), `missing note ${c}`);
  assert.ok(r.items.filter((i) => i.level === 'error').every((i) => i.spec === 'lore.invalid' || i.code === 'schema'));
});

test('revision checks: nested counts, comment tags, braces, three braces, multi-select ==, history override', () => {
  const lore = { format: 'mors.lore', version: '0.1', book: { name: 'b' }, entries: [
    { id: 'a', content: 'x', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: '(?:a{100}){11}' }] } },
    { id: 'b', content: 'x', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: '(?:a{10}){100}' }] } }] };
  const lr = checkText(JSON.stringify(lore));
  assert.deepEqual(lr.items.filter((i) => i.code === 'regex_pattern').map((i) => i.where), ['entry "a" › trigger 1']);
  const preset = JSON.parse(read(`${repo}examples/preset/lantern.json`));
  preset.options.push({ id: 'cast', type: 'choice', label: 'Cast', max: 2, choices: [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }] });
  preset.blocks.push({ id: 'eq', content: '{{#if opt.cast == \'x\'}}x{{/if}}' });
  preset.blocks.push({ id: 'tri', content: 'a{{{ opt.cast }}}' });
  preset.blocks.push({ id: 'pat', content: '{{ matches(char, \'(?:a{100}){11}\') }}' });
  const hist = preset.blocks.find((b) => b.source?.from === 'history');
  hist.override = 'card.system_prompt';
  preset.transforms = [...(preset.transforms ?? []),
    { id: 'cm', find: '.*{{// c }}.*', replace: '', inputs: ['assistant'], effects: ['display'], profile: 'portable' },
    { id: 'br', find: 'a{ {{ opt.cast }} }', replace: '', inputs: ['assistant'], effects: ['display'], profile: 'portable' }];
  const r = checkText(JSON.stringify(preset));
  const got = (code) => r.items.filter((i) => i.code === code);
  assert.ok(got('logic.type').some((i) => i.where === 'block "eq" › when' || i.where.startsWith('block "eq"')));
  assert.ok(got('logic.parse').some((i) => i.check === 'triple_brace'));
  assert.ok(got('logic.parse').some((i) => i.check === 'pattern_not_allowed'));
  assert.ok(got('logic.parse').some((i) => i.check === 'misplaced_tag' && i.where.includes('"br"')));
  assert.ok(got('not_portable').some((i) => i.where.includes('"cm"')), JSON.stringify(r.items.map((i) => [i.code, i.where])));
  assert.ok(!r.items.some((i) => i.code === 'schema'), JSON.stringify(r.items.filter((i) => i.code === 'schema')));
  assert.deepEqual(got('override_ignored').map((i) => i.spec), ['block.override_ignored']);
});

test('budget with two units is reported once', () => {
  const doc = { format: 'mors.lore', version: '0.1', book: { name: 'b' }, scan: { budget: { tokens: 10, context_fraction: 0.5 } }, entries: [] };
  const r = checkText(JSON.stringify(doc));
  assert.equal(r.items.filter((i) => i.level === 'error').length, 1);
});

test('other apps: SillyTavern World Info, cards, presets', () => {
  const wi = checkText(read(`${here}st-worldinfo.json`));
  assert.equal(wi.verdict, 'foreign');
  assert.equal(wi.kind, 'st-worldinfo');
  for (const c of ['delay_is_min_length', 'whole_words_unset', 'named_outlet', 'probability_in_group', 'foreign_regex']) assert.ok(codes(wi).includes(c), c);
  const features = wi.summary.features.map((f) => f.key);
  for (const f of ['regex', 'secondary_logic', 'probability', 'group', 'timing', 'window_min', 'at_depth', 'named']) assert.ok(features.includes(f), f);
  const st = wi.summary.engines.find((e) => e.name === 'SillyTavern');
  assert.ok(st.verdict === 'full' || st.verdict === 'partly' || st.verdict === 'unknown');

  const card = checkText(read(`${here}card-v2.json`));
  assert.equal(card.kind, 'card');
  assert.equal(card.name, 'Ferry Pilot');
  assert.ok(codes(card).includes('delay_is_min_length'));

  const preset = checkText(read(`${here}st-preset.json`));
  assert.equal(preset.kind, 'st-preset');
  assert.ok(codes(preset, 'error').includes('connection_field'));
  assert.ok(codes(preset).includes('foreign_template'));
  assert.ok(codes(preset).includes('app_macros'));
});

test('PNG cards are read from their tEXt chunk', () => {
  const chunk = (type, data) => {
    const len = new Uint8Array(4);
    new DataView(len.buffer).setUint32(0, data.length);
    return [...len, ...new TextEncoder().encode(type), ...data, 0, 0, 0, 0];
  };
  const b64 = Buffer.from(read(`${here}card-v2.json`), 'utf8').toString('base64');
  const text = [...new TextEncoder().encode('chara'), 0, ...new TextEncoder().encode(b64)];
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  const png = new Uint8Array([...sig, ...chunk('IHDR', new Array(13).fill(0)), ...chunk('tEXt', text), ...chunk('IEND', [])]);
  assert.equal(checkBytes(png, { filename: 'ferry.png' }).name, 'Ferry Pilot');
  const empty = new Uint8Array([...sig, ...chunk('IHDR', new Array(13).fill(0)), ...chunk('IEND', [])]);
  assert.deepEqual(codes(checkBytes(empty)), ['png.no_card']);
});

test('files that are not presets or lorebooks', () => {
  assert.deepEqual(codes(checkText('{"format": "mors.preset",')), ['json.invalid']);
  assert.deepEqual(codes(checkText('{"format": "mors.preset", "version": "9", "id": "x", "name": "n", "blocks": []}')), ['format.version']);
  assert.deepEqual(codes(checkText('{"hello": 1}')), ['format.unknown']);
  const caseFile = readdirSync(`${repo}tests/preset/cases`)[0];
  assert.deepEqual(codes(checkText(read(`${repo}tests/preset/cases/${caseFile}`))), ['format.test']);
});

test('every code used has a message', () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url));
  const sources = readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => read(`${src}${f}`));
  const used = new Set();
  for (const s of sources) for (const m of s.matchAll(/(?:(?<![.\w])add\(|code: )\s*'([a-z_.]+)'/g)) used.add(m[1]);
  assert.ok(used.size > 30, `only found ${used.size} codes`);
  for (const c of used) assert.ok(MESSAGES[c], `no message for ${c}`);
});

test('portable profile (MORS Logic §7, Preset §10.4)', () => {
  assert.deepEqual(portableProblems('<b>([^<]*)</b>'), []);
  assert.deepEqual(portableProblems('(.*)x(.*)'), []);
  assert.equal(portableProblems('(.*)(.*)').length, 1);
  assert.equal(portableProblems('.*a.*b.*c').length, 1);
  assert.equal(portableProblems('(a+)+').length, 1);
  assert.equal(portableProblems('a{1,2000000}').length, 1);
  assert.deepEqual(portableProblems('{{ opt.name }}.*'), []);
});

test('logic checks (MORS Logic §10, Preset §7.8)', () => {
  const ctx = { choiceIds: new Set(['tone']), optionIds: new Set(['tone']), chatVars: new Set(['hp']) };
  assert.deepEqual(checkLogic('{{#if opt.tone == "dry"}}x{{#else}}y{{/if}}', { kind: 'template', where: 'w', ctx }), []);
  assert.deepEqual(checkLogic('{{ choice_label("tone", opt.tone) }}', { kind: 'template', where: 'w', ctx }), []);
  assert.equal(checkLogic('{{ choice_label(opt.tone) }}', { kind: 'template', where: 'w', ctx })[0].check, 'choice_literal');
  assert.equal(checkLogic('turn.x', { kind: 'when', where: 'w', ctx })[0].check, 'root_not_allowed');
  assert.equal(checkLogic('{{ source }}', { kind: 'template', where: 'w', ctx })[0].check, 'source_outside_wrapper');
  assert.deepEqual(checkLogic('{{#set chat.hp = 3}}{{#raw}}{{nope}}{{/raw}}{{// note }}', { kind: 'template', where: 'w', ctx }), []);
  assert.equal(checkLogic('{{ "}}" }} {{ nope() }}', { kind: 'template', where: 'w', ctx })[0].check, 'unknown_function');
});

test('reserved names: author data is not checked, native and extensions are', () => {
  const doc = {
    format: 'mors.preset', version: '0.1', id: 'test.names', name: 'Names',
    options: [{ id: 'teller', label: 'Teller', type: 'choice', choices: [{ value: 'narrator', label: 'N' }, { value: 'proxy', label: 'P' }] }],
    variables: [{ name: 'heist', scope: 'chat', type: 'map', default: { password: '', vault: '' } }],
    blocks: [{ id: 'note', content: 'x', placement: { by: 'teller', cases: { narrator: { position: 'sequence' }, proxy: { position: 'depth', depth: 1 } } } },
      { id: 'history', source: { from: 'history' } }, { id: 'lore', source: { from: 'lore', anchor: 'after_character' } }],
    native: { 'example@1': { endpoint: 'x' } },
  };
  const r = checkText(JSON.stringify(doc));
  const reserved = r.items.filter((i) => i.code === 'connection_field');
  assert.deepEqual(reserved.map((i) => i.path), ['/native/example@1/endpoint']);
});

test('preset 0.1 rev 3: tags in find stand only where an atom may (§10.3)', () => {
  const base = { format: 'mors.preset', version: '0.1', id: 'test.tags', name: 'Tags', options: [{ id: 'mark', type: 'text', label: 'Mark', default: '+' }],
    blocks: [{ id: 'main', content: 'x' }] };
  const t = (id, find) => ({ id, find, replace: 'X', inputs: ['assistant'], effects: ['display'] });
  const doc = { ...base, transforms: [t('ok_lookbehind', '(?<={{ opt.mark }})b'), t('ok_quant', '{{ opt.mark }}{2}'), t('bad_class', '[a{{ opt.mark }}]'),
    t('bad_name', '(?<{{ opt.mark }}>a)'), t('bad_quant', 'a{2,{{ opt.mark }}}'), t('bad_x', '\\x{{ opt.mark }}'), t('bad_p', '\\p{L{{ opt.mark }}}')] };
  const r = checkText(JSON.stringify(doc), { filename: 'x.json' });
  const misplaced = r.items.filter((i) => i.check === 'misplaced_tag');
  assert.deepEqual(misplaced.map((i) => [i.where.match(/"(.+)"/)[1], i.pos.col]), [['bad_class', 3], ['bad_name', 4], ['bad_quant', 5], ['bad_x', 3], ['bad_p', 5]]);
  // a transform skipped for a misplaced tag is not checked for portability or compiling
  assert.ok(!r.items.some((i) => /bad_/.test(i.where) && ['transform.not_portable', 'preset.invalid'].includes(i.spec)));
});

test('preset 0.1 rev 3: rule 3 on nested groups, capture flags, profiles as declared, requires counts valid transforms', () => {
  const blocks = [{ id: 'main', content: 'x' }];
  const T = (id, find, extra = {}) => ({ id, find, replace: '', inputs: ['assistant'], effects: ['display'], ...extra });
  const check = (doc) => checkText(JSON.stringify({ format: 'mors.preset', version: '0.1', id: 'test.r', name: 'R', blocks, ...doc }), { filename: 'x.json' }).items;
  const np = check({ transforms: [T('nest', '((.))*((.))*QQQ'), T('pair', '(.{2})*(.)*QQQ')] }).filter((i) => i.spec === 'transform.not_portable');
  assert.deepEqual(np.map((i) => i.where.match(/"(.+)"/)[1]), ['nest']);
  const caps = check({ variables: [{ name: 'n', scope: 'chat', default: '' }],
    captures: [{ id: 'plain', pattern: '\\[N: (\\p{Lu}[a-z]{1,8})\\]', ops: [{ op: 'set', var: 'chat.n', value: '$1' }] },
      { id: 'with_u', pattern: '\\[M: (\\p{Lu}[a-z]{1,8})\\]', flags: 'u', ops: [{ op: 'set', var: 'chat.n', value: '$1' }] }] });
  assert.deepEqual(caps.filter((i) => i.check === 'capture_not_portable').map((i) => i.where.match(/"(.+)"/)[1]), ['plain']);
  const profiles = (requires, extra = {}) => check({ requires, ...extra }).filter((i) => i.spec === 'preset.profiles').length;
  assert.equal(profiles({ profiles: [] }), 1);
  assert.equal(profiles({ profiles: ['core', 'state'] }, { variables: [{ name: 'n', scope: 'chat', default: 'x' }] }), 1);
  assert.equal(profiles({ profiles: ['core', 'logic', 'state'] }, { variables: [{ name: 'n', scope: 'chat', default: 'x' }] }), 0);
  const req = check({ requires: { transforms: 'portable' }, transforms: [T('when_bad', '(?:ha+)+', { when: 'turn.x' })] });
  assert.equal(req.filter((i) => i.spec === 'transform.not_portable').length, 1);
  assert.equal(req.find((i) => i.check === 'root_not_allowed')?.pos?.col, 1);
});

test('expressions that do not parse, and a history block with an error counts as absent', () => {
  const preset = JSON.parse(read(`${repo}examples/preset/lantern.json`));
  const hist = preset.blocks.find((b) => b.source?.from === 'history');
  hist.when = '1 <';
  preset.blocks.push({ id: 'deep', content: 'Mind the tide.', placement: { position: 'depth', depth: 1 } });
  preset.blocks.push({ id: 'dots', content: '{{ opt..x }} and {{#set turn.a == 1}}{{/set}}' });
  const r = checkText(JSON.stringify(preset));
  const parse = r.items.filter((i) => i.code === 'logic.parse' && i.check === 'syntax');
  assert.deepEqual(parse.map((i) => [i.where, i.pos.line, i.pos.col]), [
    ['block "history" › when', 1, 4], ['block "dots" › content', 1, 8], ['block "dots" › content', 1, 32]]);
  // every block placed at a depth is named, Lantern's own and the new one
  const depth = preset.blocks.map((b, i) => [b, i]).filter(([b]) => b.placement?.position === 'depth'
    || Object.values(b.placement?.cases ?? {}).concat(b.placement?.default ?? []).some((c) => c?.position === 'depth')).map(([, i]) => `/blocks/${i}/placement`);
  assert.ok(depth.includes(`/blocks/${preset.blocks.length - 2}/placement`));
  assert.deepEqual(r.items.filter((i) => i.code === 'depth_without_history').map((i) => i.path), depth);
});

test('lorebook edge cases: reserved names once per entry, an invalid book is not checked entry by entry', () => {
  const book = { format: 'mors.lore', version: '0.1', book: { name: 'b' }, entries: [
    { id: 'a', content: 'x', extensions: { 'x-app': { api_key: '1', proxy: '2' } } },
    { id: 'b', content: 'y', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: 'a*' }] } }] };
  const r = checkText(JSON.stringify(book));
  assert.equal(r.items.filter((i) => i.check === 'reserved_name').length, 1);
  assert.ok(r.items.some((i) => i.code === 'empty_match' && i.spec === 'lore.lint'));
  const broken = { ...book, book: { name: 'b', namespace: 7 } };
  const r2 = checkText(JSON.stringify(broken));
  assert.ok(r2.items.some((i) => i.code === 'schema'));
  // a refused book still gets its reserved names ("fails both checks", Lore §3.2), and no other static check. It is
  // not bound, so the finding is the book's, not the entry's (round 5, L5-18 C)
  const names = r2.items.filter((i) => i.check === 'reserved_name');
  assert.equal(names.length, 1);
  assert.equal(names[0].id, undefined);
  assert.equal(names[0].data, undefined);
  assert.ok(!r2.items.some((i) => i.code === 'empty_match'));
});

test('round 5: an unbound book is not checked entry by entry, not even against the schema', () => {
  const book = { format: 'mors.lore', version: '0.1', book: { name: 'b', namespace: 7 }, entries: [
    { id: 'a', content: 7 },
    { content: 'y', extensions: { 'x-app': { password: '1' } } }] };
  const r = checkText(JSON.stringify(book));
  const schema = r.items.filter((i) => i.check === 'schema');
  assert.ok(schema.length >= 1);
  assert.ok(schema.every((i) => !/^\/entries\//.test(i.path ?? '')), 'no entry-level schema item in an unbound book');
  const names = r.items.filter((i) => i.check === 'reserved_name');
  assert.equal(names.length, 1);
  assert.equal(names[0].id, undefined);
  assert.equal(names[0].data, undefined);
  // a bound book keeps its entry-level findings
  const bound = checkText(JSON.stringify({ ...book, book: { name: 'b' } }));
  assert.ok(bound.items.some((i) => i.check === 'schema' && i.path.startsWith('/entries/0')));
  assert.ok(bound.items.some((i) => i.check === 'reserved_name' && i.data?.index === 1));
});

test('round 5: flags that fail the schema are schema only, and the pattern is still checked', () => {
  const trig = (pattern, flags) => ({ mode: 'triggered', triggers: [{ type: 'regex', pattern, ...(flags === undefined ? {} : { flags }) }] });
  const book = { format: 'mors.lore', version: '0.1', book: { name: 'b' }, entries: [
    { id: 'bell', content: 'b', activation: trig('bell', 'iiv') },
    { id: 'paren', content: 'p', activation: trig('(', 'g') },
    { id: 'empty', content: 'e', activation: trig('x?', 'g') },
    { id: 'twice', content: 't', activation: trig('bell', 'ii') }] };
  const r = checkText(JSON.stringify(book));
  const of = (check) => r.items.filter((i) => i.check === check).map((i) => i.id ?? i.where.match(/"([^"]+)"/)?.[1]);
  // iiv: a letter outside imsu, so schema only, though i repeats (L5-3 A)
  assert.ok(!of('regex_pattern').includes('bell'));
  // a pattern that does not compile is regex_pattern whatever the flags (L5-4, R7-2)
  assert.ok(of('regex_pattern').includes('paren'));
  // no empty_match under flags that fail the schema
  assert.ok(!r.items.some((i) => i.code === 'empty_match'));
  // a repeat among allowed letters is regex_pattern
  assert.ok(of('regex_pattern').includes('twice'));
  assert.equal(r.items.filter((i) => i.check === 'schema' && /^\/entries\/[012]\//.test(i.path)).length >= 3, true);
});

test('round 5: a file of another version is still checked for reserved names', () => {
  const p = checkText(JSON.stringify({ format: 'mors.preset', version: '0.9', name: 'p', blocks: [{ id: 'a', source: { from: 'card', field: 'description' }, api_key: 'x' }] }));
  assert.ok(p.items.some((i) => i.code === 'format.version'));
  assert.equal(p.items.filter((i) => i.check === 'reserved_name').length, 1);
  const l = checkText(JSON.stringify({ format: 'mors.lore', version: '0.9', book: { name: 'b' }, entries: [{ id: 'a', content: 'x', extensions: { 'x-k': { api_key: 't' } } }] }));
  assert.ok(l.items.some((i) => i.code === 'format.version'));
  const names = l.items.filter((i) => i.check === 'reserved_name');
  assert.equal(names.length, 1);
  assert.equal(names[0].id, undefined);
});

test('round 3: one group select per entry, groups with no valid member, empty_match per trigger', () => {
  const grp = (names, select, weight) => ({ mode: 'always', group: { names, select, ...(weight === undefined ? {} : { weight }) } });
  const bad = { min_messages: 3, max_messages: 1 };
  const book = { format: 'mors.lore', version: '0.1', book: { name: 'b' }, entries: [
    // x differs from both of its groups: one group_select
    { id: 'a', content: 'a', activation: grp(['g1'], 'weight') },
    { id: 'b', content: 'b', activation: grp(['g2'], 'weight') },
    { id: 'x', content: 'x', activation: grp(['g1', 'g2'], 'order') },
    // g3 has no valid member: no select, so no group_select and no zero_weights
    { id: 'p', content: 'p', activation: { ...grp(['g3'], 'weight', 0), window: bad } },
    { id: 'q', content: 'q', activation: { ...grp(['g3'], 'order', 0), window: bad } },
    // a zero-weight group counts its invalid member too (L3-11 A): weight 50 on an invalid member hides the zero total
    { id: 'r', content: 'r', activation: grp(['g4'], 'weight', 0) },
    { id: 's', content: 's', activation: { ...grp(['g4'], 'weight', 50), window: bad } },
    // one trigger not allowed, another matching "": both findings
    { id: 't', content: 't', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: '(a' }, { type: 'regex', pattern: 'x?' }] } }] };
  const r = checkText(JSON.stringify(book));
  const on = (code) => r.items.filter((i) => i.code === code).map((i) => i.where.split(' › ')[0]);
  assert.deepEqual(on('group_select'), ['entry "x"']);
  assert.deepEqual(on('zero_weights'), []);
  assert.deepEqual(on('regex_pattern'), ['entry "t"']);
  assert.deepEqual(on('empty_match'), ['entry "t"']);
  // without the invalid weighted member, g4 is a zero total
  book.entries[6].activation.group.weight = 0;
  assert.deepEqual(checkText(JSON.stringify(book)).items.filter((i) => i.code === 'zero_weights').map((i) => i.where.split(' › ')[0]), ['entry "r"', 'entry "s"']);
});

test('round 3: placement_switch paths, and a variable default of the wrong type', () => {
  const preset = JSON.parse(read(`${repo}examples/preset/lantern.json`));
  const plan = preset.blocks.findIndex((b) => b.placement && 'by' in b.placement);
  const cases = Object.keys(preset.blocks[plan].placement.cases);
  preset.blocks[plan].placement.cases = { ...preset.blocks[plan].placement.cases, nowhere: { position: 'sequence' }, elsewhere: { position: 'sequence' } };
  preset.variables.push({ name: 'gold', scope: 'chat', type: 'number', default: 'lots' }, { name: 'seen', scope: 'chat', type: 'list', default: null });
  const r = checkText(JSON.stringify(preset));
  assert.deepEqual(r.items.filter((i) => i.code === 'placement_switch').map((i) => i.path),
    [`/blocks/${plan}/placement/cases/nowhere`, `/blocks/${plan}/placement/cases/elsewhere`]);
  assert.ok(!r.items.some((i) => i.code === 'schema'));
  const dt = r.items.filter((i) => i.code === 'default_type');
  assert.deepEqual(dt.map((i) => [i.spec, i.level, i.path]), [['logic.type', 'warning', `/variables/${preset.variables.length - 2}/default`]]);
  assert.ok(cases.length > 0);
  // a by that is not a single choice: one finding at the by, keys unchecked
  preset.blocks[plan].placement.by = 'muses';
  const r2 = checkText(JSON.stringify(preset));
  assert.deepEqual(r2.items.filter((i) => i.code === 'placement_switch').map((i) => i.path), [`/blocks/${plan}/placement/by`]);
});

test('duplicates carry the path of the later item (§14)', () => {
  const preset = JSON.parse(read(`${repo}examples/preset/lantern.json`));
  const toggled = preset.blocks.find((b) => b.toggle);
  preset.options.push({ id: toggled.id, type: 'toggle', label: 'Again', default: false });
  const choice = preset.options.findIndex((o) => o.type === 'choice');
  preset.options[choice].choices.push({ ...preset.options[choice].choices[0] });
  const r = checkText(JSON.stringify(preset));
  const bi = preset.blocks.indexOf(toggled);
  assert.deepEqual(r.items.filter((i) => i.check === 'duplicate_id').map((i) => i.path), [`/blocks/${bi}/id`]);
  assert.deepEqual(r.items.filter((i) => i.check === 'duplicate_choice').map((i) => i.path),
    [`/options/${choice}/choices/${preset.options[choice].choices.length - 1}/value`]);
});

test('a bad extensions key is one schema finding, with its name', () => {
  const preset = JSON.parse(read(`${repo}examples/preset/lantern.json`));
  preset.extensions = { Ropewalk: { knots: 3 } };
  const r = checkText(JSON.stringify(preset));
  const schema = r.items.filter((i) => i.code === 'schema');
  assert.equal(schema.length, 1);
  assert.match(schema[0].detail, /"Ropewalk"/);
  assert.equal(schema[0].path, '/extensions');
});

test('round 4, lorebooks: entries keyed by position, NFC groups, exempt places, flags, a book-level reserved name', () => {
  const book = { format: 'mors.lore', version: '0.1', book: { name: 'b', state: { gate: { password: 'x' } } }, entries: [
    { id: 'a-sign', content: 'a', activation: { mode: 'always', group: { names: ['café'], select: 'order' } } },
    { id: 'b-sign', content: 'b', activation: { mode: 'always', group: { names: ['café'], select: 'weight' } } },
    // two entries with the same title: their findings must not merge
    { id: 'c-look', title: 'Lookout', content: 'c', activation: { mode: 'triggered', triggers: [{ type: 'keyword', keys: ['x'] }],
      window: { min_messages: 6, max_messages: 1 }, group: { names: ['watch'], select: 'order' } } },
    { id: 'd-look', title: 'Lookout', content: 'd', activation: { mode: 'always', group: { names: ['watch'], select: 'weight' } } },
    { id: 'e-guard', content: 'e', activation: { mode: 'always', group: { names: ['watch'], select: 'score' } } },
    { id: 'f-when', content: 'f', activation: { mode: 'always', when: { proxy: 'cliff boy' } } },
    { id: 'g-flags', content: 'g', activation: { mode: 'triggered', triggers: [{ type: 'regex', pattern: 'a*', flags: 'g' }] } }] };
  const r = checkText(JSON.stringify(book));
  const at = (code) => r.items.filter((i) => i.check === code || i.code === code).map((i) => i.path ?? i.where);
  // NFC: one group "café"; b-sign differs from a-sign's order
  const gs = r.items.filter((i) => i.check === 'group_select').map((i) => i.where.split(' › ')[0]);
  assert.equal(gs.length, 3, JSON.stringify(gs)); // b-sign, c-look (invalid, still linted) and e-guard
  // book.state and activation.when are exempt
  assert.deepEqual(at('reserved_name'), []);
  // flags outside imsu: schema only, no empty_match, no regex_pattern
  assert.ok(r.items.some((i) => i.code === 'schema' && /flags/.test(i.path ?? '')));
  assert.deepEqual(at('empty_match'), []);
  assert.deepEqual(at('regex_pattern'), []);
  // the group watch picks by d-look's weight (c-look is invalid)
  assert.ok(r.items.some((i) => i.check === 'group_select' && /"watch" picks by "weight"/.test(i.detail)));
  // a reserved name outside the entries makes the whole book invalid: entries are not checked
  const bad = { ...book, book: { name: 'b' }, base_url: 'x' };
  const r2 = checkText(JSON.stringify(bad));
  assert.ok(r2.items.some((i) => i.check === 'reserved_name' && i.path === '/base_url'));
  assert.ok(r2.items.some((i) => i.code === 'schema'));
  assert.ok(!r2.items.some((i) => i.check === 'group_select' || i.check === 'window_range'));
});

test('round 4, presets: one block per source, paths, a refused file, a duplicate variable', () => {
  const preset = JSON.parse(read(`${repo}examples/preset/lantern.json`));
  const desc = preset.blocks.findIndex((b) => b.source?.from === 'card.description');
  preset.blocks.push({ id: 'desc_again', source: { from: 'card.description' } });
  const lore = preset.blocks.find((b) => b.source?.from === 'lore');
  preset.blocks.push({ id: 'lore_again', source: { ...lore.source } });
  preset.blocks.push({ id: 'broken', content: '{{ opt..x }}' });
  preset.variables.push({ ...preset.variables[0], default: 'not the type' });
  const r = checkText(JSON.stringify(preset));
  const n = preset.blocks.length;
  assert.ok(desc >= 0);
  assert.deepEqual(r.items.filter((i) => i.check === 'duplicate_source').map((i) => i.path), [`/blocks/${n - 3}/source`, `/blocks/${n - 2}/source`]);
  assert.ok(r.items.some((i) => i.code === 'logic.parse' && i.path === `/blocks/${n - 1}/content`));
  // the later declaration of a variable is a duplicate and is not linted further
  assert.ok(r.items.some((i) => i.check === 'duplicate_variable'));
  assert.ok(!r.items.some((i) => i.code === 'default_type' && i.path === `/variables/${preset.variables.length - 1}/default`));
  // a refused file: schema and reserved_name, nothing else
  const refused = { ...preset, extra_member: true, native: { 'x.app': { api_key: 'k' } } };
  const r2 = checkText(JSON.stringify(refused));
  assert.deepEqual([...new Set(r2.items.filter((i) => i.level === 'error').map((i) => i.check ?? i.code))].sort(), ['reserved_name', 'schema']);
});
