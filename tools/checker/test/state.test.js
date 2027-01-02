// SPDX-License-Identifier: Apache-2.0
// MORS Preset 0.1 revision 16, the host revision of MORS State 0.1: the State schema behind the Preset schema, State's
// static checks and lints on a preset's State members (State §3.5, §14), the `state` root and the three State host
// functions in templates and expressions (Preset §7.1, §7.3, §7.5, §7.8; State §3.7, §4.2, §4.3), profiles (§13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkText, stateLevelLabel, MESSAGES } from '../src/index.js';

const LORE = { id: 'lore', source: { from: 'lore', anchor: 'after_character' } };
const preset = (extra = {}, blocks = [{ id: 'main', content: 'x' }]) => ({ format: 'mors.preset', version: '0.1', id: 'test.state', name: 'State', ...extra, blocks: [...blocks, LORE] });
const check = (extra, blocks) => checkText(JSON.stringify(preset(extra, blocks)));
const chat = (name, decl = {}) => ({ name, scope: 'chat', ...decl });
/** [check, path] of the findings with a `check`, schema findings left out. */
const checks = (r) => r.items.filter((i) => i.check && i.check !== 'schema').map((i) => [i.check, i.path]);
const schema = (r) => r.items.filter((i) => i.check === 'schema').map((i) => `${i.path}: ${i.detail}`);
const col = (i) => i.pos?.col;

test('State: requires.state as an object, and errors inside the State schema read like the others', () => {
  const ok = check({ requires: { state: { level: 'S2', window: 20 } } });
  assert.equal(ok.verdict, 'pass', JSON.stringify(ok.items));
  assert.equal(ok.summary.state, 'S2 within window 20');
  // window ≥ 1, and only with S2 (Preset §3, §9.6)
  assert.deepEqual(schema(check({ requires: { state: { level: 'S2', window: 0 } } })), ['/requires/state/window: must be at least 1']);
  assert.deepEqual(schema(check({ requires: { state: { level: 'S1', window: 3 } } })), ['/requires/state/level: "S1" is not allowed; use one of: "S2"']);
  assert.deepEqual(schema(check({ requires: { state: { level: 'S2' } } })), ['/requires/state: the field "window" is missing']);
  assert.deepEqual(schema(check({ requires: { state: 'S3' } })), ['/requires/state: should be "S0" or "S1" or "S2" or an object']);
  // the Preset schema reuses State's $defs across files; a mistake inside them is explained, not a raw Ajv error
  assert.deepEqual(schema(check({ variables: [chat('mood', { type: 'text', enumm: ['calm'] })] })),
    ['/variables/0: the field "enumm" is not part of the standard (a typo?)']);
  const op = schema(check({ variables: [chat('n', { type: 'number' })], captures: [{ id: 'c', pattern: 'N', ops: [{ op: 'splice', var: 'chat.n', value: '$1' }] }] }));
  assert.equal(op.length, 1, JSON.stringify(op));
  assert.match(op[0], /^\/captures\/0\/ops\/0\/op: must be one of: "set", "unset", .*"replace", "upsert", "delete", "merge", "patch"$/);
  assert.deepEqual(schema(check({ migrations: [{ version: '2', op: 'map', var: 'n', values: {} }], variables: [chat('n', { type: 'number' })] })),
    ['/migrations/0/values: must not be empty']);
});

