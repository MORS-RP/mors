// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  blankRow,
  bools,
  compile,
  one,
  starter,
  template,
  testRules,
  visualSource,
} from '../src/studio/recipe.mjs';
import { check, limit, parse } from '../src/studio/validate.mjs';
import { keyStory, replay } from './support/simulation.mjs';
import { escape, pretty } from '../src/studio/ui.mjs';
import profiles from '../../tests/agents/0.2/profiles.json' with { type: 'json' };
import canonGuard from '../../examples/agents/0.2/Canon Guard.mors.agent.json' with { type: 'json' };
import promises from '../../examples/agents/0.2/Promises.mors.agent.json' with { type: 'json' };

test('both starters round-trip without a model, sample dialogue or host-specific extensions', () => {
  for (const blank of [true, false]) {
    const doc = starter(blank);
    assert.deepEqual(check(doc), []);
    assert.deepEqual(parse(pretty(doc)), doc);
    assert.ok(visualSource(parse(pretty(doc))));
    assert.doesNotMatch(pretty(doc), /brass key|The locked carriage|mors\.private/);
  }
  assert.notEqual(starter(true).id, starter(true).id);
  assert.notEqual(starter().id, promises.id);
});
test('all four reference programs keep their source on import and export', () => {
  const path = new URL('../../examples/agents/0.2/', import.meta.url);
  for (const file of fs.readdirSync(path).filter((f) => f.endsWith('.mors.agent.json'))) {
    const text = fs.readFileSync(new URL(file, path), 'utf8');
    const doc = parse(text);
    assert.equal(visualSource(doc), null);
    assert.deepEqual(parse(pretty(doc)), JSON.parse(text));
  }
});
for (const f of profiles)
  test('profile fixture ' + f.id, () => {
    const doc = structuredClone(promises);
    if (f.path.length) f.path.slice(0, -1).reduce((o, k) => o[k], doc)[f.path.at(-1)] = f.value;
    assert.equal(!check(doc).length, f.expect === 'accept');
  });
test('only an open record with a passed deadline changes, any and disabled are distinct', () => {
  const source = visualSource(starter());
  const run = () => replay(source, keyStory()).map((step) => step.row.status);
  assert.deepEqual(run(), ['open', 'overdue', 'kept']);
  source.rules[0].mode = 'any';
  assert.deepEqual(run(), ['overdue', 'overdue', 'overdue']);
  source.rules[0].enabled = false;
  assert.deepEqual(run(), ['open', 'open', 'kept']);
});
test('ordered rules, protected records, custom fields and text beginning with a dollar sign', () => {
  const doc = starter();
  const source = visualSource(doc);
  source.extra.field1 = { type: 'flag', options: bools, label: 'Urgent' };
  source.rules.push({
    ...template('blank'),
    when: 'update',
    conditions: [one('status', 'overdue'), one('field1', 'yes')],
    value: '$ctx.answer',
  });
  compile(doc, source);
  const input = { status: 'open', deadline: 'passed', field1: 'yes' };
  assert.equal(testRules(source, input, 'update').at(-1).after.note, '$ctx.answer');
  assert.equal(testRules(source, input, 'add').at(-1).after.note, '');
  assert.equal(testRules(source, { ...input, pin: 'yes' }, 'update').at(-1).after.status, 'open');
  assert.equal(blankRow(source).field1, 'no');
  assert.ok(visualSource(parse(pretty(doc))));
  assert.equal(doc.memory.functions.studioRule1.body.at(-1)[2][2].note, '$rule.value');
  source.rules.pop();
  compile(doc, source);
  assert.ok(!Object.hasOwn(doc.memory.functions, 'studioRule1'));
});
test('advanced edits never silently convert custom ME back into visual rules', () => {
  const doc = starter();
  doc.memory.functions.reduce.body = {};
  assert.equal(visualSource(doc), null);
  assert.deepEqual(parse(pretty(doc)).memory.functions.reduce.body, {});
});
test('invalid inputs do not become executable documents', () => {
  assert.throws(() => parse(']'));
  assert.throws(() => parse('x'.repeat(limit + 1)));
  assert.throws(() => parse('{"__proto__":{}}'));
  assert.throws(() => parse('{"format":"mors.agent","version":"0.1"}'));
  assert.equal(escape('<img src=x onerror="bad">'), '&lt;img src=x onerror=&quot;bad&quot;&gt;');
  const doc = starter();
  doc.memory.functions.reduce.body = ['if', true, {}, ['@undefined']];
  assert.throws(() => parse(pretty(doc)));
  const draft = starter();
  draft.memory.data.studio.rules.push(template('blank'));
  compile(draft, draft.memory.data.studio);
  assert.throws(() => parse(pretty(draft)), /Complete/);
});
test('schema and binding errors block export', () => {
  for (const mutation of [
    (d) => d.panels.index.ids.push('detail'),
    (d) => (d.outputs[1].widgets[0].value = 'memory.unknown'),
    (d) => (d.outputs[1].widgets[0].columns = []),
    (d) => (d.panels.editor.fields[0].max = 'missing'),
    (d) => (d.steps[0].role = 'ghost'),
    (d) => (d.privacy = { spoilers: true }),
    (d) => (d.memory.functions.reduce.body = ['if', true]),
  ]) {
    const doc = starter();
    mutation(doc);
    assert.throws(() => parse(pretty(doc)));
  }
});

test('Core agent round-trip preserves active lore and rejects incompatible triggers', () => {
  const agent = parse(pretty(canonGuard));
  assert.deepEqual(agent, canonGuard);
  assert.equal(visualSource(agent), null);
  agent.trigger.phase = 'before';
  assert.match(check(agent)[0], /after-reply/);
});
