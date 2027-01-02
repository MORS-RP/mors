// SPDX-License-Identifier: Apache-2.0
import { deadlineStarter, deadlineStory } from '../src/studio/deadline.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  studioStarter,
  starter,
  upgradeDoc,
  blankRow,
  fieldMap,
  template,
  one,
  compile,
  problems,
  visualSource,
} from '../src/studio/recipe.mjs';
import { draftFields } from '../src/studio/data.mjs';
import { simulator } from '../src/studio/local.mjs';
import { keyStory, replay, examples } from '../src/studio/simulation.mjs';
import { check, parse } from '../src/studio/validate.mjs';
import { caption } from '../src/studio/fields.mjs';

const extension = {
  field1: { type: 'number', label: 'Priority', default: 2 },
  field2: { type: 'boolean', label: 'Urgent' },
  field3: { type: 'list', label: 'Tags', count: 8, max: 120 },
  field4: { type: 'object', properties: ['city', 'country'], label: 'Address' },
  field5: { type: 'date', write: 'scene_date', label: 'First seen' },
  field6: { type: 'choice', options: { low: 'Low', high: 'High' }, label: 'Stakes' },
  field7: { type: 'text', write: 'manual', label: 'Memo', default: '$literal' },
};
const lateRule = {
  ...template('late'),
  when: 'idle',
  scope: 'set1',
  conditions: [one('status', 'open'), { field: 'due', op: 'contains', value: 'sunrise' }],
  groups: [
    {
      mode: 'any',
      conditions: [
        { field: 'player_line', op: 'contains', value: 'after sunrise' },
        { field: 'scene_clock', op: 'after', value: '07:00' },
      ],
    },
  ],
  actions: [
    { target: 'note', value: '$Still outstanding' },
    { target: 'deadline', value: 'passed' },
  ],
};
function rich() {
  const doc = studioStarter();
  const source = doc.memory.data.studio;
  source.extra = structuredClone(extension);
  source.collections = [
    {
      id: 'set1',
      name: 'Active',
      mode: 'any',
      conditions: [one('status', 'open'), one('status', 'overdue')],
      limit: 18,
      sort: 'relevance',
      boost: true,
    },
  ];
  source.response.context = 'set1';
  source.rules.push(structuredClone(lateRule));
  doc.panels.editor.fields = Object.entries(fieldMap(source)).flatMap(([k, f]) => draftFields(k, f));
  doc.outputs[1].widgets[0].value = 'memory.set1';
  doc.outputs[1].widgets[0].columns.push({ key: 'field3', label: 'Tags' }, { key: 'field4', label: 'Address' });
  doc.outputs
    .find((o) => o.id === doc.panels.detail.ids[0])
    .widgets.push(
      { type: 'text', value: 'memory.field3', label: 'Tags' },
      { type: 'text', value: 'memory.field4', label: 'Address' },
    );
  compile(doc, source);
  return { doc, source, run: simulator(source) };
}