test('State: a preset with every State member passes', () => {
  const r = check({
    state_version: '3',
    uses: [{ namespace: 'reach', variables: ['river', 'tolls'] }, { namespace: 'lookout', optional: true }],
    migrations: [{ version: '2', op: 'rename', var: 'harbour_time', to: 'clock' }, { version: '3', op: 'map', var: 'trust', values: { neutral: 'wary' } }],
    variables: [
      chat('clock', { type: 'text', max_length: 40, default: 'Day 1 · 06:00', instructions: 'End the reply with [CLOCK: …].', examples: ['[CLOCK: Day 1 · 06:40]'] }),
      chat('tension', { type: 'number', default: 2, min: 0, max: 10, integer: true, max_step: 2, labels: [{ max: 3, label: 'calm' }, { min: 4, label: 'storm' }] }),
      chat('trust', { type: 'text', enum: ['cold', 'wary', 'warm'], ordered: true, ignore_case: true, aliases: { friendly: 'warm' }, default: 'cold',
        labels: [{ value: 'warm', label: 'trusting' }] }),
      chat('cast', { type: 'map', keys: 'lower', aliases: { capt: 'captain' }, values: { type: 'map', fields: { mood: { type: 'text' }, outfit: { type: 'text' } } } }),
      chat('facts', { type: 'list', items: { type: 'text' }, max: 20, when_full: 'drop_oldest', unique: true }),
      chat('threads', { type: 'list', key: 'id', max: 10 }),
      chat('judged', { type: 'bool', default: false, fallback: false, writers: ['agents', 'lore'] }),
      { name: 'style', scope: 'turn', type: 'text', default: '' },
      { name: 'inn', scope: 'global' },
    ],
    captures: [
      { id: 'clock_tag', pattern: '\\[CLOCK: ([^\\]\\n]{1,40})\\]', ops: [{ op: 'set', var: 'chat.clock', value: '$1' }] },
      { id: 'outfit', source: 'user', matches: 'last', pattern: '\\[OUTFIT ([A-Za-z]{1,20}): ([^\\]\\n]{1,40})\\]',
        ops: [{ op: 'set', var: 'chat.cast[$1].outfit', value: '$2' }, { op: 'replace', var: 'chat.facts', value: '$1', with: '$2' }] },
      { id: 'thread', pattern: '\\[THREAD ([a-z]{1,20})\\]', ops: [{ op: 'upsert', var: 'chat.threads', value: { id: '$1', open: true } }, { op: 'set', var: 'state.reach.tolls[$1]', value: '1' }] },
    ],
  }, [{ id: 'main', when: "state.reach.river > 0 and state_rank('chat.trust', chat.trust) >= 1",
    content: "{{ state_label('chat.tension', chat.tension) }} {{ state_instructions('chat.clock').instructions }} {{ state.lookout.anything }}{{#set state.reach.river = 2}}" }]);
  assert.equal(r.verdict, 'pass', JSON.stringify(r.items.filter((i) => i.level !== 'note')));
  assert.deepEqual(r.items.filter((i) => i.level !== 'note'), []);
});

test('State §3.5: scope, constraint_type and constraint_range, each at the member that breaks it', () => {
  const at = (decl, scope = 'chat') => checks(check({ variables: [{ name: 'v', scope, ...decl }] }));
  // scope: constraints, writers and fallback belong to chat variables
  assert.deepEqual(at({ min: 1, writers: ['lore'], fallback: 1 }, 'turn'), [['scope', '/variables/0/min'], ['scope', '/variables/0/writers'], ['scope', '/variables/0/fallback']]);
  assert.deepEqual(at({ enum: ['a'] }, 'global'), [['scope', '/variables/0/enum']]);
  // constraint_type: a constraint of another type, any constraint on "any" or without a type
  assert.deepEqual(at({ type: 'number', enum: ['x'] }), [['constraint_type', '/variables/0/enum']]);
  assert.deepEqual(at({ min: 1 }), [['constraint_type', '/variables/0/min']]);
  assert.deepEqual(at({ type: 'any', items: {} }), [['constraint_type', '/variables/0/items']]);
  assert.deepEqual(at({ type: 'bool', max: 1 }), [['constraint_type', '/variables/0/max']]);
  assert.deepEqual(at({ type: 'list', items: { type: 'number', enum: ['x'] } }), [['constraint_type', '/variables/0/items/enum']]);
  // constraint_range: every rule of State §3.2 the schema can't express
  const range = [
    [{ type: 'number', min: 5, max: 1 }, '/variables/0/max'],
    [{ type: 'number', integer: true, min: 0.5 }, '/variables/0/min'],
    [{ type: 'number', integer: true, max_step: 1.5 }, '/variables/0/max_step'],
    [{ type: 'text', enum: ['a', 'A'], ignore_case: true }, '/variables/0/enum/1'],
    [{ type: 'text', ordered: true }, '/variables/0/ordered'],
    [{ type: 'text', ignore_case: true }, '/variables/0/ignore_case'],
    [{ type: 'text', aliases: { x: 'y' } }, '/variables/0/aliases'],
    [{ type: 'text', enum: ['a'], aliases: { x: 'y' } }, '/variables/0/aliases/x'],
    [{ type: 'text', enum: ['a'], max_length: 3 }, '/variables/0/max_length'],
    [{ type: 'list', max: 1.5 }, '/variables/0/max'],
    [{ type: 'list', max: -1 }, '/variables/0/max'],
    [{ type: 'list', when_full: 'ignore_new' }, '/variables/0/when_full'],
    [{ type: 'map', aliases: { a: 'b', b: 'c' } }, '/variables/0/aliases/a'],
    [{ type: 'map', keys: 'lower', aliases: { capt: 'Captain' } }, '/variables/0/aliases/capt'],
    [{ type: 'list', key: 'id', items: { type: 'text' } }, '/variables/0/items/type'],
    [{ type: 'list', key: 'id', unique: true }, '/variables/0/unique'],
    [{ type: 'number', labels: [{ value: 'x', label: 'X' }] }, '/variables/0/labels/0/value'],
    [{ type: 'text', enum: ['a'], labels: [{ label: 'X' }] }, '/variables/0/labels/0'],
    [{ type: 'text', enum: ['a'], labels: [{ value: 'b', label: 'X' }] }, '/variables/0/labels/0/value'],
    [{ type: 'text', enum: ['a'], labels: [{ value: 'a', min: 1, label: 'X' }] }, '/variables/0/labels/0/min'],
    [{ type: 'map', values: { type: 'number', min: 3, max: 1 } }, '/variables/0/values/max'],
    [{ type: 'map', fields: { hp: { type: 'number', min: 3, max: 1 } } }, '/variables/0/fields/hp/max'],
  ];
  for (const [decl, path] of range) assert.deepEqual(at(decl), [['constraint_range', path]], JSON.stringify(decl));
  // keys of aliases are escaped in the pointer (RFC 6901)
  assert.deepEqual(at({ type: 'text', enum: ['a'], aliases: { 'x/y': 'b' } }), [['constraint_range', '/variables/0/aliases/x~1y']]);
  const r = check({ variables: [chat('v', { type: 'number', min: 5, max: 1 })] });
  const f = r.items.find((i) => i.check === 'constraint_range');
  assert.deepEqual([f.spec, f.level, f.code, f.where], ['preset.invalid', 'error', 'constraint_range', 'variable "v" › max']);
  assert.equal(r.verdict, 'fail');
});

