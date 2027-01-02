// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blankRow,
  bools,
  compile,
  one,
  template,
  starter,
  visualSource,
  formField,
} from '../src/studio/recipe.mjs';
import { optionsFor } from '../src/studio/fields.mjs';
import { examples, keyStory, replay, previewPrompt } from '../src/studio/simulation.mjs';
import { parse } from '../src/studio/validate.mjs';

const recipe = () => visualSource(starter());
test('key dialogue creates one record and updates it with sparse, grounded proposals', () => {
  const turns = keyStory(),
    copy = structuredClone(turns);
  const [first, late, last] = replay(recipe(), turns);
  assert.deepEqual(first.previous, []);
  assert.equal('id' in first.proposal.changes[0], false);
  assert.deepEqual(late.proposal.changes, [{ id: 'R1', deadline: 'passed', quote: turns[1].text }]);
  assert.deepEqual(
    [first, late, last].map((t) => [t.id, t.row.status, t.pass, t.rows.length]),
    [
      ['R1', 'open', true, 1],
      ['R1', 'overdue', true, 1],
      ['R1', 'kept', true, 1],
    ],
  );
  assert.equal(last.row.due, 'at dawn');
  assert.equal(late.before.status, 'open');
  assert.deepEqual(late.changed.sort(), ['deadline', 'status']);
  assert.deepEqual(late.trace[0].checks, [true, true]);
  assert.ok(last.trace[0].skip);
  assert.deepEqual(turns, copy);
});
test('editing earlier turns recomputes later snapshots and expectations without changing the saved agent', () => {
  const doc = starter(),
    original = JSON.stringify(doc),
    source = visualSource(doc);
  const turns = keyStory();
  turns[0].values.task = 'Another task';
  turns[1].values.deadline = 'ahead';
  const [first, late, last] = replay(source, turns);
  assert.equal(late.pass, false);
  assert.equal(last.before.status, 'open');
  assert.equal(last.row.task, 'Another task');
  assert.equal(first.row.status, 'open');
  assert.equal(JSON.stringify(doc), original);
});
test('reordering or removing an origin cannot redirect a later change to another record', () => {
  const [a, b] = keyStory();
  const extra = { ...a, key: 'extra', values: { task: 'Another task' } };
  const [one, two, three] = replay(recipe(), [a, extra, b]);
  assert.deepEqual(
    two.rows.map((r) => r.id),
    ['R2', 'R1'],
  );
  assert.deepEqual(
    three.rows.map((r) => r.id),
    ['R1', 'R2'],
  );
  assert.equal(one.row.task, three.row.task);
  assert.equal(three.rows[1].status, 'open');
  for (const turns of [
    [extra, b],
    [extra, b, a],
  ]) {
    const [, missing] = replay(recipe(), turns);
    assert.match(missing.error, /no longer exists/);
    assert.equal(missing.pass, false);
    assert.equal(missing.rows[0].status, 'open');
  }
  assert.equal(replay(recipe(), [extra, a, b]).at(-1).id, 'R2');
});
test('quotes must occur in the latest exchange and respect the configured history window', () => {
  const [a, b, c] = keyStory();
  b.quote = "I'LL   bring you the brass key";
  c.quote = b.quote;
  const [, late, last] = replay(recipe(), [a, b, c]);
  assert.equal(late.pass, true);
  assert.match(last.error, /quote/);
  assert.equal(last.rows, late.rows);
  assert.match(replay(recipe(), [a, b], 1)[1].error, /quote/);
});
test('idle, invalid and protected turns leave memory untouched', () => {
  const source = recipe(),
    [a, b, c] = keyStory();
  source.rules.push(template('protect'));
  const steps = replay(source, [a, b, c, { ...b, values: { status: 'open' } }, { ...b, target: 'none' }]);
  assert.equal(steps[3].protectedRow, true);
  assert.equal(steps[3].row.status, 'kept');
  assert.deepEqual(steps[3].changed, []);
  assert.deepEqual(steps[4].proposal, { changes: [] });
  assert.equal(steps[4].rows, steps[2].rows);
  for (const values of [
    { task: '' },
    { task: 'key', pin: 'yes' },
    { task: 'key', status: 'mystery' },
    { task: 'key', field1: 'gone' },
  ]) {
    const [invalid] = replay(source, [{ ...a, values }]);
    assert.ok(invalid.error);
    assert.deepEqual(invalid.rows, []);
  }
});
test('prompt preview shows current fields and prior memory, without private notes or future lines', () => {
  const doc = starter(),
    source = visualSource(doc);
  source.rules.push({ ...template('blank'), value: 'Private note' }, template('remind'));
  compile(doc, source);
  const [first, late, last] = replay(source, keyStory());
  assert.equal(first.row.note, 'Private note');
  assert.ok(first.row.reminder);
  const prompt = previewPrompt(doc, late);
  assert.ok(prompt.includes(doc.steps[0].system));
  assert.ok(prompt.includes('"id":"R1"'));
  assert.ok(prompt.includes('"deadline":["unknown","ahead","passed"]'));
  assert.ok(prompt.includes(late.turn.text));
  assert.ok(!prompt.includes(last.turn.text));
  assert.doesNotMatch(prompt, /Private note|Ask Ada about the key/);
  assert.equal(last.row.reminder, '');
});
test('choices retain their stable keys across edits and round-trip in model descriptions and forms', () => {
  const doc = starter(),
    source = visualSource(doc);
  const original = optionsFor('Низкий, Средний, High');
  assert.deepEqual(original, { option_1: 'Низкий', option_2: 'Средний', high: 'High' });
  const options = optionsFor('Средний\nНизкий\nUrgent', original);
  assert.equal(Object.keys(options)[0], 'option_2');
  assert.equal(optionsFor('Low,LOW'), null);
  assert.equal(optionsFor('Low'), null);
  assert.equal(optionsFor('a'.repeat(65) + ',b'), null);
  assert.deepEqual(optionsFor('password, constructor'), { option_1: 'password', option_2: 'constructor' });
  source.extra.field1 = { type: 'choice', label: 'Priority', options };
  source.extra.field2 = { type: 'flag', label: 'Important', options: bools };
  doc.panels.editor.fields.push(formField('field1', source.extra.field1));
  compile(doc, source);
  const copy = parse(JSON.stringify(doc));
  assert.deepEqual(visualSource(copy), source);
  assert.match(copy.memory.data.descriptions.field1, /option_2 = Средний/);
  assert.equal(blankRow(source).field1, 'option_2');
  const turns = keyStory();
  Object.assign(turns[0].values, { field1: 'urgent', field2: 'yes' });
  source.rules[0].conditions.push(one('field1', 'urgent'), one('field2', 'yes'));
  assert.equal(replay(source, turns)[1].pass, true);
});
test('auto examples isolate the chosen rule and exercise defaults, trigger, protection and disabled rules', () => {
  const source = recipe();
  source.rules.unshift(template('remind'));
  const list = examples(source, 1);
  assert.equal(list[0].trace.after.status, 'overdue');
  assert.equal(list[0].trace.after.reminder, '');
  assert.ok(list[1].trace.skip);
  const missing = list.find((c) => c.missing === 'deadline');
  assert.equal(Object.hasOwn(missing.input, 'deadline'), false);
  assert.equal(missing.trace.before.deadline, 'unknown');
  assert.ok(missing.trace.skip);
  assert.ok(list.some((c) => c.event === 'add' && !c.trace.skip));
  assert.ok(list.some((c) => c.trace.skip.includes('Protected')));
  source.rules[1].when = 'add';
  assert.ok(examples(source, 1).some((c) => c.trace.skip.includes('trigger')));
  source.rules[1].enabled = false;
  assert.ok(examples(source, 1).every((c) => c.trace.skip));
  assert.deepEqual(examples(source, 3), []);
});
test('text cases combine repeated conditions, normalize words and expose missing and boundary input', () => {
  const source = recipe(),
    r = source.rules[0];
  r.conditions = ['gold', 'key'].map((value) => ({ field: 'task', op: 'contains', value }));
  r.conditions.push({ field: 'task', op: 'not', value: 'key' });
  const list = examples(source, 0);
  assert.equal(list[0].matches, true);
  const missing = list.find((x) => x.missing === 'task');
  assert.equal(missing.error, '');
  assert.equal(missing.trace.before.task, 'Bring back the brass key');
  assert.ok(list.find((x) => x.input.task === '').error);
  r.when = 'add';
  assert.ok(examples(source, 0).find((x) => x.missing === 'task').error);
  r.when = 'change';
  assert.ok(list.some((x) => x.input.task?.length === 320));
  r.conditions = [one('who', ' ADA '), { field: 'who', op: 'contains', value: 'adA' }];
  assert.equal(examples(source, 0)[0].matches, true);
  r.conditions = [{ field: 'who', op: 'empty', value: '' }];
  assert.equal(examples(source, 0)[0].matches, true);
  r.conditions = [one('who', 'Ada'), one('who', 'Lea')];
  assert.equal(examples(source, 0)[0].name, 'Closest match');
  r.mode = 'any';
  assert.equal(examples(source, 0)[0].matches, true);
  assert.equal(examples(source, 0)[1].matches, false);
});
test('model text is trimmed, folded to one line and capped by code point as in generated memory', () => {
  const [a] = keyStory();
  a.values.task = '  hello\n\nthere  ';
  a.values.who = '🍒'.repeat(321);
  const [step] = replay(recipe(), [a]);
  assert.equal(step.row.task, 'hello there');
  assert.equal(step.row.who, '🍒'.repeat(320));
});
