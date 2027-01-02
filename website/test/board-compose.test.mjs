// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blankBoard,
  extension,
  node,
  lostBoard,
  lostTurns,
  buildBoard,
  boardProblems,
  editable,
  rehearse,
  wire,
  byId,
} from '../src/studio/board.mjs';
import { promisesBoard, promiseTurns } from '../src/studio/board-promises.mjs';
import { check } from '../src/studio/validate.mjs';

function add(doc, type, id, links = {}, settings = {}) {
  const g = doc.extensions[extension];
  g.nodes.push(node(type, id, 0, 0, settings));
  for (const [k, v] of Object.entries(links)) wire(g, v, id, k);
}
function exported(doc) {
  assert.deepEqual(boardProblems(doc), []);
  const a = JSON.parse(JSON.stringify(buildBoard(doc)));
  assert.deepEqual(check(a), []);
  assert.equal(editable(a), true);
  return a;
}
test('Two tables, different columns and one shared answer, plus a note and a button', () => {
  const draft = lostBoard();
  const g = draft.extensions[extension];
  add(draft, 'records', 'copy', { ...byId(g, 'items').links });
  add(draft, 'table', 'other', { rows: 'copy.rows' });
  add(
    draft,
    'table',
    'compact',
    { rows: 'items.rows' },
    { place: 'top', showPrevious: false, showTime: false },
  );
  add(draft, 'note', 'notice', { v1: 'extract.f1' }, { parts: ['Item '] });
  add(draft, 'suggest', 'draft', { v1: 'extract.f3' }, { parts: ['Visit '] });
  const agent = exported(draft);
  assert.equal(agent.steps.filter((s) => s.do === 'ask').length, 1);
  assert.equal(agent.memories.length, 2);
  assert.ok(agent.memories.every((b) => b.program.steps.every((s) => s.do !== 'ask')));
  const [first, second] = agent.memories;
  assert.equal(first.program.panels.index.ids.length, 2);
  assert.equal(second.program.panels.index.ids.length, 1);
  assert.equal(first.program.outputs.at(-1).place, 'top');
  const [reply, edited] = rehearse(agent, [
    lostTurns()[0],
    { scope: 'copy', edit: 'R1', newValue: 'Garden' },
  ]);
  assert.deepEqual(Object.keys(reply.requests), ['extract']);
  assert.deepEqual(reply.scopes.items.patch, reply.scopes.copy.patch);
  assert.equal(reply.outputs.length, 2);
  assert.equal(edited.scopes.copy.rows[0].field2, 'Garden');
  assert.equal(edited.scopes.items.rows[0].field2, 'Cabin');
  assert.deepEqual(edited.scopes.items.patch, {});
  assert.deepEqual(edited.outputs, []);
  first.bindings.title = first.bindings.value;
  assert.equal(editable(agent), false);
});
test('Fan out event rules, observations and time cues without losing separate list settings', () => {
  const d = promisesBoard();
  add(d, 'history', 'earlier', {}, { last: 4 });
  add(
    d,
    'transitions',
    'changes',
    { events: 'observe.events' },
    {
      rules: [
        { event: 'promised', action: 'start', label: '' },
        { event: 'signed', action: 'close', label: 'Signed' },
      ],
    },
  );
  add(
    d,
    'timeCue',
    'watch',
    { data: 'earlier.data' },
    { verbs: byId(d.extensions[extension], 'timing').verbs },
  );
  add(d, 'journal', 'other', { moves: 'changes.moves', cue: 'watch.cue' }, { prefix: 'X' });
  add(d, 'groups', 'viewone', { rows: 'other.rows' });
  add(d, 'groups', 'viewtwo', { rows: 'other.rows' }, { open: 'Active' });
  add(d, 'reminders', 'recall', { rows: 'records.rows' }, { heading: 'Second heading', recall: 'always' });
  const agent = exported(d);
  const [owner, consumer] = agent.memories;
  assert.equal(consumer.reuse, owner.scope);
  assert.equal(consumer.program.panels.index.ids.length, 6);
  assert.match(owner.program.steps[0].prompt, /signed/);
  const steps = rehearse(agent, promiseTurns().slice(0, 4));
  assert.deepEqual(Object.keys(steps[0].requests), ['observe']);
  assert.equal(steps[0].scopes.other.rows[0].id, 'X1');
  assert.match(steps[0].scopes.records.text, /Second heading/);
  assert.equal(steps[3].scopes.records.groups.overdue.length, 1);
  assert.equal(steps[3].scopes.other.groups.overdue.length, 1);
});
test('Independent readers, one list without a table, and a public branch coexist', () => {
  const d = promisesBoard();
  add(d, 'events', 'reader', { data: 'recent.data' }, { instruction: 'Read agreements.' });
  add(d, 'transitions', 'other_rule', { events: 'reader.events' });
  add(d, 'journal', 'other', { moves: 'other_rule.moves' });
  add(d, 'reminders', 'summary', { rows: 'other.rows' });
  add(d, 'number', 'score', { data: 'recent.data' }, { label: 'Points' });
  for (const key of ['a', 'b']) {
    add(d, 'panel', 'panel_' + key, { v1: 'score.value' });
    add(d, 'narrator', 'summary_' + key, { v1: 'score.value' });
  }
  const doc = exported(d);
  assert.equal(doc.memories[1].program.panels, undefined);
  assert.equal(doc.outputs.filter((o) => o.kind === 'panel').length, 2);
  assert.equal(new Set(doc.outputs.filter((o) => o.kind === 'channel').map((o) => o.name)).size, 2);
  const t = promiseTurns()[0];
  const [first, second] = rehearse(doc, [
    { ...t, reply: 'Points: 8' },
    { ...t, events: [], observations: { reader: [{ ...t.events[0], event: 'started' }] } },
  ]);
  assert.equal(first.values.score, 8);
  assert.deepEqual(Object.keys(first.requests).sort(), ['observe', 'reader']);
  assert.equal(first.scopes.other.rows.length, 0);
  assert.equal(second.scopes.other.rows.length, 1);
  assert.deepEqual(second.scopes.records.patch, {});
});
test('Lists can use deterministic readings with no Ask or implicit model', () => {
  const d = blankBoard();
  add(d, 'history', 'history');
  for (const key of ['item', 'owner', 'location'])
    add(d, 'text', key, { data: 'history.data' }, { label: key });
  add(d, 'records', 'log', { title: 'item.value', group: 'owner.value', value: 'location.value' });
  add(d, 'table', 'table', { rows: 'log.rows' });
  const doc = exported(d);
  const [res] = rehearse(doc, [{ reply: 'item: Compass\nowner: Lea\nlocation: Cabin' }]);
  assert.deepEqual(res.requests, {});
  assert.equal(res.scopes.log.rows[0].field2, 'Cabin');
  assert.throws(() => wire(d.extensions[extension], 'log.rows', 'item', 'data'), /matching socket/);
});
test('Private and public profiles cannot be silently merged, nested or made ambiguous', () => {
  const d = promisesBoard();
  add(d, 'note', 'notice', {}, { parts: ['Test'] });
  const doc = exported(d);
  const bad = (mutate) => {
    const x = structuredClone(doc);
    mutate(x);
    assert.ok(check(x).length);
  };
  bad((x) => x.memories.push(x.memories[0]));
  bad((x) => (x.memories[0].program.memories = [structuredClone(x.memories[0])]));
  bad((x) => (x.memories[0].reuse = 'unknown'));
  bad((x) => (x.memories[0].program.id = 'another'));
  bad((x) => delete x.memories);
  bad((x) => (x.requires.profiles = ['core']));
  bad((x) => x.memories[0].program.outputs.push(x.outputs[0]));
});