test('State §3.5: fallback and writer', () => {
  const at = (decl) => checks(check({ variables: [chat('v', decl)] }));
  // a verdict that no agent may write
  assert.deepEqual(at({ type: 'bool', fallback: false }), [['fallback', '/variables/0/fallback']]);
  assert.deepEqual(at({ type: 'bool', fallback: false, writers: ['lore', 'lore:reach'] }), [['fallback', '/variables/0/fallback']]);
  assert.deepEqual(at({ type: 'bool', fallback: false, writers: ['agents'] }), []);
  assert.deepEqual(at({ type: 'bool', fallback: false, writers: ['agent:judge'] }), []);
  // a fallback that does not fit the declaration: its type, then its constraints
  assert.deepEqual(at({ type: 'bool', fallback: 'no', writers: ['agents'] }), [['fallback', '/variables/0/fallback']]);
  assert.deepEqual(at({ type: 'text', enum: ['cold', 'warm'], fallback: 'hot', writers: ['agents'] }), [['fallback', '/variables/0/fallback']]);
  assert.deepEqual(at({ type: 'number', min: 0, max: 5, fallback: 9, writers: ['agents'] }), [['fallback', '/variables/0/fallback']]);
  assert.deepEqual(at({ type: 'number', min: 0, max: 5, fallback: null, writers: ['agents'] }), []);
  // the preset writes its own variables without being listed
  assert.deepEqual(at({ type: 'number', writers: ['lore', 'preset'] }), [['writer', '/variables/0/writers/1']]);
  const r = check({ variables: [chat('v', { type: 'number', writers: ['preset'] })] });
  assert.equal(r.items.find((i) => i.check === 'writer').spec, 'preset.invalid');
});

test('State §3.5: uses and migrations', () => {
  const uses = check({ uses: [{ namespace: 'reach' }, { namespace: 'chat' }, { namespace: 'reach', variables: ['river'] }, { namespace: 'lookout' }] });
  assert.deepEqual(checks(uses), [['uses', '/uses/1/namespace'], ['uses', '/uses/2/namespace']]);
  assert.ok(uses.items.every((i) => i.check !== 'uses' || i.spec === 'preset.invalid'));
  const variables = [chat('clock', { type: 'text', enum: ['dawn', 'dusk'] }), { name: 'tide', scope: 'turn' }];
  const m = (list) => checks(check({ variables, migrations: list.map((x) => ({ version: '2', ...x })) }));
  assert.deepEqual(m([{ op: 'rename', var: 'harbour_time', to: 'clock' }, { op: 'drop', var: 'old' }, { op: 'map', var: 'clock', values: { morning: 'dawn' } }]), []);
  // rename: the old name is no longer declared, the new one is
  assert.deepEqual(m([{ op: 'rename', var: 'clock', to: 'nothing' }]), [['migration', '/migrations/0/var'], ['migration', '/migrations/0/to']]);
  // drop: no longer declared; map: declared now (a turn variable is not in the preset's namespace)
  assert.deepEqual(m([{ op: 'drop', var: 'clock' }, { op: 'map', var: 'gone', values: { a: 'b' } }, { op: 'map', var: 'tide', values: { a: 'b' } }]),
    [['migration', '/migrations/0/var'], ['migration', '/migrations/1/var'], ['migration', '/migrations/2/var']]);
});

