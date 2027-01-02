// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alertBoard,
  mixedFlow,
  blankBoard,
  extension,
  buildBoard,
  boardProblems,
  byId,
  wire,
  node,
  removeLinks,
  arrange,
  editable,
  rehearse,
  lucienBoard,
  guardBoard,
  guardTurns,
  visualCopy,
} from '../src/studio/board.mjs';
import { check, parse } from '../src/studio/validate.mjs';
import { lucien } from '../src/studio/flow.mjs';
import guard from '../../examples/agents/0.2/Canon Guard.mors.agent.json' with { type: 'json' };
import turns from '../../tests/agents/0.2/local.json' with { type: 'json' };

function sheet() {
  const doc = blankBoard(),
    g = doc.extensions[extension];
  const add = (type, id, options = {}, links = {}) => {
    const next = node(type, id, 0, 0, options);
    g.nodes.push(next);
    for (const [key, source] of Object.entries(links)) wire(g, source, id, key);
    return next;
  };
  return { doc, g, add };
}
function exported(doc) {
  const built = buildBoard(doc);
  assert.deepEqual(boardProblems(built), []);
  assert.deepEqual(check(built), []);
  const reopened = parse(JSON.stringify(built));
  assert.equal(editable(reopened), true);
  assert.deepEqual(buildBoard(reopened), built);
  return reopened;
}
test('from blank, a labelled tracker and a shared reading work without the model', () => {
  const { doc, g, add } = sheet();
  assert.notEqual(doc.key, blankBoard().key);
  assert.ok(boardProblems(doc).length);
  add('history', 'source', { prefix: 'Update' });
  add('text', 'stage', { label: 'Stage', initial: 'Near', options: 'Near, Far' }, { data: 'source.data' });
  add(
    'number',
    'heat',
    { label: 'Heat', min: -20, max: 90, equals: 'Far' },
    { data: 'source.data', condition: 'stage.value' },
  );
  add('panel', 'screen', { label: 'Weather' }, { v1: 'stage.value', v2: 'heat.value' });
  add('narrator', 'summary', { budget: 112 }, { v1: 'heat.value' });
  arrange(g);
  const d = exported(doc);
  assert.equal(d.models, undefined);
  assert.equal(d.outputs[0].budget, 112);
  const snapshots = rehearse(d, [
    { reply: 'Stage: Near; Heat: 30' },
    { reply: 'Stage: Far; Heat: 30 → 44' },
    { user: 'Update: Heat +3', reply: 'Silence' },
  ]);
  assert.deepEqual(
    snapshots.map((x) => x.values.heat),
    [0, 44, 47],
  );
  assert.equal(snapshots[2].narrator, 'Heat: 47');
});
test('Lucien replay matches the reference patches. Repositioning only changes graph coordinates', () => {
  const d = exported(lucienBoard()),
    replay = rehearse(d, turns);
  assert.deepEqual(
    replay.map((x) => x.patch),
    turns.map((x) => x.patch),
  );
  assert.equal(replay[2].values.rank, 'B');
  assert.equal(replay[2].values.idris, 22);
  assert.equal(d.models, undefined);
  const moved = structuredClone(d);
  moved.extensions[extension].nodes[2].x += 73;
  assert.deepEqual(exported(moved).memory, d.memory);
  assert.deepEqual(exported(moved).steps, d.steps);
});
test('from blank, a report can branch, verify, remember, gate outputs and forget old values', () => {
  const { doc, add } = sheet();
  add('history', 'lines', { role: 'assistant' });
  add(
    'ask',
    'extract',
    { instruction: 'Pick a word.', fields: [{ id: 'f1', name: 'A word', options: '', optional: false }] },
    { s1: 'lines.data' },
  );
  add('test', 'deny', { value: 'skip' }, { value: 'extract.f1' });
  add('find', 'verify', { min: 1 }, { s1: 'lines.data', value: 'extract.f1', when: 'deny.no' });
  add('once', 'words', { capacity: 1 }, { value: 'verify.text' });
  add('note', 'report', { parts: ['Heard “'], tail: '”.' }, { when: 'words.yes', v1: 'words.text' });
  const agent = exported(doc);
  const play = (answer, reply = answer) => ({ reply, answers: { extract: { f1: answer } } });
  const steps = rehearse(agent, [
    play('skip'),
    play('rose'),
    play('Rose'),
    play('fern', 'not there'),
    play('herb'),
    play('rose'),
  ]);
  assert.deepEqual(
    steps.map((t) => t.outputs[0]?.text),
    [undefined, 'Heard “rose”.', undefined, undefined, 'Heard “herb”.', 'Heard “rose”.'],
  );
  assert.deepEqual(steps[2].memory.words, ['rose']);
  assert.equal(steps[2].traces.words, 'Repeated');
  assert.equal(agent.steps.find((s) => s.id === 'extract').answer.json.f1, 'text');
});
test('Canon Guard uses exactly one scheduled model question and filters repeated or unverified findings', () => {
  const d = exported(guardBoard()),
    samples = guardTurns(),
    replay = rehearse(d, samples);
  assert.equal(d.steps.filter((s) => s.do === 'ask').length, 1);
  assert.deepEqual(
    replay.map((x) => Object.keys(x.requests).length),
    [0, 0, 1, 0, 0, 1],
  );
  assert.deepEqual(
    replay.map((x) => x.outputs.length),
    [0, 0, 2, 0, 0, 0],
  );
  assert.equal(replay[5].traces.seen, 'Repeated');
  assert.match(replay[2].outputs[0].text, /Active lore/);
  assert.equal(JSON.stringify(d).includes('wax'), false);
  for (const change of [
    (t) => (t.reply = '“' + t.reply + '”'),
    (t) => (t.answers.check.f1 = 'changed'),
    (t) => (t.lore = 'The gate is\nsealed with wax.'),
    (t) => (t.answers.check.f2 = 'An invention'),
    (t) => (t.answers.check.f3 = t.answers.check.f2),
    (t) => {
      t.lore = '';
      t.card = '';
    },
  ]) {
    const copy = structuredClone(samples);
    change(copy[2]);
    const result = rehearse(d, copy)[2];
    assert.deepEqual(result.memory, {});
    assert.deepEqual(result.outputs, []);
  }
  samples[2].card = samples[2].lore;
  samples[2].lore = '';
  assert.match(rehearse(d, samples)[2].outputs[0].text, /Character card/);
});
test('incompatible sockets, cycles, dangling links and template injection block unsafe edits', () => {
  const { doc, g, add } = sheet();
  add('history', 'source');
  add('ask', 'question', { instruction: 'Choose.' }, { s1: 'source.data' });
  const test = add('test', 'first', { value: 'yes' }, { value: 'question.f1' });
  add('test', 'second', { value: 'no' }, { value: 'question.f1', when: 'first.yes' });
  add('note', 'out', { parts: ['Hello'] }, { when: 'second.yes' });
  assert.throws(() => wire(g, 'first.no', 'first', 'when'), /loop/);
  assert.throws(() => wire(g, 'second.no', 'first', 'when'), /loop/);
  assert.throws(() => wire(g, 'first.yes', 'out', 'v1'), /matching/);
  assert.deepEqual(boardProblems(doc), []);
  test.value = '{{ #set foo }}';
  assert.ok(boardProblems(doc).length);
  assert.ok(check(buildBoard(doc)).length);
  test.value = 'yes';
  removeLinks(g, 'question', 'f1');
  assert.ok(boardProblems(doc).some((i) => i.id === 'first'));
});
test('do not overwrite hand-edited programs, import only the matching visual copies', () => {
  for (const old of [guard, lucien()]) {
    assert.equal(editable(visualCopy(old)), true);
    assert.equal(visualCopy({ ...old, description: 'changed by hand' }), undefined);
  }
  const doc = guardBoard();
  doc.steps[0].prompt += 'New rule.';
  assert.equal(editable(doc), false);
  assert.throws(() => rehearse(doc, guardTurns()), /match/);
  const file = guardBoard();
  byId(file.extensions[extension], 'witness').links.when = 'canon.yes';
  assert.equal(editable(file), false);
});
test('source limits and upstream skips are applied during local tests', () => {
  const { doc, add } = sheet();
  add('history', 'recent', { tokens: 3, role: 'assistant' });
  add('number', 'count', { label: 'Count' }, { data: 'recent.data' });
  add('panel', 'display', {}, { v1: 'count.value' });
  const v = rehearse(exported(doc), [
    { user: 'Count: 9', reply: 'Count: 4' },
    { reply: 'Count: 15; extra details' },
  ]);
  assert.deepEqual(
    v.map((r) => r.values.count),
    [4, 4],
  );
});