const quote = 'Bring me the brass key before sunrise.';
const change = { op: 'add', task: 'Bring the brass key', who: 'Ada', to: 'Lea', due: 'before sunrise', quote };
const ctx = (rows = [], text = quote) => ({
  rows,
  ids: rows.map((r) => r.id),
  recent: [{ role: 'user', text, name: 'Lea' }],
  host: { scene: { scene_date: 'Midwinter' } },
});
function apply(run, c, changes, limited = false) {
  const { audit } = run('prepare', c);
  return run('reduce', { ...c, audit, answer: JSON.stringify({ changes }), limited });
}
test('Both new starter files round-trip as ordinary 0.2. Custom programs stay custom.', () => {
  for (const a of [studioStarter(), studioStarter(true), rich().doc]) {
    assert.deepEqual(check(a), []);
    const copy = parse(JSON.stringify(a));
    assert.deepEqual(visualSource(copy), a.memory.data.studio);
    copy.memory.functions.reduce.body = {};
    assert.equal(visualSource(copy), null);
  }
});
test('Old visual documents keep their version until the author upgrades', () => {
  const a = starter(),
    s = visualSource(a);
  assert.equal(s.version, 1);
  a.steps[0].prompt = 'My own instructions';
  upgradeDoc(a, s);
  assert.equal(visualSource(a).version, 2);
  assert.equal(a.steps[0].prompt, 'My own instructions');
  assert.deepEqual(check(a), []);
});
test('Data types, form fields, automatic scene input and presentation stay separate', () => {
  const { run } = rich();
  const { R1 } = apply(run, ctx(), [
    { ...change, field3: ['brass', 'iron'], field4: { city: 'Kyiv', country: 'Ukraine' } },
  ]);
  assert.equal(R1.field1, 2);
  assert.equal(R1.field2, false);
  assert.equal(R1.field5, 'Midwinter');
  assert.equal(R1.field6, 'low');
  assert.equal(R1.field7, '$literal');
  assert.equal(caption({}, R1.field4), 'city · Kyiv / country · Ukraine');
  assert.equal(caption({}, false), 'No');
  assert.equal(caption({}, 0), '0');
  const edit = { ...ctx([{ id: 'R1', ...R1 }]), id: 'R1' };
  const draft = run('form', edit);
  assert.equal(draft.field1, '2');
  assert.equal(draft.field3, 'brass\niron');
  assert.equal(draft.field4_city, 'Kyiv');
  const saved = run('save', { ...edit, draft: { ...draft, field1: '-2', field2: true, field4_city: 'Lviv' } });
  assert.deepEqual(saved.value, { ...R1, field1: -2, field2: true, field4: { city: 'Lviv', country: 'Ukraine' } });
  const view = run('inspect', edit);
  assert.equal(view.field3, 'brass, iron');
  assert.equal(view.field4, 'city · Kyiv / country · Ukraine');
  assert.ok(!Object.hasOwn(view, 'source'));
  assert.equal(view.canReveal, true);
  assert.equal(run('sources', edit).source, quote);
  assert.ok(!Object.hasOwn(run('overview', edit).all[0], 'source'));
});
test('Format, required values, evidence, count and type errors reject the entire batch', () => {
  const { run } = rich();
  for (const bad of [
    { who: undefined },
    { task: '  ' },
    { quote: 'brass key' },
    { quote: 'invented supporting passage' },
    { unexpected: true },
    { pin: 'yes' },
    { field2: 'true' },
    { field1: 1.5 },
    { field5: 'forged' },
    { field7: 'leak' },
    { field4: { city: 'X' } },
    { field3: [1] },
    { field6: 'fake' },
    { op: 'create' },
    { id: 'R9' },
  ]) {
    assert.throws(() => apply(run, ctx(), [change, { ...change, task: 'More', ...bad }]));
  }
  assert.throws(() => apply(run, ctx(), [change], true));
  assert.throws(() => apply(run, ctx(), Array(4).fill(change)), /limit/);
});
test('Field ownership, deadlines and duplicate checks cover the batch and existing rows', () => {
  const { source } = rich();
  source.extra.field1.write = 'add';
  source.extra.field2.updateRequired = true;
  const run = simulator(source);
  assert.throws(
    () => apply(run, ctx(), [change, { ...change, task: ' BRING  the brass KEY  ' }]),
    /active record/,
  );
  const saved = apply(run, ctx(), [change, { ...change, to: 'Nia' }]);
  assert.deepEqual(Object.keys(saved), ['R1', 'R2']);
  const c = ctx([{ id: 'R1', ...saved.R1 }]);
  c.host.scene.scene_date = 'Summer';
  assert.throws(() => apply(run, c, [change]), /active record/);
  const update = { op: 'update', id: 'R1', deadline: 'passed', quote };
  assert.throws(() => apply(run, c, [update]));
  assert.throws(() => apply(run, c, [{ ...update, field1: 5, field2: true }]));
  const { R1 } = apply(run, c, [{ ...update, field2: false }]);
  assert.equal(R1.field5, 'Midwinter');
  assert.equal(R1.status, 'overdue');
  assert.equal(R1.task, change.task);
  assert.equal(R1.source, quote);
  assert.equal(R1.change, quote);
});
test('Only visible records are sent or updated. Excluded data stays private.', () => {
  const { run, source } = rich();
  const secret = 'private-not-in-prompt';
  const row = { ...blankRow(source), task: 'Key', who: 'Ada', source: secret, note: secret, field7: secret };
  const c = ctx([
    { ...row, id: 'R1' },
    { ...row, id: 'R2', task: secret, pin: 'yes' },
    { ...row, id: 'R3', task: secret, status: 'kept' },
  ]);
  const { prompt, audit } = run('prepare', c);
  assert.deepEqual(audit.ids, ['R1']);
  assert.ok(!prompt.includes(secret));
  assert.ok(!prompt.includes('field7'));
  for (const id of ['R2', 'R3', 'R4'])
    assert.throws(() => apply(run, c, [{ op: 'update', id, status: 'broken', quote }]), /visible/);
});
test('User-defined collection, grouped conditions and two additional actions handle an empty proposal', () => {
  const { run, source } = rich();
  const row = { ...blankRow(source), task: 'Key', who: 'Ada', due: 'before sunrise', id: 'R1' };
  const rows = [
    row,
    { ...row, task: 'Guard the secret', due: '', id: 'R2' },
    { ...row, id: 'R3', task: 'Guard the house', pin: 'yes' },
    { ...row, id: 'R4', status: 'kept' },
  ];
  const c = ctx(rows, 'The next morning, after sunrise, I still have no key.');
  c.recent.push({ name: 'Ada', role: 'assistant', text: 'Ada nods.' });
  const p = apply(run, c, []);
  assert.deepEqual(Object.keys(p), ['R1']);
  assert.equal(p.R1.status, 'overdue');
  assert.equal(p.R1.note, '$Still outstanding');
  assert.equal(p.R1.deadline, 'passed');
  assert.deepEqual(apply(run, ctx(rows), []), {});
  const timed = ctx(rows);
  timed.host.scene.scene_clock = '07:01';
  assert.deepEqual(apply(run, timed, []), p);
  source.collections[0].conditions = [one('status', 'overdue')];
  assert.deepEqual(apply(simulator(source), timed, []), {});
});
test('Relevance, boost, date order and limit affect selection, never the source collection', () => {
  const { source } = rich();
  const c = source.collections[0];
  c.limit = 1;
  const r = { ...blankRow(source), task: 'Wander through the woods', who: 'Ada' };
  const input = ctx([
    { ...r, id: 'R1' },
    { ...r, id: 'R2', status: 'overdue' },
    { ...r, id: 'R3', task: 'the brass key' },
  ]);
  const first = () => simulator(source)('prepare', input).audit.ids[0];
  assert.equal(first(), 'R3');
  input.recent = [];
  assert.equal(first(), 'R2');
  c.sort = 'oldest';
  assert.equal(first(), 'R3');
  c.sort = 'recent';
  assert.equal(first(), 'R1');
  assert.equal(input.rows.length, 3);
});
test('Toggles change the generated contract and keep the evidence layout', () => {
  const { doc, source } = rich();
  const panel = doc.outputs.find((o) => o.id === 'studio_evidence');
  panel.title = 'Read the line';
  source.response.evidence = false;
  source.response.update = false;
  source.response.quote = 'whole';
  compile(doc, source);
  const run = simulator(source);
  assert.equal(doc.memory.data.examples.update, undefined);
  assert.ok(!doc.memory.data.instructions.includes('op "update"'));
  assert.throws(() => apply(run, ctx(), [{ ...change, quote: 'Bring me the brass key' }]), /quote/);
  const { R1 } = apply(run, ctx(), [change]);
  assert.ok(!Object.hasOwn(R1, 'source'));
  const read = { id: 'R1', rows: [{ ...R1, id: 'R1', source: 'old' }] };
  assert.equal(run('inspect', read).canReveal, false);
  assert.deepEqual(run('sources', read), {});
  assert.throws(() => apply(run, ctx(read.rows), [{ id: 'R1', op: 'update', status: 'broken', quote }]));
  source.response.evidence = true;
  compile(doc, source);
  assert.equal(doc.outputs.find((o) => o.id === panel.id).title, 'Read the line');
});
test('Typed scenarios expose the real prompt, projected panels and empty-turn trace', () => {
  const { source } = rich();
  const story = keyStory();
  story[0].values.due = 'at sunrise';
  story[1] = { ...story[1], target: 'none', values: {}, text: 'It is after sunrise.' };
  const steps = replay(source, story);
  assert.deepEqual(
    steps.map((t) => t.row?.status),
    ['open', 'overdue', 'kept'],
  );
  assert.ok(steps.every((t) => t.pass));
  assert.deepEqual(steps[1].changedIds, ['R1']);
  assert.equal(steps[1].trace[1].skip, '');
  assert.equal(steps[2].panels.set1.length, 0);
  assert.ok(steps[1].prompt.includes('R1'));
  assert.ok(examples(source, 1).some((c) => !c.trace.skip));
});
test('Invalid fields, collections and incomplete action values get actionable validation', () => {
  const { source, doc } = rich();
  const bad = structuredClone(source);
  bad.extra.field4.properties = ['constructor'];
  assert.ok(problems(bad).length);
  const broken = structuredClone(source);
  broken.collections[0].conditions = [one('scene_clock', '12:00')];
  assert.ok(problems(broken).length);
  const r = source.rules[0];
  r.target = 'field1';
  r.value = '2.5';
  compile(doc, source);
  assert.ok(visualSource(doc));
  assert.match(check(doc)[0], /Complete/);
});

