// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blankBoard,
  extension,
  node,
  wire,
  buildBoard,
  boardProblems,
  rehearse,
  editable,
} from '../src/studio/board.mjs';
import { check, parse } from '../src/studio/validate.mjs';
import { promisesBoard, promiseTurns } from '../src/studio/board-promises.mjs';

const roundTrip = (source) => {
  const doc = buildBoard(source);
  assert.deepEqual(boardProblems(doc), []);
  assert.deepEqual(check(doc), []);
  const restored = parse(JSON.stringify(doc));
  assert.equal(editable(restored), true);
  assert.deepEqual(buildBoard(restored), doc);
  return restored;
};
const final = (doc, ...steps) => rehearse(doc, steps).at(-1);
const [start, maybe, other, delay, done] = promiseTurns();
const change = (event, quote, values = {}) => ({
  user: quote,
  reply: 'Ada nods.',
  events: [{ event, task: 'brass key', quote, ...values }],
});
const manual = (task, who = 'Lea', pin = false) => ({
  edit: 'new',
  draft: { task, who, to: 'Ada', pin, status: 'open', due: 'before sunrise tomorrow' },
});

test('Promises from seven cards covers both commitments in six exchanges, including the empty fourth review', () => {
  const d = roundTrip(promisesBoard());
  assert.equal(d.extensions[extension].nodes.length, 7);
  assert.equal(d.steps.length, 1);
  assert.equal(d.outputs[0].budget, 384);
  assert.doesNotMatch(JSON.stringify(d), /brass key|secret passage|Lea/);
  const trace = rehearse(d, promiseTurns());
  assert.deepEqual(
    trace.map((s) => Object.values(s.groups).map((rows) => rows.length)),
    [
      [1, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
      [1, 1, 0],
      [1, 0, 1],
      [0, 0, 2],
    ],
  );
  assert.equal(trace[3].result, 'Time cue');
  assert.equal(trace[3].patch.P1.status, 'overdue');
  assert.match(trace[3].text, /overdue/);
  assert.equal(trace[4].patch.P1.source, start.events[0].quote);
  assert.equal(trace[4].patch.P1.change, done.events[0].quote);
  assert.deepEqual(
    trace[5].groups.closed.map((r) => r.state),
    ['Broken', 'Kept'],
  );
  assert.equal(trace[5].text, '');
  assert.ok(trace.every((step) => Object.keys(step.requests).length === 1));
  assert.doesNotMatch(trace[3].requests.observe, /"id":|"op":|"changes":|memory\.|"pin":|"source":/);
  assert.deepEqual(final(d, start, done, done).patch, {});
  assert.equal(final(d, start, done, start).patch.P2.status, 'open');
});

test('Time evidence needs an unambiguous owner, matched milestone, object and admission', () => {
  const d = promisesBoard();
  for (const user of [
    delay.user.replace('after sunrise', 'before sunrise'),
    delay.user.replace('after sunrise', 'after midnight'),
    delay.user.replace('The following morning', 'I imagine the following morning'),
    delay.user.replace('the key', 'the map'),
    delay.user.replace('found', 'sold'),
    'The following morning after sunrise, I wonder if I still have not found the key.',
    'The following morning after sunrise, I still have not found the key. But Ada has it already.',
  ])
    assert.deepEqual(final(d, start, { ...delay, user }).patch, {}, user);
  assert.deepEqual(final(d, start, { ...delay, player: 'Ada' }).patch, {});
  for (const pin of [true, false]) {
    const another = manual('return the silver key', 'Lea', pin);
    assert.deepEqual(final(d, start, another, delay).patch, {});
    assert.deepEqual(
      final(d, start, another, change('kept', 'I handed over the key.', { task: 'key' })).patch,
      {},
    );
    assert.equal(final(d, start, another, done).patch.P1.status, 'kept');
  }
  const noon = manual('deliver the letter');
  noon.draft.due = 'tomorrow by noon';
  assert.equal(
    final(d, noon, { ...delay, user: 'The next day, just past noon. I still have not delivered the letter.' })
      .patch.P1.status,
    'overdue',
  );
  assert.deepEqual(final(d, start, delay, delay).patch, {});
  assert.equal(
    final(d, start, {
      ...change('released', 'You owe me nothing.'),
      user: delay.user,
      reply: 'You owe me nothing.',
    }).patch.P1.status,
    'released',
  );
});

test('The deadline anchor survives a pin, changes on reschedule and clears on a manual removal', () => {
  const d = promisesBoard();
  const first = { ...start, clock: '06:00' };
  const pin = { edit: 'P1', draft: { pin: true }, clock: '09:45' };
  assert.deepEqual(final(d, first, pin).patch.P1.anchor, { turn: 0, clock: '06:00' });
  assert.deepEqual(final(d, first, pin, done).patch, {});
  assert.deepEqual(final(d, first, pin, delay).patch, {});
  assert.equal(final(d, first, pin, { edit: 'P1', draft: { due: '' } }).patch.P1.anchor, null);
  const later = {
    ...change('rescheduled', 'We agree on noon tomorrow.', { due: 'by noon tomorrow' }),
    clock: '12:00',
    day: 'Monday',
  };
  const step = final(d, first, delay, later);
  assert.deepEqual(step.patch.P1.anchor, { turn: 2, clock: '12:00', day: 'Monday' });
  assert.equal(step.patch.P1.status, 'open');
  assert.deepEqual(final(d, first, delay, change('rescheduled', 'We need more time.')).patch, {});
  assert.equal(final(d, first, change('delayed', 'It is already noon.')).patch.P1.status, 'overdue');
  assert.deepEqual(
    final(d, first, change('kept', 'I delivered the key.', { due: 'tomorrow' })).patch.P1.anchor,
    { turn: 0, clock: '06:00' },
  );
});

test('Ignore fabricated evidence, unknown events, malformed values and duplicate observations without losing a verified event', () => {
  const d = promisesBoard(),
    event = start.events[0];
  for (const invalid of [
    { ...event, quote: 'a different passage' },
    { ...event, quote: 'brass key' },
    { ...event, event: 'surprise' },
    { ...event, who: 7 },
    { ...event, task: 'a'.repeat(321) },
    null,
  ]) {
    assert.deepEqual(final(d, { ...start, events: [invalid] }).patch, {});
    assert.deepEqual(Object.keys(final(d, { ...start, events: [invalid, event, event] }).patch), ['P1']);
  }
  assert.throws(() => final(d, { ...start, events: [event, event, event, event] }), /number of events/);
  assert.deepEqual(final(d, start, start).patch, {});
  assert.deepEqual(final(d, start, maybe, { ...maybe, events: [event] }).patch, {});
  const pair = final(d, { ...start, reply: other.user, events: [event, other.events[0]] });
  assert.deepEqual(Object.keys(pair.patch), ['P1', 'P2']);
  assert.deepEqual(
    final(d, start, { ...done, events: [{ ...done.events[0], id: 'P1', task: 'unknown' }] }).patch,
    {},
  );
});

test('Only active records return to the narrator and memory evidence stays out of the model context', () => {
  const d = promisesBoard();
  const idle = { user: 'Rain.', reply: 'Quiet.' };
  const quiet = final(d, start, ...Array(5).fill(idle));
  assert.equal(quiet.text, '');
  assert.doesNotMatch(quiet.requests.observe, /I’ll bring/);
  assert.match(final(d, start, { ...idle, recall: 'always' }).text, /brass key/);
  assert.doesNotMatch(final(d, start, done, { ...idle, recall: 'always' }).text, /brass key/);
  assert.equal(final(d, start, { ...delay, recall: 'off' }).text, '');
  assert.doesNotMatch(final(d, manual('Read the map', 'Ada', true), idle).requests.observe, /Read the map/);
});

test('A blank board can track cases with a different vocabulary, no time cues and no narrator output', () => {
  const doc = blankBoard(),
    g = doc.extensions[extension];
  const add = (type, options = {}) => g.nodes.push(node(type, type, 0, 0, options));
  add('history', { last: 2 });
  add('events', { instruction: 'Report missing vessels and confirmed sightings.', context: 0 });
  add('transitions', {
    match: 'exact',
    rules: [
      { event: 'missing', action: 'start' },
      { event: 'sighted', action: 'close', label: 'Located' },
    ],
  });
  add('journal', { item: 'Vessel', actor: 'Captain', prefix: 'V', capacity: 1 });
  add('groups', { open: 'Missing', closed: 'Found' });
  wire(g, 'history.data', 'events', 'data');
  wire(g, 'events.events', 'transitions', 'events');
  wire(g, 'transitions.moves', 'journal', 'moves');
  wire(g, 'journal.rows', 'groups', 'rows');
  const d = roundTrip(doc),
    case1 = change('missing', 'The Red Gull is missing.', { task: 'Red Gull', who: 'Ira' });
  assert.equal(final(d, case1).patch.V1.status, 'open');
  assert.equal(final(d, case1).text, '');
  assert.doesNotMatch(final(d, case1, maybe).requests.events, /Red Gull/);
  assert.deepEqual(final(d, case1, change('sighted', 'We sighted the Gull.', { task: 'Gull' })).patch, {});
  assert.equal(
    final(d, case1, change('sighted', 'Red Gull is back.', { task: 'Red Gull' })).groups.closed[0].state,
    'Located',
  );
  assert.throws(() => final(d, case1, manual('Blue Heron')), /limit/);
  assert.equal(d.memory.functions.fallback, undefined);
  assert.ok(!JSON.stringify(d).includes('promised'));
});

test('Invalid rules, missing connections and changed executable content cannot be rehearsed', () => {
  for (const bad of ['open', 'promised', 'constructor', 'not a key']) {
    const d = promisesBoard();
    d.extensions[extension].nodes.find((n) => n.type === 'transitions').rules[1].event = bad;
    assert.ok(boardProblems(d).length);
    assert.deepEqual(buildBoard(d).steps, []);
  }
  const d = promisesBoard();
  d.memory.functions.reduce.body = {};
  assert.equal(editable(d), false);
  assert.throws(() => rehearse(d, [start]), /do not match/);
  const damaged = promisesBoard();
  delete damaged.extensions[extension].nodes.find((n) => n.type === 'journal').links.cue;
  assert.ok(boardProblems(damaged).length);
});

test('The timing vocabulary can be changed on the board without editing the generated program', () => {
  const source = promisesBoard(),
    timing = source.extensions[extension].nodes.find((n) => n.type === 'timeCue');
  Object.assign(timing, {
    relative: 'завтра',
    before: 'до',
    after: 'после',
    markers: 'рассвета',
    pending: 'я ещё не',
    nextDay: 'на следующее утро',
    interval: 'сразу',
    exceptions: 'если, но',
    verbs: [{ verb: 'принести', forms: 'нашла, принесла' }],
  });
  const d = roundTrip(source);
  const task = manual('принести ключ');
  task.draft.due = 'завтра до рассвета';
  const after = {
    player: 'Lea',
    user: 'На следующее утро сразу после рассвета. Я ещё не нашла ключ.',
    reply: 'Ада ждёт.',
  };
  const reviewed = final(d, task, after);
  assert.equal(reviewed.patch.P1.status, 'overdue');
  assert.equal(reviewed.before.P1, 'Open');
  assert.deepEqual(final(d, task, { ...after, user: after.user + ' Но Ада уже получила его.' }).patch, {});
});

test('The author can let a verified delay override a proposed outcome for the same record only', () => {
  const d = promisesBoard();
  const mistake = {
    ...delay,
    events: [
      {
        event: 'broken',
        task: 'brass key',
        quote: 'I return empty-handed. I’m sorry, Ada. I still haven’t found the key.',
      },
    ],
  };
  const result = final(d, start, mistake);
  assert.equal(result.result, 'Time cue priority');
  assert.equal(result.patch.P1.status, 'overdue');
  assert.equal(final(d, start, mistake, done).patch.P1.status, 'kept');
  const different = {
    ...mistake,
    reply: 'The secret passage was disclosed.',
    events: [{ event: 'broken', task: 'secret passage', quote: 'The secret passage was disclosed.' }],
  };
  assert.deepEqual(Object.keys(final(d, start, other, different).patch), ['P2']);
  const both = final(d, start, other, { ...different, events: [...mistake.events, ...different.events] });
  assert.equal(both.patch.P1.status, 'overdue');
  assert.equal(both.patch.P2.status, 'broken');
  assert.equal(
    final(d, start, {
      ...mistake,
      reply: 'I release you now.',
      events: [{ event: 'released', task: 'brass key', quote: 'I release you now.' }],
    }).patch.P1.status,
    'released',
  );
  d.extensions[extension].nodes.find((n) => n.type === 'transitions').rules[2].preferDelay = false;
  assert.equal(final(roundTrip(d), start, mistake).patch.P1.status, 'broken');
});