test('State §3.5: capture_var widened to the state root, and bracket_target', () => {
  const r = check({
    uses: [{ namespace: 'reach', variables: ['tolls'] }, { namespace: 'harbour' }],
    variables: [
      chat('cast', { type: 'map', values: { type: 'map', fields: { mood: { type: 'text' } } } }),
      chat('facts', { type: 'list', max: 9 }),
      chat('flag', { type: 'bool' }),
      chat('blob'),
      { name: 'style', scope: 'turn' },
    ],
    captures: [
      { id: 'fine', pattern: 'A', ops: [{ op: 'set', var: 'chat.cast[$1].mood', value: '$2' }, { op: 'set', var: 'chat.blob[$1][$2]', value: 'x' },
        { op: 'set', var: 'state.reach.tolls[$1]', value: '$2' }, { op: 'set', var: 'state.harbour.anything', value: '1' }, { op: 'set', var: 'chat.cast.Aqua.mood', value: '$1' }] },
      { id: 'undeclared', pattern: 'B', ops: [{ op: 'set', var: 'chat.nothing', value: '1' }, { op: 'set', var: 'chat.style', value: '1' },
        { op: 'set', var: 'state.other.x', value: '1' }, { op: 'set', var: 'state.reach.bridge', value: '1' }, { op: 'set', var: 'state.chat.flag', value: 'true' }] },
      { id: 'brackets', pattern: 'C', ops: [{ op: 'set', var: 'chat.cast[$1].mood[$2]', value: '$2' }, { op: 'set', var: 'chat.flag[$1]', value: 'x' },
        { op: 'set', var: 'chat.facts[$1]', value: 'x' }] },
    ],
  });
  assert.deepEqual(checks(r), [
    ['capture_var', '/captures/1/ops/0/var'], ['capture_var', '/captures/1/ops/1/var'], ['capture_var', '/captures/1/ops/2/var'],
    ['capture_var', '/captures/1/ops/3/var'], ['capture_var', '/captures/1/ops/4/var'],
    ['bracket_target', '/captures/2/ops/0/var'], ['bracket_target', '/captures/2/ops/1/var'], ['bracket_target', '/captures/2/ops/2/var']]);
  const detail = (path) => r.items.find((i) => i.path === path).detail;
  assert.match(detail('/captures/1/ops/2/var'), /"other" is not listed in "uses"/);
  assert.match(detail('/captures/1/ops/3/var'), /"bridge" is not among the variables that "uses" lists for "reach"/);
  assert.match(detail('/captures/1/ops/4/var'), /state\.chat is not a path/);
  assert.match(detail('/captures/2/ops/0/var'), /^chat\.cast\[\$1\]\.mood is a text/);
  assert.match(detail('/captures/2/ops/2/var'), /^chat\.facts is a list/);
  assert.ok(r.items.filter((i) => i.check === 'bracket_target').every((i) => i.spec === 'preset.invalid' && i.level === 'error'));
});

test('State lints: default, unbounded once per variable, enum_alias, migration_value; the logic.type default stays', () => {
  const r = check({
    variables: [
      chat('tide', { type: 'number', default: 'high', min: 0, max: 10 }),
      chat('coins', { type: 'number', default: -5, min: 0, integer: true }),
      chat('weather', { type: 'text', default: 'fog', enum: ['calm', 'breezy'] }),
      chat('berth', { type: 'text', default: 'the long quay by the fish market', max_length: 12 }),
      chat('mood', { type: 'text', enum: ['Calm', 'wary'], ignore_case: true, aliases: { calm: 'Calm', still: 'Calm' } }),
      chat('rumours', { type: 'list' }),
      chat('notes', { type: 'list', max: 5 }),
      chat('seen', { type: 'list' }),
      chat('clock', { type: 'text', enum: ['dawn', 'dusk'] }),
    ],
    migrations: [{ version: '2', op: 'map', var: 'clock', values: { morning: 'dawn', dusk: 'dawn' } }],
    captures: [
      { id: 'r1', pattern: 'R', ops: [{ op: 'push', var: 'chat.rumours', value: '$1' }, { op: 'remove', var: 'chat.rumours', value: '$1' }] },
      { id: 'r2', pattern: 'S', ops: [{ op: 'shift', var: 'chat.rumours' }, { op: 'push', var: 'chat.notes', value: '$1' }] },
    ],
  });
  const lints = r.items.filter((i) => i.spec === 'state.lint');
  // declarations in order, then migrations, then the lists that captures write
  assert.deepEqual(lints.map((i) => [i.data.check, i.path]), [
    ['default', '/variables/1/default'], ['default', '/variables/2/default'], ['default', '/variables/3/default'],
    ['enum_alias', '/variables/4/aliases/calm'],
    ['migration_value', '/migrations/0/values/dusk'],
    ['unbounded', '/variables/5'],
  ]);
  assert.ok(lints.every((i) => i.level === 'warning' && i.check === i.data.check));
  assert.match(r.items.find((i) => i.path === '/variables/1/default').detail, /apps use 0 instead/);
  assert.match(r.items.find((i) => i.path === '/variables/2/default').detail, /apps use it as written/);
  // a default of the wrong type is still the logic.type warning, and not also the lint
  assert.deepEqual(r.items.filter((i) => i.code === 'default_type').map((i) => [i.spec, i.path]), [['logic.type', '/variables/0/default']]);
  assert.equal(r.verdict, 'pass');
});

