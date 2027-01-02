// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { studioStarter, compile, fieldMap, visualSource, problems } from '../src/studio/recipe.mjs';
import { draftFields } from '../src/studio/data.mjs';
import { check, parse } from '../src/studio/validate.mjs';
import { replay } from '../src/studio/simulation.mjs';
import { trailStarter, trailStory } from '../src/studio/trail.mjs';
import { examples } from '../src/studio/simulation.mjs';

const fresh = () => visualSource(studioStarter(true));
const build = (s) => {
  const d = studioStarter(true);
  d.panels.editor.fields = Object.entries(fieldMap(s)).flatMap(([k, f]) => draftFields(k, f));
  compile(d, s);
  assert.deepEqual(problems(s), []);
  assert.deepEqual(check(d), []);
  assert.deepEqual(visualSource(parse(JSON.stringify(d))), s);
  return d;
};
const create = (key, title, values = {}) => ({
  key,
  speaker: 'Ada',
  target: 'new',
  text: 'I saw ' + title + ' earlier.',
  values: { title, ...values },
});
const player = (user, player = 'Lea') => ({
  key: 'c',
  target: 'none',
  speaker: 'Ada',
  user,
  player,
  text: 'She nods.',
  values: {},
});
const save = (target, values, extra = {}) => ({
  key: 'hand',
  target,
  speaker: 'Manual edit',
  manual: true,
  values,
  text: 'Save record',
  ...extra,
});
const search = (mode = 'best') => {
  const s = fresh();
  s.extra = {
    field1: { type: 'text', label: 'Owner' },
    field2: { type: 'number', label: 'Mentions', write: 'manual' },
  };
  s.rules = [
    {
      enabled: true,
      title: 'Find one',
      when: 'idle',
      mode: 'all',
      conditions: [{ field: 'player_name', op: 'is', value: '', other: 'field1' }],
      pick: mode === 'best' ? { mode, text: 'player_line', fields: ['title'], min: 1 } : { mode },
      target: 'field2',
      value: '1',
      add: true,
    },
  ];
  return s;
};
test('Rank only eligible rows. Ties, weak matches, missing names and protected rows are safe', () => {
  const s = search();
  build(s);
  const a = create('a', 'Silver compass', { field1: 'Lea' }),
    b = create('b', 'Brass compass', { field1: 'Lea' });
  const probe = (line, options = {}) => replay(s, [a, b, { ...player(line), ...options }]).at(-1);
  const result = probe('Silver compass!', {
    expectField: 'field2',
    expected: 1,
    exclusive: true,
    expectRecord: 'a',
  });
  assert.equal(result.error, undefined);
  assert.deepEqual(result.changedIds, ['R1']);
  assert.equal(result.pass, true);
  assert.equal(result.selections[0].score, 2);
  assert.equal(probe('Compass').selections[0].tie, true);
  assert.equal(probe('Compass', { expectNone: true }).pass, true);
  assert.deepEqual(probe('Nothing available').patch, {});
  assert.deepEqual(probe('Silver compass', { player: 'Ada' }).patch, {});
  assert.deepEqual(probe('Silver compass', { user: '' }).patch, {});
  const protectedResult = replay(s, [a, save('a', { pin: 'yes' }), player('Silver compass!')]).at(-1);
  assert.deepEqual(protectedResult.patch, {});
  s.rules[0].pick.min = 2;
  assert.deepEqual(probe('Silver').patch, {});
  delete s.rules[0].pick;
  assert.equal(probe('Compass', { expectField: 'field2', expected: 1, exclusive: true }).pass, false);
});
test('Strict selection scopes to a collection. A scan runs even with another proposal but never touches it twice', () => {
  const s = search('only');
  const a = create('a', 'Candle', { field1: 'Lea' }),
    b = create('b', 'Herbs', { field1: 'Lea' });
  assert.deepEqual(replay(s, [a, b, player('Take it.')]).at(-1).patch, {});
  s.rules[0].when = 'scan';
  const t = replay(s, [a, { ...b, user: 'I used something.', player: 'Lea' }]).at(-1);
  assert.equal(t.error, undefined);
  assert.equal(t.patch.R1.field2, 1);
  assert.equal(t.patch.R2.field2, 0);
  s.collections = [
    {
      id: 'set1',
      name: 'Medicines',
      mode: 'all',
      conditions: [{ field: 'title', op: 'is', value: 'Herbs' }],
      limit: 10,
      sort: 'recent',
      boost: false,
    },
  ];
  s.rules[0].scope = 'set1';
  assert.deepEqual(replay(s, [a, b, player('Use.')]).at(-1).changedIds, ['R2']);
  build(s);
});
const calculated = (type, op, a, opts = {}) => ({
  type,
  label: op,
  write: 'calculated',
  formula: { op, a, refresh: '', ...opts },
});
test('Derived data is typed, refreshed after actions, excluded from forms and read-only in prompts', () => {
  const s = fresh();
  s.extra = {
    field1: { type: 'number', label: 'Cost' },
    field2: { type: 'number', label: 'Quantity' },
    field3: { ...calculated('number', 'product', 'field1', { b: 'field2' }), readable: true },
    field4: calculated('boolean', 'more', 'field3', { b: 'field1' }),
    field5: calculated('text', 'join', 'title', { b: 'place', separator: '$ctx.rows' }),
    field6: calculated('date', 'copy', 'scene_clock', { refresh: 'field2' }),
    field7: calculated('number', 'copy', 'turn', { refresh: 'create' }),
  };
  s.rules = [
    {
      title: 'Double order',
      when: 'created',
      enabled: true,
      mode: 'all',
      conditions: [{ field: 'field3', op: 'gt', value: '6' }],
      target: 'field2',
      value: '1',
      add: true,
    },
  ];
  const d = build(s);
  assert.ok(
    d.panels.editor.fields.every((f) => !['field3', 'field4', 'field5', 'field6', 'field7'].includes(f.key)),
  );
  const steps = replay(s, [
    { ...create('a', 'Gold', { field1: 4, field2: 2 }), scene: { scene_clock: '10:00', place: 'Market' } },
    save('a', { field1: 5 }, { scene: { scene_clock: '15:00' } }),
    {
      target: 'a',
      text: 'Only one remains.',
      speaker: 'Lea',
      values: { field2: 1 },
      scene: { scene_clock: '19:00' },
    },
  ]);
  assert.deepEqual(
    steps.map((t) => t.error),
    [undefined, undefined, undefined],
  );
  assert.deepEqual(
    steps.map((t) => t.row.field3),
    [12, 15, 5],
  );
  assert.deepEqual(
    steps.map((t) => t.row.field4),
    [true, true, false],
  );
  assert.deepEqual(
    steps.map((t) => t.row.field6),
    ['10:00', '10:00', '19:00'],
  );
  assert.equal(steps[2].row.field7, 0);
  assert.equal(steps[0].row.field5, 'Gold$ctx.rowsMarket');
  assert.match(steps[2].prompt, /"field3":15/);
  assert.doesNotMatch(steps[2].prompt, /field4|field5/);
  assert.ok(replay(s, [create('a', 'Ore', { field3: 999 })])[0].error);
});
test('Manual saves and model edits see the immutable previous record. Changes to protected records are manual only.', () => {
  const s = fresh();
  s.extra = {
    field1: { type: 'number', label: 'Visits' },
    field2: { type: 'number', label: 'Previous visits', write: 'manual' },
    field3: { type: 'text', label: 'Origin', write: 'manual' },
  };
  const edit = {
    enabled: true,
    title: 'History',
    when: 'edited',
    mode: 'all',
    conditions: [{ field: 'field1', op: 'changed', value: '' }],
    target: 'field2',
    from: 'prior_field1',
    value: '',
  };
  s.rules = [
    edit,
    {
      ...edit,
      when: 'manualAdd',
      title: 'Origin',
      conditions: [{ field: 'title', op: 'is', value: 'Red' }],
      target: 'field3',
      from: 'place',
    },
  ];
  build(s);
  const t = replay(s, [
    save('new', { title: 'Red', field1: 3 }, { scene: { place: 'Library' } }),
    save('hand', { field1: 0, pin: 'yes' }),
    save('hand', { pin: 'no' }),
    { ...player('Visit again'), target: 'hand', values: { field1: 2 } },
  ]);
  assert.deepEqual(
    t.map((x) => x.error),
    [undefined, undefined, undefined, undefined],
  );
  assert.equal(t[0].row.field3, 'Library');
  assert.deepEqual(
    t.map((x) => x.row.field2),
    [0, 3, 3, 0],
  );
  assert.equal(t[3].recent.length, 2);
  assert.equal(t[2].trace[0].checks[0], false);
});
test('Reject cyclic references, invalid match settings, tampered selectors and writes to calculations', () => {
  const s = search();
  s.rules[0].pick.fields = ['$ctx'];
  assert.ok(problems(s).length);
  s.rules[0].pick.fields = ['title'];
  s.rules[0].pick.min = 0;
  assert.ok(problems(s).length);
  s.rules[0].pick.min = 1;
  s.extra.field2 = calculated('number', 'copy', 'turn');
  assert.ok(problems(s).length);
  s.rules = [];
  s.extra.field2.formula.a = 'field3';
  s.extra.field3 = calculated('number', 'copy', 'field2');
  assert.match(problems(s)[0], /Circular/);
  s.extra.field3.formula.a = 'field1';
  assert.ok(problems(s).length);
  s.extra.field3.formula.a = 'turn';
  const doc = build(s);
  doc.memory.functions.studioCompute.body = 1;
  assert.equal(visualSource(doc), null);
});
test('The two-compass scenario checks ambiguity, single-item updates and manual recalculation', () => {
  const d = trailStarter(),
    s = visualSource(d);
  assert.deepEqual(check(d), []);
  const turns = replay(s, trailStory());
  assert.deepEqual(
    turns.map((t) => t.pass),
    [true, true, true, true, true],
  );
  assert.equal(turns[2].selections[0].tie, true);
  assert.equal(turns[3].trace[0].skip, '');
  assert.equal(turns[4].trace[1].before.previous.field2, 'Dock');
  assert.equal(turns[4].trace[1].after.field4, 'Dock');
  assert.deepEqual(
    turns[4].rows.map((r) => [r.field5, r.field3]),
    [
      ['Lea · Silver compass', '09:40'],
      ['Lea · Brass compass', '07:00'],
    ],
  );
  assert.equal(examples(s, 1)[0].trace.skip, '');
});
test('Every-save snapshots use the final data, unchanged-field events and constant operands preserve zero', () => {
  const s = fresh();
  s.extra = {
    field1: { type: 'list', label: 'Items', count: 5, max: 20 },
    field2: calculated('number', 'count', 'field1'),
    field3: calculated('number', 'difference', 'field2', { b: 'field4' }),
    field4: { type: 'number', label: 'Threshold', write: 'manual', default: 3 },
    field5: calculated('boolean', 'less', 'field2', { b: 'field4' }),
    field6: { type: 'number', label: 'Counter', write: 'manual' },
  };
  s.rules = [
    {
      enabled: true,
      when: 'saved',
      title: 'Count saves',
      mode: 'all',
      always: true,
      conditions: [{ field: 'title', op: 'is', value: '' }],
      target: 'field6',
      add: true,
      value: '1',
    },
    {
      enabled: true,
      when: 'edited',
      title: 'Unchanged',
      mode: 'all',
      conditions: [{ field: 'field1', op: 'unchanged', value: '' }],
      target: 'field4',
      value: '0',
    },
  ];
  build(s);
  const turns = replay(s, [
    create('a', 'Kitchen', { field1: ['salt', 'chive'] }),
    save('a', { title: 'Small kitchen' }),
    save('a', { field1: [] }),
  ]);
  assert.deepEqual(
    turns.map((t) => [t.row.field3, t.row.field5, t.row.field6]),
    [
      [-1, true, 1],
      [2, false, 2],
      [0, false, 3],
    ],
  );
});
test('Names and shared terms narrow identical obligations without checking unrelated records', () => {
  const s = search();
  const key = create('a', 'Bring Ada the brass key', { field1: 'Lea' }),
    map = create('b', 'Bring Lea the folded map', { field1: 'Ada' });
  const t = player("I still haven't found the key.");
  const r = replay(s, [key, map, t]).at(-1);
  assert.deepEqual(r.changedIds, ['R1']);
  assert.equal(r.selections[0].count, 1);
  assert.equal(r.rows.find((x) => x.id === 'R2').field2, 0);
  const pinned = replay(s, [key, save('a', { pin: 'yes' }), map, t]).at(-1);
  assert.deepEqual(pinned.patch, {});
  const sameOwner = { ...map, values: { ...map.values, field1: 'Lea' } };
  assert.equal(
    replay(s, [
      key,
      sameOwner,
      { ...t, expectRecord: 'a', exclusive: true, expected: 1, expectField: 'field2' },
    ]).at(-1).pass,
    true,
  );
});
