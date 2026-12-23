// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { evaluate, truthy, UNKNOWN } from '../src/expr.js';
import { blocksThatRun, compareWithSource, checkChoices } from '../src/runs.js';
import { convertToMors } from '../src/index.js';
import { suggestChoices, applyChoices } from '../src/choices.js';

const here = fileURLToPath(new URL('./fixtures/', import.meta.url));

test('expressions follow MORS Logic values (Preset §7.4)', () => {
  const opt = { pov: 'first', extras: ['gore'], on: true, n: '01' };
  const e = (s) => evaluate(s, { opt, chat: UNKNOWN });
  assert.equal(e("opt.pov == 'first'"), true);
  assert.equal(e("'gore' in opt.extras"), true);
  assert.equal(e("'x' not in opt.extras"), true);
  assert.equal(e('opt.n == 1'), true);
  assert.equal(e('not opt.on or opt.missing'), false);
  assert.equal(e("opt.pov ~ '-' ~ len(opt.extras)"), 'first-1');
  assert.equal(e("default(opt.missing, 'x')"), 'x');
  assert.equal(e('chat.flag'), UNKNOWN);
  assert.equal(e('opt.on or chat.flag'), true); // decided without the chat
  assert.equal(e('opt.on and chat.flag'), UNKNOWN);
  assert.equal(truthy('false'), false);
  assert.equal(truthy('off'), true);
  assert.throws(() => evaluate('a < b < c', {}));
});

test('which blocks run; compared with the SillyTavern prompt list; every answer', () => {
  const r = convertToMors(readFileSync(`${here}st-preset-full.json`, 'utf8'), { filename: 'Harbour Inn.json' });
  const runs = blocksThatRun(r.output);
  assert.equal(runs.get('brisk_prose'), true);
  assert.equal(runs.get('lush_prose'), false);
  assert.equal(runs.get('swipe_hint'), false); // only on swipes and regenerations
  assert.equal(runs.get('prefill'), false); // the model can't take a prefill by default
  assert.equal(blocksThatRun(r.output, { type: 'swipe' }).get('swipe_hint'), true);
  assert.equal(blocksThatRun(r.output, { group: true }).get('group_nudge'), true);
  const cmp = compareWithSource(r.output);
  assert.deepEqual(cmp.differences, []);
  assert.ok(cmp.compared >= 15);
  // after turning the style switches into a choice, defaults still match and each answer swaps one block
  const [c] = suggestChoices(r.output);
  const applied = applyChoices(r.output, [{ option: c.option, label: 'Style', blocks: c.blocks.map((b) => b.id),
    values: Object.fromEntries(c.blocks.map((b) => [b.id, b.value])) }]).doc;
  assert.deepEqual(compareWithSource(applied).differences, []);
  const lush = checkChoices(applied).find((x) => x.value === 'lush');
  assert.deepEqual(lush.changed.sort(), ['brisk_prose: true -> false', 'lush_prose: false -> true']);
});

test('a separate regex pack converts with the preset', () => {
  const preset = readFileSync(`${here}st-preset.json`, 'utf8');
  const pack = JSON.stringify([{ id: 'x', scriptName: 'Hide notes', findRegex: '/<note>.*?<\\/note>/gs', replaceString: '', trimStrings: [],
    placement: [2], disabled: false, markdownOnly: true, promptOnly: false, runOnEdit: true, substituteRegex: 0, minDepth: null, maxDepth: null }]);
  const r = convertToMors(preset, { filename: 'p.json', regex: [pack] });
  assert.equal(r.output.transforms[0].name, 'Hide notes');
  assert.ok(r.notes.some((n) => n.code === 'regex_added'));
  assert.equal(r.check.verdict, 'pass');
});