test('State §3.5: a declaration that fails a check is skipped, so nothing may use it', () => {
  const r = check({
    variables: [chat('bad', { type: 'number', enum: ['x'], default: 'y' }), chat('good', { type: 'number' })],
    migrations: [{ version: '2', op: 'map', var: 'bad', values: { a: 'b' } }],
    captures: [{ id: 'c', pattern: 'X', ops: [{ op: 'set', var: 'chat.bad', value: '1' }] }],
  }, [{ id: 'main', content: "{{#set chat.bad = 1}}{{ state_label('chat.bad', 1) }}{{ chat.bad }}" }]);
  assert.deepEqual(checks(r), [['constraint_type', '/variables/0/enum'], ['migration', '/migrations/0/var'], ['undeclared_chat', '/blocks/0/content'],
    ['state_path', '/blocks/0/content'], ['capture_var', '/captures/0/ops/0/var']]);
  assert.ok(r.items.filter((i) => ['undeclared_chat', 'state_path', 'capture_var'].includes(i.check)).every((i) => /declaration has a mistake|mistake in its declaration/.test(i.detail)));
  // a skipped declaration is not linted: the default "y" gives the logic.type warning only
  assert.ok(!r.items.some((i) => i.spec === 'state.lint'));
});

test('the state root: what may read it, and reads outside "uses" (Preset §7.3, §7.8; State §4.2)', () => {
  const extra = {
    uses: [{ namespace: 'reach', variables: ['river'] }, { namespace: 'harbour' }],
    options: [{ id: 'o', type: 'toggle', label: 'O', when: 'state.reach.river' }],
    captures: [{ id: 'c', pattern: 'X', when: 'state.reach.river > 1 and state.zzz.a', ops: [{ op: 'set', var: 'state.harbour.seen', value: '1' }] }],
    transforms: [{ id: 't', find: '{{ state.reach.river }}', replace: '{{ state.harbour.anything }}', when: 'state.nope.x', inputs: ['assistant'], effects: ['display'] }],
  };
  const r = check(extra, [
    { id: 'ok', when: 'state.reach.river > 0', content: "{{ state.reach.river }} {{ state.harbour.anything.deep }} {{ state['reach']['river'] }} {{ state.reach[opt.o] }} {{ state.reach }}" },
    { id: 'root', content: '{{ state }}' },
    { id: 'outside', content: '{{ state.other.x }}' },
    { id: 'unlisted', content: "{{ 1 + state['reach'].bridge }}" },
    { id: 'chat_path', content: '{{ state.chat.tension }}' },
    { id: 'dynamic_key', content: '{{ state[opt.o].x }}' },
  ]);
  const parse = r.items.filter((i) => i.code === 'logic.parse').map((i) => [i.path, i.check, col(i)]);
  assert.deepEqual(parse, [
    ['/options/0/when', 'root_not_allowed', 1],
    ['/blocks/1/content', 'state_root', 4],
    ['/blocks/2/content', 'state_uses', 4],
    ['/blocks/3/content', 'state_variable', 8],
    ['/blocks/4/content', 'state_chat', 4],
    ['/blocks/5/content', 'state_root', 4],
    ['/captures/0/when', 'state_uses', 27],
    ['/transforms/0/when', 'state_uses', 1],
  ]);
  assert.ok(r.items.every((i) => i.code !== 'logic.parse' || i.spec === 'logic.parse'));
  // a name that is literal is checked; a dependency without "variables" admits every name
  assert.match(r.items.find((i) => i.check === 'state_variable').detail, /lists only "river"/);
});

