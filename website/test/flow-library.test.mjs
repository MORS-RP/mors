// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { examples, openFlow, startFlow } from '../src/studio/flow-library.mjs';
import { editable, extension } from '../src/studio/board.mjs';
import { parse } from '../src/studio/validate.mjs';
import { lucien } from '../src/studio/flow.mjs';
import originalGuard from '../../examples/agents/0.2/Canon Guard.mors.agent.json' with { type: 'json' };
import originalPromises from '../../examples/agents/0.2/Promises.mors.agent.json' with { type: 'json' };

test('Studio starts on an independent empty canvas, including for retired and unknown links', () => {
  const keys = new Set();
  for (const key of [null, 'flow', 'inventory', 'unrecognized', 'constructor']) {
    const { doc, demo } = startFlow(key);
    assert.deepEqual(doc.extensions[extension].nodes, []);
    assert.equal(demo, 'blank');
    assert.ok(!keys.has(doc.key));
    keys.add(doc.key);
  }
  for (const key of ['promises', 'deadline']) assert.equal(startFlow(key).demo, 'promisesFlow');
});

test('each example opens as cards and an exported copy reopens unchanged without sample turns', () => {
  for (const example of examples) {
    const { doc, demo } = startFlow(example.key);
    assert.equal(demo, example.demo);
    assert.equal(editable(doc), true, example.key);
    const opened = openFlow(parse(JSON.stringify(doc)));
    assert.deepEqual(opened, { doc });
  }
});

test('only recognized originals can be offered as new canvas copies', () => {
  for (const original of [originalGuard, lucien()]) {
    const { doc, copy } = openFlow(original);
    assert.equal(copy, true);
    assert.equal(doc.id, original.id);
    assert.equal(editable(doc), true);
  }
  assert.throws(() => openFlow(originalPromises), /no editable Flow canvas/);
  const { doc } = startFlow('canon-guard');
  doc.steps[0].system += ' Custom instruction.';
  assert.throws(() => openFlow(doc), /do not match/);
});
