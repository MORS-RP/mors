// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { blankFlow, block, compileFlow, flowSource, lucien, newFlow, tryFlow } from '../src/studio/flow.mjs';
import { check, parse } from '../src/studio/validate.mjs';
import reference from '../../examples/agents/0.2/Lucien.mors.agent.json' with { type: 'json' };
import turns from '../../tests/agents/0.2/local.json' with { type: 'json' };

test('Lucien is a reproducible studio export, with no role or model call', () => {
  const doc = lucien();
  assert.deepEqual(doc, reference);
  assert.deepEqual(check(doc), []);
  assert.equal(doc.models, undefined);
  assert.ok(doc.steps.every((s) => s.do === 'memory'));
  const replay = tryFlow(parse(JSON.stringify(doc)), turns);
  for (const [i, t] of turns.entries()) {
    assert.deepEqual(replay[i].patch, t.patch);
    assert.deepEqual(replay[i].requests, {});
  }
  assert.equal(replay[2].values.idris, 22);
  assert.equal(replay[2].values.rank, 'B');
  assert.match(replay[5].narrator, /Идрис: 0/);
  assert.equal(tryFlow(doc, [...turns.slice(0, 2), { reply: 'Nothing new.' }]).at(-1).values.idris, 17);
});

test('blank flows compile unrelated fields without manual ME, and keep private values out of the channel', () => {
  const f = blankFlow();
  f.fields.push(
    { ...block('fuel', 'number', 'Fuel'), share: false },
    { ...block('dock', 'text', 'Dock'), visible: false },
  );
  const doc = newFlow(f);
  assert.deepEqual(check(doc), []);
  const [a, b] = tryFlow(doc, [{ reply: 'Fuel: 42; Dock: North' }, { reply: 'Fuel: 45 → 40; Dock: West' }]);
  assert.deepEqual(a.values, { fuel: 42, dock: 'North' });
  assert.equal(b.narrator, 'Dock: West');
  assert.equal(doc.outputs[1].widgets.length, 1);
  assert.equal(b.values.fuel, 40);
  f.fields[0].visible = false;
  compileFlow(doc, f);
  assert.deepEqual(check(doc), []);
  assert.equal(doc.panels, undefined);
  assert.equal(tryFlow(doc, [{ reply: 'Fuel: 42' }])[0].values.fuel, 42);
});

test('optional questions skip before fitting and simulate short choices with no record schema', () => {
  const f = blankFlow();
  f.fields = [
    block('signal', 'text', 'Signal'),
    {
      ...block('decide', 'yesno', 'Approved'),
      question: 'Did they agree?',
      condition: 'signal',
      equals: 'green',
    },
    {
      ...block('result', 'choice', 'Decision'),
      question: 'What changed?',
      condition: 'decide',
      equals: 'yes',
      options: 'left, stayed, unclear',
    },
  ];
  const doc = newFlow(f);
  assert.deepEqual(check(doc), []);
  const [a, b, c] = tryFlow(doc, [
    { reply: 'Signal: red' },
    { reply: 'Signal: green', answers: { decide: 'no' } },
    { reply: 'They agreed to stay.', answers: { decide: 'yes', result: 'stayed' } },
  ]);
  assert.deepEqual(a.requests, {});
  assert.deepEqual(b.patch, { signal: 'green', decide: 'no' });
  assert.deepEqual(Object.keys(b.requests), ['decide']);
  assert.deepEqual(c.patch, { decide: 'yes', result: 'stayed' });
  assert.doesNotMatch(c.requests.result, /Signal|Fields:|records|changes/);
  assert.throws(
    () => tryFlow(doc, [{ reply: 'Signal: green', answers: { decide: 'bad' } }]),
    /simulated answer/,
  );
});

test('reject broken bindings, avoid executing edited code and preserve literal user data', () => {
  const doc = lucien();
  doc.memory.functions.read_rank.body = 'replacement';
  assert.equal(flowSource(doc), undefined);
  assert.throws(() => tryFlow(doc, turns), /visual flow/);
  const a = lucien();
  a.steps[0].call = 'missing';
  assert.ok(check(a).length);
  const b = lucien();
  b.steps.reverse();
  b.steps.at(-1).do = 'ask';
  assert.ok(check(b).length);
  const f = blankFlow();
  f.fields.push(block('test', 'text', '$ctx.rows'));
  const t = newFlow(f);
  assert.deepEqual(tryFlow(t, [{ reply: '$ctx.rows: $data.secret' }])[0].patch, { test: '$data.secret' });
});

test('reordered object keys survive import while changes to program order stay in custom mode', () => {
  const pretty = JSON.stringify(lucien(), (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v,
  );
  const a = parse(pretty);
  assert.deepEqual(flowSource(a), flowSource(lucien()));
  assert.deepEqual(
    tryFlow(a, turns).map((s) => s.patch),
    turns.map((s) => s.patch),
  );
  [a.steps[0], a.steps[1]] = [a.steps[1], a.steps[0]];
  assert.equal(flowSource(a), undefined);
});

test('first run reads earlier values without replaying historical increments', () => {
  const a = lucien();
  a.trigger.every = 3;
  const [first, second, third] = tryFlow(a, [
    { reply: 'Ранг: C; Идрис: 14' },
    { user: 'Система: Идрис +5', reply: 'Кейлит: 32' },
    { user: 'Система: Идрис +1', reply: 'Ранг: C → C+' },
  ]);
  assert.deepEqual(first.patch, {});
  assert.deepEqual(second.patch, {});
  assert.deepEqual(third.patch, { rank: 'C+', idris: 15, kaelith: 32 });
});