test('the state root: #set targets (Preset §7.1, §7.8; State §4.3)', () => {
  const r = check({ uses: [{ namespace: 'reach', variables: ['river'] }, { namespace: 'harbour' }] }, [
    { id: 'ok', content: '{{#set state.reach.river = 1}}{{#set state.harbour.tolls.east = 2}}{{#set state.reach.river}}high{{/set}}' },
    { id: 'bad', content: '{{#set state = 1}}{{#set state.reach = 1}}{{#set state.chat.tension = 1}}{{#set state.other.x = 1}}{{#set state.reach.bridge = 1}}' },
  ]);
  const t = r.items.filter((i) => i.code === 'logic.parse');
  assert.deepEqual(t.map((i) => [i.path, i.check, col(i)]), [
    ['/blocks/1/content', 'state_target', 8], ['/blocks/1/content', 'state_target', 26], ['/blocks/1/content', 'state_target', 50],
    ['/blocks/1/content', 'state_target', 81], ['/blocks/1/content', 'state_target', 107]]);
  assert.deepEqual(t.map((i) => i.detail.split(':')[0].replace(/ (alone|names|is|can't).*/, '')), ['"state"', 'state.reach', 'state.chat', 'state.other.x', 'state.reach.bridge']);
  // other roots are still refused
  const other = check({}, [{ id: 'g', content: '{{#set global.x = 1}}' }]);
  assert.match(other.items.find((i) => i.check === 'bad_target').detail, /only turn\.\*, chat\.\* and state\.<key>\.\*/);
});

test('state_label, state_rank and state_instructions (State §3.7, Preset §7.5)', () => {
  const extra = {
    uses: [{ namespace: 'reach', variables: ['river'] }],
    options: [{ id: 'o', type: 'toggle', label: 'O', when: "state_label('chat.tension', 1) == 'calm'" }],
    variables: [
      chat('tension', { type: 'number', labels: [{ max: 3, label: 'calm' }] }),
      chat('trust', { type: 'text', enum: ['cold', 'warm'], ordered: true }),
      chat('mood', { type: 'text', enum: ['a', 'b'] }),
      chat('cast', { type: 'map', values: { type: 'map', fields: { mood: { type: 'text', enum: ['x', 'y'], ordered: true } } } }),
      chat('clock', { type: 'text', instructions: 'x', examples: ['y'] }),
      { name: 'style', scope: 'turn', type: 'text' },
    ],
    captures: [{ id: 'c', pattern: 'X', when: "state_rank('chat.trust', chat.trust) > 0", ops: [{ op: 'set', var: 'chat.mood', value: 'a' }] }],
    transforms: [{ id: 't', find: "{{ state_label('chat.tension', chat.tension) }}", replace: '', inputs: ['assistant'], effects: ['display'] }],
  };
  const fine = "{{ state_label('chat.tension', chat.tension) }}{{ state_rank('chat.trust', chat.trust) }}{{ state_rank('chat.cast[].mood', 'x') }}" +
    "{{ state_instructions('chat.clock').examples }}{{ state_rank('state.reach.river', 1) }}{{ state_label('chat.cast[]', 1) }}";
  const blocks = [
    { id: 'fine', content: fine, when: "state_rank('chat.trust', chat.trust) >= 1" },
    { id: 'not_literal', content: '{{ state_label(chat.tension, 1) }}' },
    { id: 'built', content: "{{ 'a' ~ state_label('chat.' ~ 'tension', 1) }}" },
    { id: 'undeclared', content: "{{ state_label('chat.nope', 1) }}{{ state_label('chat.style', 1) }}{{ state_label('turn.style', 1) }}" },
    { id: 'segments', content: "{{ state_label('chat.tension.x', 1) }}{{ state_label('chat.mood[]', 1) }}" },
    { id: 'rank', content: "{{ state_rank('chat.mood', 'a') }}{{ state_rank('chat.tension', 1) }}" },
    { id: 'instructions', content: "{{ state_instructions('chat.cast[]') }}{{ state_instructions('chat.cast.x') }}" },
    { id: 'namespaces', content: "{{ state_label('state.other.x', 1) }}{{ state_label('state.reach.bridge', 1) }}{{ state_label('state.chat.tension', 1) }}" },
    { id: 'arity', content: "{{ state_label('chat.tension') }}{{ state_instructions() }}" },
  ];
  const r = check(extra, blocks);
  // [path, check, column of `token` (moved by `shift`)]: a bad path points at its literal, a missing or non-literal one
  // at the function's name, a wrong arity at the closing ")" (MORS Logic §10)
  const at = (bi, check, token, shift = 0) => [`/blocks/${bi}/content`, check, blocks[bi].content.indexOf(token) + 1 + shift];
  const got = r.items.filter((i) => i.code === 'logic.parse').map((i) => [i.path, i.check, col(i)]);
  assert.deepEqual(got, [
    // option `when` reads `opt` only: a path under `chat` names something it may not read
    ['/options/0/when', 'state_path', 13],
    at(1, 'state_path', 'state_label'),
    at(2, 'state_path', 'state_label'),
    at(3, 'state_path', "'chat.nope'"), at(3, 'state_path', "'chat.style'"), at(3, 'state_path', "'turn.style'"),
    at(4, 'state_path', "'chat.tension.x'"), at(4, 'state_path', "'chat.mood[]'"),
    at(5, 'state_rank', "'chat.mood'"), at(5, 'state_rank', "'chat.tension'"),
    at(6, 'state_path', "'chat.cast[]'"), at(6, 'state_path', "'chat.cast.x'"),
    at(7, 'state_path', "'state.other.x'"), at(7, 'state_path', "'state.reach.bridge'"), at(7, 'state_path', "'state.chat.tension'"),
    at(8, 'arity', ') }}'), at(8, 'arity', '() }}', 1), at(8, 'state_path', 'state_instructions'),
  ]);
  const detail = (bi, k) => r.items.filter((i) => i.path === `/blocks/${bi}/content` && i.code === 'logic.parse')[k].detail;
  assert.match(detail(3, 1), /chat\.style, which is not a declared chat variable/); // a turn variable is not in the namespace
  assert.match(detail(5, 0), /needs an ordered enum/);
  assert.match(detail(6, 0), /names a variable, and 'chat\.cast\[\]' goes inside one: write 'chat\.cast'/);
  assert.match(detail(7, 0), /"other", which is not listed in "uses"/);
  assert.match(detail(7, 1), /lists only "river"/);
  assert.match(detail(8, 0), /takes two arguments/);
});

test('state_locked and state_unlocked_keys read the locks (State §3.7, Preset §7.5 and §13)', () => {
  const extra = { variables: [chat('notes', { type: 'map', values: { type: 'text' } })] };
  const blocks = [
    { id: 'fine', content: "{{ state_locked('chat.notes') }}{{ state_locked('chat.notes', 'n7') }}" +
      "{{#each k in state_unlocked_keys('chat.notes')}}{{ k }}{{/each}}" },
    { id: 'segments', content: "{{ state_locked('chat.notes[]') }}" },
    { id: 'arity', content: '{{ state_unlocked_keys() }}' },
  ];
  const r = check(extra, blocks);
  const got = r.items.filter((i) => i.code === 'logic.parse').map((i) => [i.path, i.check]);
  assert.deepEqual(got, [['/blocks/1/content', 'state_path'], ['/blocks/2/content', 'arity'], ['/blocks/2/content', 'state_path']]);
  assert.match(r.items.find((i) => i.check === 'arity').detail, /a variable path in quotes, then any keys/);
  // a call of a lock function reads state, so the preset uses the State profile
  const lone = checkText(JSON.stringify(preset({}, [{ id: 'b', content: "{{ state_locked('chat.x') }}" }])));
  assert.ok(lone.items.some((i) => i.check === 'state_path')); // chat.x is not declared here, but the call is still seen
});

test('a loop may not be named after a root, a reserved word or "loop" (MORS Logic §10)', () => {
  const r = check({}, [
    { id: 'roots', content: '{{#each state in [1]}}{{ state }}{{/each}}{{#each opt in [1]}}{{/each}}' },
    { id: 'words', content: '{{#each in in [1]}}{{/each}}{{#each loop in [1]}}{{/each}}{{#each x in [1]}}{{ x }}{{/each}}' },
  ]);
  const loops = r.items.filter((i) => i.check === 'loop_name').map((i) => [i.path, col(i)]);
  assert.deepEqual(loops, [['/blocks/0/content', 9], ['/blocks/0/content', 51], ['/blocks/1/content', 9], ['/blocks/1/content', 37]]);
  // the name is not bound: `state` inside the loop is the root, read whole
  assert.ok(r.items.some((i) => i.check === 'state_root' && i.path === '/blocks/0/content'));
});

test('profiles (Preset §13): what counts as State, and the level shown', () => {
  const profiles = (extra, blocks) => check(extra, blocks).summary.profiles;
  const core = ['Core'];
  const state = ['Core', 'Logic', 'State'];
  // state_version alone, empty lists, requires.state S0 and the three State functions read declarations, not state
  assert.deepEqual(profiles({ state_version: '2' }), core);
  assert.deepEqual(profiles({ uses: [], migrations: [], captures: [] }), core);
  assert.deepEqual(profiles({ requires: { state: 'S0' } }), core);
  assert.deepEqual(profiles({ variables: [{ name: 'n', scope: 'turn', type: 'number' }] }, [{ id: 'm', content: "{{ state_label('chat.n', 1) }}" }]), core);
  assert.deepEqual(profiles({}, [{ id: 'm', content: '{{ opt.state }}{{ turn.chat }}' }]), core);
  // each of these is a use
  const n = [chat('n', { type: 'number' })];
  assert.deepEqual(profiles({ variables: n }), state);
  assert.deepEqual(profiles({ uses: [{ namespace: 'reach' }] }), state);
  assert.deepEqual(profiles({ variables: n, migrations: [{ version: '2', op: 'drop', var: 'old' }] }), state);
  assert.deepEqual(profiles({ requires: { state: 'S1' } }), state);
  assert.deepEqual(profiles({ requires: { state: { level: 'S2', window: 3 } } }), state);
  assert.deepEqual(profiles({ uses: [{ namespace: 'reach' }] }, [{ id: 'm', when: 'state.reach.x', content: 'x' }]), state);
  assert.deepEqual(profiles({}, [{ id: 'm', content: '{{ state.reach.x }}' }]), state);
  assert.deepEqual(profiles({}, [{ id: 'm', content: '{{#set state.reach.x = 1}}' }]), state);
  assert.deepEqual(profiles({}, [{ id: 'm', content: '{{ len(chat.n) }}' }]), state);
  assert.deepEqual(profiles({}, [{ id: 'm', content: "{{ pick(['a', 'b'], 'k') }}" }]), state);
  // the level: what the preset declares, else S1 when it uses State, else S0
  assert.equal(check({ variables: n }).summary.state, 'S1');
  assert.equal(check({}).summary.state, 'S0');
  assert.equal(check({ requires: { state: 'S2' } }).summary.state, 'S2');
  assert.equal(stateLevelLabel({ level: 'S2', window: 20 }), 'S2 within window 20');
  assert.equal(stateLevelLabel(undefined), null);
  // a declared profile list that leaves State out is reported
  const missing = check({ requires: { profiles: ['core'], state: { level: 'S2', window: 3 } } }).items.find((i) => i.spec === 'preset.profiles');
  assert.equal(missing.detail, 'also uses: Logic, State');
});

test('the CLI names the level as people read it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mors-state-'));
  try {
    const file = join(dir, 'window.json');
    writeFileSync(file, JSON.stringify(preset({ requires: { state: { level: 'S2', window: 20 } } })));
    const out = execFileSync('node', [fileURLToPath(new URL('../src/cli.js', import.meta.url)), file], { encoding: 'utf8' });
    assert.match(out, /needs: Core, Logic, State; state S2 within window 20/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every State finding has a message, and the State check names are the ones Preset §14 lists', () => {
  for (const code of ['state_scope', 'constraint_type', 'constraint_range', 'state_fallback', 'state_writer', 'state_uses', 'state_migration',
    'bracket_target', 'capture_var', 'default_constraint', 'unbounded_list', 'enum_alias', 'migration_value']) {
    assert.ok(MESSAGES[code]?.title && MESSAGES[code].explain && MESSAGES[code].fix, code);
  }
  const r = check({
    uses: [{ namespace: 'chat' }],
    variables: [{ name: 't', scope: 'turn', min: 1 }, chat('a', { type: 'bool', enum: ['x'] }), chat('b', { type: 'number', min: 2, max: 1 }),
      chat('c', { type: 'bool', fallback: true }), chat('d', { type: 'bool', writers: ['preset'] }), chat('e', { type: 'map' }), chat('f', { type: 'bool' })],
    migrations: [{ version: '1', op: 'drop', var: 'e' }],
    captures: [{ id: 'k', pattern: 'K', ops: [{ op: 'set', var: 'chat.zz', value: '1' }, { op: 'set', var: 'chat.f[$1]', value: '1' }] }],
  });
  const names = [...new Set(r.items.filter((i) => i.spec === 'preset.invalid').map((i) => i.check))].sort();
  assert.deepEqual(names, ['bracket_target', 'capture_var', 'constraint_range', 'constraint_type', 'fallback', 'migration', 'scope', 'uses', 'writer']);
});

test('State §3.5, §6.1 (2026-12-28): `on_edit` only on a capture whose tags stay in the text; `names` on a map', () => {
  const cap = (extra) => ({ id: 'w', pattern: '\\[W: ([a-z]{1,9})\\]', ops: [{ op: 'set', var: 'chat.w', value: '$1' }], ...extra });
  const at = (...caps) => checks(check({ variables: [chat('w', { type: 'text' })], captures: caps }));
  assert.deepEqual(at(cap({ strip: false, on_edit: true }), cap({ id: 'v', strip: false, on_edit: false }), cap({ id: 'u', strip: false })), []);
  assert.deepEqual(at(cap({ on_edit: true }), cap({ id: 'v', strip: true, on_edit: false })),
    [['on_edit', '/captures/0/on_edit'], ['on_edit', '/captures/1/on_edit']]);
  assert.ok(MESSAGES.on_edit && MESSAGES.on_edit.level === 'error');
  const names = check({ variables: [chat('cast', { type: 'map', names: { nicknames: 'aka' },
    values: { type: 'map', fields: { aka: { type: 'list', items: { type: 'text' } }, mood: { type: 'text' } } } })] });
  assert.deepEqual(checks(names), []);
  assert.deepEqual(schema(names), []);
  assert.deepEqual(checks(check({ variables: [chat('n', { type: 'text', names: {} })] })), [['constraint_type', '/variables/0/names']]);
  // the nickname member is a field name: the schema refuses another (State §3.2)
  assert.equal(schema(check({ variables: [chat('cast', { type: 'map', names: { nicknames: 'also known as' } })] })).length, 1);
});
