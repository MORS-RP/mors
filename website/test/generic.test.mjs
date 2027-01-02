// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { studioStarter, compile, fieldMap, visualSource, problems, blankRow } from '../src/studio/recipe.mjs';
import { check, parse } from '../src/studio/validate.mjs';
import { inventoryStarter, inventoryStory } from '../src/studio/inventory.mjs';
import { replay, examples } from '../src/studio/simulation.mjs';
import { simulator } from '../src/studio/local.mjs';
import { part, narratorDefaults } from '../src/studio/story-engine.mjs';

const fresh = () => visualSource(studioStarter(true));
const runTurn = (s, turn) =>
  replay(s, [
    {
      speaker: 'Mira',
      text: 'I have a brass lantern.',
      key: 'a',
      target: 'new',
      values: { title: 'Lantern' },
      ...turn,
    },
  ])[0];
const rule = (condition, effect) => ({
  enabled: true,
  title: 'Check value',
  when: 'change',
  mode: 'all',
  conditions: [condition],
  ...effect,
});
test('Blank exports contain only a named record and protection. No example schema or automatic output.', () => {
  const doc = studioStarter(true),
    s = visualSource(doc);
  assert.deepEqual(check(doc), []);
  assert.deepEqual(Object.keys(fieldMap(s)), ['title', 'pin']);
  assert.deepEqual(s.rules, []);
  assert.deepEqual(s.collections, []);
  assert.doesNotMatch(JSON.stringify(doc), /promise|deadline|overdue|\bkept\b|\bbroken\b|\brecipient\b/i);
  const t = runTurn(s);
  assert.equal(t.row.title, 'Lantern');
  assert.deepEqual(Object.keys(t.panels), ['all']);
  assert.equal(simulator(s)('render', { rows: t.rows }).text, '');
  assert.deepEqual(visualSource(parse(JSON.stringify(doc))), s);
});
test('An example uses the same schema and compares numeric fields, including zero and a manual threshold', () => {
  const doc = inventoryStarter(),
    s = visualSource(doc),
    run = simulator(s);
  assert.deepEqual(check(doc), []);
  const turns = replay(s, inventoryStory());
  assert.deepEqual(
    turns.map((t) => t.pass),
    [true, true, true],
  );
  assert.deepEqual(
    turns.map((t) => run('render', t).text),
    ['', 'Supplies running low\n• Candles × 2', ''],
  );
  assert.equal(turns[1].trace[1].checks[0], true);
  assert.equal(examples(s, 1)[0].matches, true);
  const zero = runTurn(s, { values: { title: 'Candles', field1: 0 }, expected: 0, expectField: 'field1' });
  assert.equal(zero.pass, true);
  assert.equal(run('render', zero).text, 'Supplies running low\n• Candles × 0');
  assert.equal(runTurn(s, { values: { title: 'Candles', field1: 3 } }).row.field3, 'enough');
  assert.equal(
    runTurn(s, { values: { title: 'Candles', field1: 4, field2: 15 } }).error?.includes('model action'),
    true,
  );
  assert.deepEqual(visualSource(parse(JSON.stringify(doc))), s);
});
test('Typed comparisons and actions can bind to records, speech and the scene, without stored model output', () => {
  const s = fresh();
  s.extra = {
    field1: { type: 'date', label: 'Opening time' },
    field2: { type: 'text', label: 'Where', write: 'manual' },
    field3: { type: 'number', label: 'Visits', write: 'manual', default: 0 },
  };
  s.rules = [
    {
      ...rule(
        { field: 'scene_clock', op: 'after', value: '', other: 'field1' },
        { target: 'field2', value: '', from: 'place' },
      ),
      when: 'idle',
      groups: [{ mode: 'all', conditions: [{ field: 'player_line', op: 'contains', value: '', other: 'title' }] }],
      actions: [{ target: 'field3', value: '1', add: true }],
    },
  ];
  const turns = [
    {
      key: 'a',
      speaker: 'Mira',
      text: 'The museum opens at noon.',
      target: 'new',
      values: { title: 'Museum', field1: '12:00' },
    },
    {
      key: 'b',
      speaker: 'Mira',
      text: 'Here we are.',
      player: 'Ash',
      user: 'Visit the museum.',
      scene: { place: 'East dock', scene_clock: '11:59' },
      target: 'none',
      values: {},
    },
    {
      key: 'c',
      speaker: 'Mira',
      text: 'All right.',
      player: 'Ash',
      user: 'Visit the park.',
      scene: { scene_clock: '12:01' },
      target: 'none',
      values: {},
    },
    {
      key: 'd',
      speaker: 'Mira',
      text: 'We are inside.',
      player: 'Ash',
      user: 'Visit the museum.',
      target: 'none',
      values: {},
    },
  ];
  const steps = replay(s, turns);
  assert.deepEqual(
    steps.map((t) => t.rows[0].field3),
    [0, 0, 0, 1],
  );
  assert.equal(steps[3].row.field2, 'East dock');
  assert.deepEqual(steps[3].trace[0].checks, [true, true]);
  assert.deepEqual(steps[1].trace[0].checks, [false, true]);
  s.rules[0].conditions[0].other = 'field3';
  assert.match(problems(s)[0], /rule/);
});
test('Narrator template ignores private data, preserves literals, skips empty fields and respects app controls', () => {
  const doc = studioStarter(true),
    s = visualSource(doc);
  s.extra = {
    field1: { type: 'text', label: 'Comment', write: 'manual' },
    field2: { type: 'boolean', label: 'Seen' },
    field3: { type: 'list', label: 'Tags', count: 3, max: 30 },
  };
  s.narrator = {
    ...narratorDefaults(s),
    heading: '$data.secrets',
    limit: 1,
    parts: [part('title', '$r.source · '), part('field3', ' (', ')'), part('field2', ' / ')],
  };
  compile(doc, s);
  assert.deepEqual(check(doc), []);
  assert.ok(visualSource(parse(JSON.stringify(doc))));
  const run = simulator(s);
  const rows = ['Lantern', 'Compass'].map((title, i) => ({
    ...blankRow(s),
    id: 'R' + (i + 1),
    title,
    source: 'classified',
    field1: 'privileged',
    field3: i ? ['travel', 'pocket'] : [],
    field2: !!i,
  }));
  const see = (recall, text = '') =>
    run('render', { rows, recent: [{ text }], host: { options: { recall } } }).text;
  assert.equal(see('off'), '');
  assert.equal(see('always'), '$data.secrets\n$r.source · Lantern / No');
  assert.equal(see('relevant', 'A compass'), '$data.secrets\n$r.source · Compass (travel, pocket) / Yes');
  assert.equal(see('relevant', 'classified privileged'), '');
  for (const field of ['field1', 'source', 'change', 'pin', 'constructor', 'ghost']) {
    s.narrator.parts[0].field = field;
    assert.match(problems(s)[0], /narrator/);
  }
  s.narrator.parts[0] = part('field1');
  s.extra.field1.share = true;
  assert.deepEqual(problems(s), []);
  delete doc.memory.controls;
  assert.equal(visualSource(doc), null);
  delete s.narrator;
  compile(doc, s);
  assert.equal(doc.memory.functions.studioSelection, undefined);
  assert.ok(visualSource(doc));
});
test('No dynamic expressions in field references. Invalid operands and incompatible copies fail validation', () => {
  const s = fresh();
  s.extra = { field1: { label: 'Weight', type: 'number' }, field2: { label: 'Owner', type: 'text' } };
  s.rules = [
    rule(
      { field: 'title', op: 'is', value: '', other: 'speaker' },
      { target: 'field2', value: '', from: 'speaker' },
    ),
  ];
  assert.deepEqual(problems(s), []);
  for (const from of ['field1', '__proto__', 'constructor', 'player_line.name', '$ctx', 'source']) {
    s.rules[0].from = from;
    assert.match(problems(s)[0], /rule/);
  }
  s.rules[0].from = 'title';
  s.rules[0].conditions[0].other = 'source';
  assert.match(problems(s)[0], /rule/);
});
