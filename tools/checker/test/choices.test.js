// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { convertToMors, checkText } from '../src/index.js';
import { suggestChoices, applyChoices } from '../src/choices.js';

const here = fileURLToPath(new URL('./fixtures/', import.meta.url));
const converted = () => convertToMors(readFileSync(`${here}st-preset-full.json`, 'utf8'), { filename: 'Harbour Inn.json' }).output;

function preset(blocks, extra = {}) {
  return { format: 'mors.preset', version: '0.1', id: 'test.choices', name: 'Choices', blocks, ...extra };
}

test('switches that set one variable to different values are a choice', () => {
  const list = suggestChoices(converted());
  assert.equal(list.length, 1);
  const [c] = list;
  assert.equal(c.option, 'style');
  assert.equal(c.max, 1);
  assert.deepEqual(c.default, ['brisk']);
  assert.deepEqual(c.blocks.map((b) => [b.id, b.value]), [['brisk_prose', 'brisk'], ['lush_prose', 'lush']]);
  assert.equal(c.confidence, 'high'); // the heading says "pick one", and the variable agrees
});

test('headings and title tags; conflicting defaults lower the confidence', () => {
  const doc = preset([
    { id: 'a', title: 'Third person [PICK 1: POV]', content: 'A', toggle: { default: true } },
    { id: 'b', title: 'First person [PICK 1: POV]', content: 'B', toggle: { default: false } },
    { id: 'c', title: 'Gritty', content: 'C', group: 'tone', toggle: { default: true } },
    { id: 'd', title: 'Gentle', content: 'D', group: 'tone', toggle: { default: true } },
    { id: 'e', title: 'Spicy', content: 'E', group: 'extras', toggle: { default: true } },
    { id: 'f', title: 'Long', content: 'F', group: 'extras', toggle: { default: false } },
  ], { groups: [{ id: 'tone', label: 'Tone: pick one' }, { id: 'extras', label: 'Extras (stackable)' }] });
  const list = suggestChoices(doc);
  const by = Object.fromEntries(list.map((c) => [c.option, c]));
  assert.equal(by.pov.confidence, 'high');
  assert.deepEqual(by.pov.blocks.map((b) => b.label), ['Third person', 'First person']);
  assert.equal(by.tone.confidence, 'low'); // two on by default under "pick one"
  assert.match(by.tone.evidence.join(' '), /ask the author/);
  assert.equal(by.extras.confidence, 'low');
  assert.equal(by.extras.max, 2);
});

test('applying a choice keeps the default prompt and rewrites references', () => {
  const doc = converted();
  // a block elsewhere that reads one of the switches
  doc.blocks.push({ id: 'echo', content: '{{#if opt.lush_prose}}Lush is on.{{/if}}' });
  const [c] = suggestChoices(doc);
  const r = applyChoices(doc, [{ option: c.option, label: 'Prose style', blocks: c.blocks.map((b) => b.id),
    values: Object.fromEntries(c.blocks.map((b) => [b.id, b.value])), labels: { brisk_prose: 'Brisk', lush_prose: 'Lush' } }]);
  assert.deepEqual(r.problems, []);
  const opt = r.doc.options.find((o) => o.id === 'style');
  assert.deepEqual(opt, { id: 'style', label: 'Prose style', group: 'style_pick_one', type: 'choice',
    choices: [{ value: 'brisk', label: 'Brisk' }, { value: 'lush', label: 'Lush' }], default: 'brisk' });
  const b = (id) => r.doc.blocks.find((x) => x.id === id);
  assert.equal(b('brisk_prose').toggle, undefined);
  assert.equal(b('brisk_prose').when, "opt.style == 'brisk'");
  assert.equal(b('echo').content, "{{#if (opt.style == 'lush')}}Lush is on.{{/if}}");
  assert.equal(checkText(JSON.stringify(r.doc)).verdict, 'pass');
});

test('multi-select choices, split blocks and mistakes', () => {
  const doc = preset([
    { id: 'x', title: 'X', content: 'X', toggle: { default: true } },
    { id: 'x_2', title: 'X (2)', content: 'more X', when: 'opt.x' },
    { id: 'y', title: 'Y', content: 'Y', toggle: { default: true } },
    { id: 'z', title: 'Z', content: 'Z' },
  ]);
  const r = applyChoices(doc, [{ option: 'extras', label: 'Extras', blocks: ['x', 'y'], max: 2, min: 0 }]);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.doc.options[0].default, ['x', 'y']);
  assert.equal(r.doc.blocks[0].when, "'x' in opt.extras");
  assert.equal(r.doc.blocks[1].when, "('x' in opt.extras)");
  assert.equal(checkText(JSON.stringify(r.doc)).verdict, 'pass');

  const bad = applyChoices(doc, [
    { option: 'x', blocks: ['x', 'y'] },
    { option: 'one', blocks: ['x', 'z'] },
    { option: 'two', blocks: ['x', 'y'], max: 1 },
  ]);
  assert.equal(bad.problems.length, 3);
  assert.match(bad.problems[0], /already used/);
  assert.match(bad.problems[1], /has no switch/);
  assert.match(bad.problems[2], /default has 2 answers/);
});

test('a heading after its switches, and switches that open with the same tag', () => {
  const doc = preset([
    { id: 'intro', title: 'Intro', content: 'Hello.', toggle: { default: true } },
    { id: 'cot_a', title: 'Realism mode', content: '<reasoning>\nA', toggle: { default: true } },
    { id: 'cot_b', title: 'Novel mode', content: '<reasoning>\nB', toggle: { default: false } },
    { id: 'after', title: 'Feed', content: 'C', group: 'cot', toggle: { default: false } },
  ], { groups: [{ id: 'cot', label: 'CHOOSE ONLY 1 REASONING' }],
    native: { 'sillytavern@1.20.1': { prompts: [{ block: 'intro' }, { block: 'cot_a' }, { block: 'cot_b' }, { group: 'cot' }, { block: 'after' }] } } });
  const [c] = suggestChoices(doc);
  assert.deepEqual(c.blocks.map((b) => b.id), ['cot_a', 'cot_b']);
  assert.equal(c.label, 'REASONING'); // the "choose only 1" part is the form's job, not the question's name
  assert.equal(c.confidence, 'high');
  assert.deepEqual(c.blocks.map((b) => b.value), ['realism', 'novel']);
});

test('pick counts written as words, and the "pick …:" part leaves the question name', () => {
  const doc = preset([
    { id: 'keeper', title: 'Voice: Keeper', content: 'A', group: 'voices', toggle: { default: true } },
    { id: 'gull', title: 'Voice: Gull', content: 'B', group: 'voices', toggle: { default: false } },
    { id: 'ledger', title: 'Voice: Ledger', content: 'C', group: 'voices', toggle: { default: true } },
  ], { groups: [{ id: 'voices', label: '━━ Pick up to TWO: narrator voices ━━' }] });
  const [c] = suggestChoices(doc);
  assert.deepEqual([c.label, c.option, c.max, c.confidence], ['narrator voices', 'narrator_voices', 2, 'high']);
});