test('The visual deadline example applies the idle rule only with matching dialogue and task', () => {
  const doc = deadlineStarter();
  const source = visualSource(parse(JSON.stringify(doc)));
  const story = deadlineStory();
  const trace = replay(source, story);
  assert.deepEqual(
    trace.map((t) => t.row.status),
    ['open', 'overdue', 'kept'],
  );
  assert.ok(trace.every((t) => t.pass));
  assert.equal(trace[1].row.field1, 'Midwinter Eve');
  assert.deepEqual(trace[1].proposal.changes, []);
  assert.equal(trace[1].row.note, 'The key was still missing at dawn.');
  assert.ok(!JSON.stringify(doc).includes(story[1].text));
  for (const text of [
    'It’s before dawn. Ada still hasn’t brought the key.',
    'It’s past dawn. Ada brought the key.',
  ]) {
    const altered = structuredClone(story);
    altered[1].text = text;
    const step = replay(source, altered)[1];
    assert.equal(step.rows[0].status, 'open');
    assert.equal(step.pass, false);
    assert.equal(step.changedIds.length, 0);
  }
});
test('Scene context can fill local fields without inclusion in the generated prompt', () => {
  const { source, run } = rich();
  const c = ctx();
  assert.ok(!run('prepare', c).prompt.includes('Midwinter'));
  assert.equal(apply(run, c, [change]).R1.field5, 'Midwinter');
  source.response.shareScene = true;
  assert.ok(simulator(source)('prepare', c).prompt.includes('Midwinter'));
});
test('A protected match does not crowd out the first available record in a limited prompt', () => {
  const { source } = rich();
  source.collections[0].limit = 1;
  const r = { ...blankRow(source), task: 'Key', who: 'Ada' };
  const input = ctx([
    { ...r, id: 'R1', pin: 'yes' },
    { ...r, id: 'R2', task: 'Second record' },
  ]);
  const run = simulator(source);
  const { audit } = run('prepare', input);
  assert.deepEqual(audit.ids, ['R2']);
  assert.deepEqual(audit.scopes.set1, ['R2']);
  assert.deepEqual(
    run('overview', input).set1.map((r) => r.id),
    ['R1'],
  );
});
test('An invalid quote leaves prior panels intact and the next turn can update the original ID', () => {
  const { source } = rich(),
    turns = keyStory();
  turns[1].quote = 'Fabricated evidence from nowhere';
  const results = replay(source, turns);
  assert.ok(results[1].error);
  assert.equal(results[1].panels.set1[0].status, 'open');
  assert.equal(results[2].row.status, 'kept');
  assert.equal(results[2].row.id, 'R1');
});
test('Typed conditions compare numbers, booleans and lists and keep changes atomic at the configured capacity', () => {
  const { source } = rich();
  source.response.capacity = 1;
  source.rules.push({
    ...template('late'),
    conditions: [
      { field: 'field1', op: 'gt', value: '10' },
      one('field2', 'false'),
      { field: 'field3', op: 'contains', value: 'Key' },
    ],
    target: 'field1',
    value: '12',
    actions: [{ target: 'field2', value: 'true' }],
  });
  const run = simulator(source);
  const result = apply(run, ctx(), [{ ...change, field1: 11, field3: ['key'] }]);
  assert.equal(result.R1.field1, 12);
  assert.equal(result.R1.field2, true);
  assert.throws(() => apply(run, ctx(), [change, { ...change, to: 'Someone else' }]), /record limit/);
});
