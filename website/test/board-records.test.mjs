// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blankBoard,
  extension,
  buildBoard,
  boardProblems,
  byId,
  wire,
  node,
  editable,
  rehearse,
  lostBoard,
  lostTurns,
} from '../src/studio/board.mjs';
import { check, parse } from '../src/studio/validate.mjs';
const compiled = (doc) => {
  const result = buildBoard(doc);
  assert.deepEqual(boardProblems(result), []);
  assert.deepEqual(check(result), []);
  const reopened = parse(JSON.stringify(result));
  assert.equal(editable(reopened), true);
  assert.deepEqual(buildBoard(reopened), result);
  return reopened;
};
const fact = (name = 'Silver compass', owner = 'Lea', place = 'Cabin') => ({
  player: 'Lea',
  reply: owner + ' kept the ' + name.toLowerCase() + ' in the ' + place + '.',
  clock: '10:00',
  answers: { extract: { f1: name, f2: owner, f3: place } },
});

test('Lost & found runs a private table, local match and manual edit from a single file', () => {
  const d = compiled(lostBoard()),
    samples = lostTurns(),
    steps = rehearse(d, samples);
  assert.deepEqual(
    steps.map((t) => t.reason),
    ['Added', 'Added', 'Tied matches', 'Updated', 'Manual edit'],
  );
  assert.deepEqual(
    steps.map((t) => Object.keys(t.requests).length),
    [1, 1, 0, 0, 0],
  );
  assert.deepEqual(
    steps.map((t) => Object.keys(t.patch)),
    [['R1'], ['R2'], [], ['R1'], ['R1']],
  );
  assert.equal(steps[3].patch.R1.field4, 'Cabin');
  assert.equal(steps[3].patch.R1.field3, '08:15');
  assert.equal(steps[4].patch.R1.field4, 'Dock');
  assert.equal(steps[4].patch.R1.field3, '09:40');
  assert.equal(steps[4].rows[1].field2, 'Cabin');
  assert.equal(steps[4].rows[0].field2, 'Harbour office');
  assert.equal(steps[4].rows[0].field5, 'Lea · Silver compass');
  assert.doesNotMatch(JSON.stringify(d), /brass compass|Harbour office|silver compass/i);
  assert.doesNotMatch(steps[1].requests.extract, /silver compass|changes|field1|R1|existing records/i);
  assert.deepEqual(Object.keys(d.steps[0].answer.json), ['item', 'owner', 'location']);
  assert.equal(d.steps.at(-1).do, 'memory');
  assert.deepEqual(
    d.outputs[1].widgets[0].columns.map((c) => c.label),
    ['Owner · Item', 'Location', 'Previous location', 'Last moved at'],
  );
  assert.equal(d.panels.editor.submit, 'save');
});
test('pins, unrelated speakers, missing scene values and ties never redirect a change', () => {
  const [, brass, tie, move] = lostTurns();
  const edits = [
    fact(),
    brass,
    { edit: 'R1', newValue: 'Cabin', pin: true, clock: '08:10' },
    tie,
    move,
    { ...move, player: 'Ari' },
    { ...move, place: '' },
    fact('Silver compass', 'Lea', 'Park'),
  ];
  const steps = rehearse(lostBoard(), edits);
  assert.deepEqual(
    steps.slice(3).map((t) => t.reason),
    ['Tied matches', 'Protected', 'No match', 'No scene value', 'Protected'],
  );
  assert.ok(steps.slice(3).every((t) => !Object.keys(t.patch).length));
  assert.equal(steps.at(-1).rows.find((r) => r.id === 'R1').field3, '10:00');
  const missing = { ...move, user: 'I left my silver compass there.' };
  assert.equal(rehearse(lostBoard(), [fact(), missing]).at(-1).reason, 'No observation');
});
test('evidence must be within one message and a partial name cannot make a new record', () => {
  const bad = { ...fact(), reply: 'Lea keeps it in the cabin.', user: 'Silver compass' };
  const steps = rehearse(lostBoard(), [
    fact(),
    bad,
    { ...bad, answers: { extract: { f1: 'Silver compass', f2: 'Lea' } } },
    fact('compass'),
    fact('silver compass', 'LEA', 'Cabin'),
    fact('silver compass', 'Lea', 'Dock'),
    fact('Silver compass', 'Jo', 'Yard'),
  ]);
  assert.deepEqual(
    steps.map((t) => t.reason),
    [
      'Added',
      'Incomplete or unverified',
      'Incomplete or unverified',
      'Partial name',
      'Unchanged',
      'Updated',
      'Added',
    ],
  );
  assert.equal(steps[5].rows[0].title, 'Silver compass');
  assert.equal(steps[5].rows[0].field4, 'Cabin');
  assert.equal(steps[6].rows.length, 2);
});
test('a different list can start from manual records and use a fixed value without any model or scene', () => {
  const d = blankBoard(),
    g = d.extensions[extension];
  g.nodes.push(
    node('history', 'recent'),
    node('match', 'rule', 0, 0, { cues: 'completed', fixed: 'Done' }),
    node('records', 'tasks', 0, 0, { titleName: 'Task', groupName: 'Assigned to', valueName: 'Status' }),
    node('table', 'display'),
  );
  wire(g, 'recent.data', 'rule', 'data');
  wire(g, 'rule.update', 'tasks', 'update');
  wire(g, 'tasks.rows', 'display', 'rows');
  d.trigger.every = 2;
  const result = compiled(d);
  assert.equal(result.models, undefined);
  assert.equal(result.memory.scene, undefined);
  const start = { edit: 'new', newName: 'Garden wall', newGroup: 'Pip', newValue: 'Planned' };
  const move = { player: 'Pip', user: 'I completed the garden wall.', reply: 'Well done!' };
  const steps = rehearse(result, [start, move, move]);
  assert.deepEqual(
    steps.map((t) => t.reason),
    ['Manual entry', 'Waiting for next run', 'Updated'],
  );
  assert.equal(steps[2].patch.R1.field2, 'Done');
  assert.equal(steps[2].patch.R1.field4, 'Planned');
  assert.ok(steps.every((t) => !Object.keys(t.requests).length));
});
test('unbound answers, invalid cue settings and altered Memory cannot silently execute', () => {
  const d = lostBoard(),
    g = d.extensions[extension],
    list = byId(g, 'items'),
    rule = byId(g, 'locate');
  delete list.links.value;
  assert.ok(boardProblems(d).length);
  list.links.value = 'extract.f3';
  rule.cues = ' ';
  assert.ok(boardProblems(d).length);
  rule.cues = 'here';
  delete rule.links.set;
  assert.ok(boardProblems(d).length);
  rule.fixed = 'Somewhere';
  const next = compiled(d);
  next.memory.functions.decide.body = { patch: {} };
  assert.equal(editable(next), false);
  assert.throws(() => rehearse(next, lostTurns()), /match/);
});