test('a live panel, narrator and an alert share one reading without any model', () => {
  const agent = exported(alertBoard());
  assert.equal(mixedFlow(agent.extensions[extension]), true);
  assert.equal(agent.memory, undefined);
  assert.equal(agent.requires.state, 'S2');
  assert.equal(agent.models, undefined);
  assert.deepEqual(agent.outputs.map((o) => o.kind).sort(), ['channel', 'note', 'panel']);
  const snapshots = rehearse(agent, turns);
  assert.deepEqual(
    snapshots.map((x) => x.patch),
    turns.map((t) => t.patch),
  );
  assert.deepEqual(
    snapshots.map((x) => x.outputs.length),
    [0, 0, 1, 0, 0, 0],
  );
  assert.equal(snapshots[2].outputs[0].text, 'Идрис · Доверие выросло до 22!');
  assert.match(snapshots[2].narrator, /Идрис: 22/);
  assert.equal(snapshots[2].traces.threshold, 'Yes');
  assert.ok(snapshots.every((t) => !Object.keys(t.requests).length));
  const privateAgent = lucienBoard();
  assert.ok(privateAgent.memory);
  assert.notEqual(privateAgent.key, agent.key);
  assert.notEqual(privateAgent.id, agent.id);
});

test('from blank, changes, levels and crossings can gate notes and suggestions independently', () => {
  const { doc, add } = sheet();
  add('history', 'feed');
  add('number', 'heat', { label: 'Heat' }, { data: 'feed.data' });
  add('panel', 'meter', {}, { v1: 'heat.value' });
  add('note', 'changed', { parts: ['Now '] }, { v1: 'heat.value', when: 'heat.changed' });
  for (const op of ['rising', 'falling', 'above', 'below']) {
    add('test', op, { op, value: '20' }, { value: 'heat.value' });
    add('suggest', 'show_' + op, { parts: [op] }, { when: op + '.yes' });
  }
  const agent = exported(doc);
  const play = rehearse(agent, [
    { reply: 'Heat: 17' },
    { reply: 'Heat: 20' },
    { reply: 'Heat: 30' },
    { reply: 'Heat: 30' },
    { reply: 'No reading.' },
    { user: 'System: Heat -11', reply: 'Cooling.' },
    { reply: 'Heat: 25' },
  ]);
  assert.deepEqual(
    play.map((t) => t.outputs.map((o) => o.text).sort()),
    [
      ['Now 17', 'below'],
      ['Now 20', 'above', 'rising'],
      ['Now 30', 'above'],
      ['above'],
      ['above'],
      ['Now 19', 'below', 'falling'],
      ['Now 25', 'above', 'rising'],
    ],
  );
});
test('a Canon Guard report can share a run with a panel using a second history source', () => {
  const doc = guardBoard(),
    g = doc.extensions[extension];
  g.nodes.push(
    node('history', 'updates', 0, 0, { prefix: 'Edit' }),
    node('number', 'level', 0, 0, { label: 'Level' }),
    node('panel', 'display'),
  );
  wire(g, 'updates.data', 'level', 'data');
  wire(g, 'level.value', 'display', 'v1');
  const agent = exported(doc);
  const samples = guardTurns();
  samples[2].user = 'Edit: Level +7';
  const results = rehearse(agent, samples);
  assert.equal(agent.steps.filter((s) => s.do === 'ask').length, 1);
  assert.deepEqual(
    results.map((t) => t.values.level),
    [0, 0, 7, 7, 7, 7],
  );
  assert.match(results[2].outputs[0].text, /Active lore/);
  assert.equal(results[5].traces.seen, 'Repeated');
});
test('a model reading can change a panel and notify with the same single answer', () => {
  const { doc, add } = sheet();
  add('history', 'messages');
  add(
    'choice',
    'mood',
    { label: 'Mood', question: 'Which mood?', options: 'Sunny, Cloudy', initial: 'Sunny' },
    { data: 'messages.data' },
  );
  add('panel', 'meter', {}, { v1: 'mood.value' });
  add('note', 'news', { parts: ['Mood is '] }, { when: 'mood.changed', v1: 'mood.value' });
  const agent = exported(doc);
  const t = { reply: 'It looks grey.', answers: { mood: 'Cloudy' } };
  const replay = rehearse(agent, [t, t]);
  assert.equal(agent.steps.filter((s) => s.do === 'ask').length, 1);
  assert.equal(replay[0].values.mood, 'Cloudy');
  assert.equal(replay[0].outputs[0].text, 'Mood is Cloudy');
  assert.equal(replay[1].outputs.length, 0);
});
test('threshold checks require numeric inputs, while plain text supports exact comparisons', () => {
  const { doc, add } = sheet();
  add('history', 'feed');
  const field = add('number', 'level', { label: 'Level' }, { data: 'feed.data' });
  const cmp = add('test', 'limit', { value: '0x10', op: 'rising' }, { value: 'level.value' });
  add('note', 'notify', { parts: ['Alert'] }, { when: 'limit.yes' });
  assert.match(boardProblems(doc)[0].text, /whole number/);
  cmp.value = '1';
  field.type = 'text';
  field.initial = '';
  field.options = '';
  assert.match(boardProblems(doc)[0].text, /tracked number/);
  cmp.op = 'is';
  assert.equal(rehearse(exported(doc), [{ reply: 'Level: 01' }])[0].outputs.length, 0);
});

test('a moving threshold uses both previous readings and alerts once per crossing', () => {
  const { doc, add } = sheet();
  add('history', 'feed');
  for (const id of ['score', 'target']) add('number', id, { label: id }, { data: 'feed.data' });
  add('test', 'cross', { op: 'rising' }, { value: 'score.value', other: 'target.value' });
  add('note', 'success', { parts: ['Passed'] }, { when: 'cross.yes' });
  const result = rehearse(
    exported(doc),
    ['score: 10; target: 20', 'target: 10', 'score: 15', 'target: 20', 'score: 22'].map((reply) => ({
      reply,
    })),
  );
  assert.deepEqual(
    result.map((t) => t.outputs.length),
    [0, 1, 0, 0, 1],
  );
});
