// SPDX-License-Identifier: Apache-2.0
// The trace viewer's logic: open a trace, explain a turn, compare two traces (Trace 0.3 §5, §6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkText } from '../src/index.js';
import { loadTrace } from '../src/trace/load.js';
import { explainTurn, explainRun, explainEvent, isRedacted } from '../src/trace/explain.js';
import { compareTraces } from '../src/trace/compare.js';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const read = (p) => readFileSync(`${repo}${p}`, 'utf8');
const lantern = () => read('examples/trace/lantern-turn.json');
const redacted = () => read('examples/trace/lantern-turn.redacted.json');
const harbor = () => read('examples/trace/harbor-town.json');
const preset = JSON.parse(read('examples/preset/lantern.json'));

test('the checker reads Trace 0.2 and 0.3 examples', () => {
  for (const f of ['lantern-turn.json', 'lantern-turn.redacted.json', 'harbor-town.json']) {
    const r = checkText(read(`examples/trace/${f}`), { filename: f });
    assert.equal(r.kind, 'trace', f);
    assert.equal(r.verdict, 'pass', `${f}: ${JSON.stringify(r.items)}`);
  }
  const bad = JSON.parse(lantern());
  bad.turns[0].generation = 'sideways';
  const r = checkText(JSON.stringify(bad));
  assert.equal(r.verdict, 'fail');
  assert.ok(r.items.some((i) => i.code === 'schema' && /generation/.test(i.where)));
  assert.equal(checkText(JSON.stringify({ ...bad, version: '0.9' })).items[0].code, 'format.version');
});

test('load: version, schema and turns in seq order', () => {
  const l = loadTrace(lantern());
  assert.equal(l.ok, true);
  assert.equal(l.version, '0.3');
  assert.deepEqual(l.records, ['assembly', 'assembly.reads', 'assembly.transforms', 'commit', 'commit.reads', 'commit.transforms']);
  assert.equal(l.turns.length, 1);
  assert.equal(l.turns[0].parts.assembly, true);
  assert.equal(l.turns[0].parts.lore, false);

  const h = loadTrace(harbor());
  assert.equal(h.ok, true);
  assert.equal(h.version, '0.2');
  assert.deepEqual(h.records, ['lore']);
  assert.equal(h.turns[0].loreOnly, true);

  // turns and events share seq: the timeline follows it, not the lists
  const doc = JSON.parse(lantern());
  const second = { ...structuredClone(doc.turns[0]), id: 'g2', seq: 5 };
  doc.turns.push(second);
  doc.producer.records.push('events');
  doc.events = [{ seq: 3, kind: 'hide', message_id: 'm1', hidden: true }];
  const t = loadTrace(doc);
  assert.equal(t.ok, true, JSON.stringify(t.errors));
  assert.deepEqual(t.timeline.map((x) => `${x.type}${x.position}`), ['turn0', 'event0', 'turn1']);

  assert.equal(loadTrace('{ nope').problem, 'json');
  assert.equal(loadTrace('{"format": "mors.lore", "version": "0.1"}').problem, 'not_trace');
  assert.equal(loadTrace('{"format": "mors.trace", "version": "0.1"}').problem, 'version');
  const broken = JSON.parse(lantern());
  delete broken.run.books;
  const b = loadTrace(broken);
  assert.equal(b.problem, 'schema');
  assert.ok(b.errors.some((e) => /books/.test(e.detail)));
  assert.equal(b.turns.length, 1, 'a document that fails the schema still lists its turns');
});

test('explain the Lantern turn: blocks, prompt origins, state and reply', () => {
  const l = loadTrace(lantern());
  const v = explainTurn(l.doc, 0, { preset });
  assert.equal(v.presetUsed, true);
  assert.deepEqual(v.tabs, ['prompt', 'notInPrompt', 'state', 'reply', 'lore']);
  assert.equal(v.raw.assembly.blocks.length, 24);

  // Not in the prompt: one sentence per block that did not run
  const notRun = Object.fromEntries(v.notInPrompt.blocks.items.map((b) => [b.id, b.sentence.text]));
  assert.deepEqual(Object.keys(notRun), ['pov_second', 'chat_start', 'continue_nudge', 'impersonate', 'raw_example']);
  assert.equal(notRun.pov_second, 'its condition was false: opt.pov == \'second_present\' (opt.pov is "third_past")');
  assert.equal(notRun.chat_start, 'its condition was false: history.count < 3 (history.count is 4)');
  assert.equal(notRun.raw_example, 'switched off in the preset’s options (raw_example is off)');
  assert.equal(notRun.continue_nudge, 'only runs for continue (this turn was normal)');
  assert.equal(notRun.impersonate, 'only runs for impersonate (this turn was normal)');
  // without the preset, the sentences still give the value read and the turn's generation
  const bare = explainTurn(l.doc, 0);
  const bareNotRun = Object.fromEntries(bare.notInPrompt.blocks.items.map((b) => [b.id, b.sentence.text]));
  assert.equal(bareNotRun.pov_second, 'its condition was false (opt.pov is "third_past")');
  assert.equal(bareNotRun.continue_nudge, 'doesn’t run for this kind of generation (normal)');
  const nothing = Object.fromEntries(v.notInPrompt.gaveNothing.items.map((b) => [b.id, b.sentence.text]));
  assert.equal(nothing.setup, 'ran but wrote nothing (it only sets values)');
  assert.equal(nothing.summary, 'nothing to show: the summary channel is empty');
  assert.ok(v.notInPrompt.changed.items.some((c) => /replaced by the card’s own post-history instructions/.test(c.sentence.text)));
  assert.ok(v.notInPrompt.changed.items.some((c) => c.sentence.text === 'Older signs leave the prompt changed history m0 before it reached the model (1 match)'));
  assert.equal(v.notInPrompt.lore.recorded, false);
  assert.deepEqual(v.notInPrompt.removed, { recorded: true, items: [] });

  // Prompt: 22 messages, each with its origin
  assert.equal(v.prompt.count, 22);
  const chips = v.prompt.messages.map((m) => m.chips.map((c) => c.label).join(' + '));
  assert.equal(chips[0], 'block main');
  assert.equal(chips[3], 'block lore_before + lore sallow_point');
  assert.equal(chips[8], 'example 1 separator');
  assert.equal(chips[9], 'example 1');
  assert.equal(chips[14], 'history m2');
  assert.equal(chips[13], 'lore fog');
  assert.ok(v.prompt.messages.every((m) => m.chips.length && m.content.kind === 'text'));
  assert.equal(v.prompt.messages[21].prefill, true);

  // State: before and after, and who wrote each change
  const vars = Object.fromEntries(v.state.variables.map((x) => [x.name, x]));
  assert.equal(vars['chat.mood'].before, '"busy"');
  assert.equal(vars['chat.mood'].after, '"uneasy"');
  assert.equal(vars['chat.mood'].writers[0].text, 'capture mood: set chat.mood to "uneasy"');
  assert.equal(vars['chat.visits'].writers[0].text, 'block setup set chat.visits to 3');
  assert.equal(vars['chat.rumours'].writers.length, 2);
  assert.match(v.state.picks[0].text, /block greeting_rule picked "friend" for barkeep_name_for_user/);
  assert.equal(v.state.turnValues[0].target, 'turn.muse_line');

  // Reply: R in segments, the two capture ranges highlighted and struck
  assert.equal(v.reply.status, 'committed');
  const matches = v.reply.R.segments.filter((s) => s.kind === 'match');
  assert.deepEqual(matches.map((s) => [s.start, s.end, s.captures[0], s.stripped]), [[73, 124, 'rumour', true], [181, 195, 'mood', true]]);
  assert.equal(matches[1].view.text, '[MOOD: uneasy]');
  assert.equal(v.reply.R.segments.map((s) => s.view.text).join(''), l.doc.turns[0].commit.R);
  assert.equal(v.reply.captures[0].sentence.text, 'matched once');
  assert.match(v.reply.stored.text, /^Mara leans closer/);
  assert.match(v.reply.display.text, /<div class="sign"/);
  assert.equal(v.reply.transforms[0].text, 'Normalise long ellipses changed the stored text (1 match)');
  assert.deepEqual(v.diagnostics.items, []);
});

test('the redacted turn shows hidden texts and never leaks one', () => {
  const full = JSON.parse(lantern());
  const r = loadTrace(redacted());
  assert.equal(r.ok, true);
  const v = explainTurn(r.doc, 0, { preset });
  const out = JSON.stringify([v, explainRun(r.doc)]);
  assert.equal(v.prompt.messages[0].content.label, 'hidden (249 characters)');
  assert.ok(v.prompt.messages.every((m) => m.content.kind === 'hidden'));
  assert.equal(v.reply.R.view.label, 'hidden (195 characters)');
  assert.deepEqual(v.reply.R.segments.filter((s) => s.kind === 'match').map((s) => s.view.label), ['hidden (51 characters)', 'hidden (14 characters)']);
  assert.equal(v.state.variables.find((x) => x.name === 'chat.mood').after, 'hidden (6 characters)');
  assert.match(v.header.facts.find((f) => f.label === 'Speaker').value, /^hidden \(4 characters\)$/);
  // every text of the full turn: none of them may appear in what the viewer shows for the redacted one
  const t = full.turns[0];
  const texts = new Set();
  const collect = (v) => {
    if (typeof v === 'string') { if (v.trim().length >= 4) texts.add(v); } else if (Array.isArray(v)) v.forEach(collect); else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  };
  for (const m of t.assembly.messages) collect(m.content);
  collect([t.commit.R, t.commit.stored, t.commit.display, t.gen.speaker, t.commit.captures.map((c) => c.matches)]);
  collect([t.assembly.snapshot.chat, t.commit.state_after.chat, t.assembly.writes.map((w) => w.value), t.assembly.draws.map((d) => d.result)]);
  collect(t.assembly.reads.filter((x) => !x.path.startsWith('opt.') && x.path !== 'gen.type').map((x) => x.value));
  assert.ok(texts.size > 30);
  for (const s of texts) assert.ok(!out.includes(JSON.stringify(s).slice(1, -1)), `leaked: ${s.slice(0, 40)}`);
  for (const word of ['Mara', 'Ilya', 'harbourmaster', 'uneasy', 'lighthouse']) assert.ok(!out.includes(word), `leaked: ${word}`);
  const run = explainRun(r.doc);
  assert.equal(run.testKey, true);
  assert.equal(run.shareWarning, false);
  assert.equal(explainRun(full).shareWarning, true);
});

test('narrator content stays hidden until revealed', () => {
  const doc = JSON.parse(lantern());
  doc.turns[0].assembly.messages[16].visibility = 'narrator';
  doc.turns[0].assembly.writes[1].visibility = 'narrator';
  const hidden = explainTurn(doc, 0);
  assert.equal(hidden.narrator.count, 2);
  assert.equal(hidden.prompt.messages[16].content.kind, 'narrator');
  assert.ok(!JSON.stringify(hidden.prompt).includes('The tavern\'s mood is busy'));
  assert.ok(!JSON.stringify(hidden.raw).includes('The tavern\'s mood is busy'));
  assert.match(hidden.state.variables.find((x) => x.name === 'chat.visits').after, /narrator content/);
  const shown = explainTurn(doc, 0, { reveal: true });
  assert.match(shown.prompt.messages[16].content.text, /^The tavern's mood is busy/);
  assert.equal(shown.state.variables.find((x) => x.name === 'chat.visits').after, '3');
});

test('a Trace 0.2 lore trace opens lore-only', () => {
  const h = loadTrace(harbor());
  const v = explainTurn(h.doc, 0);
  assert.equal(v.loreOnly, true);
  assert.deepEqual(v.tabs, ['lore']);
  assert.equal(v.prompt.recorded, false);
  assert.equal(v.reply.recorded, false);
  assert.equal(v.lore.rows.length, 10);
  const why = Object.fromEntries(v.lore.rows.map((r) => [r.id, r.sentence.text]));
  assert.equal(why.places, 'its key didn’t match in the last 2 messages the app scanned');
  assert.equal(why.storm, 'it lost its group weather to Rain');
  assert.equal(why.town_overview, 'didn’t fit: needs 210, 36 left');
  assert.equal(why.smugglers, 'not tried: the lore budget was already full');
  assert.equal(why.secret, 'fired, but your preset never places hidden');
  assert.equal(why.ghost_sighting, 'resting for 2 more messages');
  assert.equal(why.old_draft, 'switched off');
  assert.equal(why.mill, 'the chat mentioned mill');
  const mill = v.lore.rows.find((r) => r.id === 'mill');
  assert.deepEqual([mill.entry, mill.resultLabel, mill.pass, mill.matchedKeys], ['The Old Mill', 'sent', 0, ['mill']]);
  assert.equal(v.lore.rows.find((r) => r.id === 'storm').stage, 'selection');
  assert.deepEqual(v.lore.deliveries.map((d) => d.at), ['after the character', 'at depth 2 (system)']);
  assert.equal(v.diagnostics.items.length, 3);
  assert.equal(explainRun(h.doc).diagnostics[0].code, 'import.book_setting_ignored');
});

test('a commit records its capture part per capture (Preset revision 15)', () => {
  const doc = JSON.parse(lantern());
  assert.deepEqual(doc.turns[0].commit.commit.captures.map((r) => [r.capture, r.ops.length]), [['mood', 1], ['rumour', 2]]);
  const v = explainTurn(loadTrace(lantern()).doc, 0, { preset });
  assert.deepEqual(v.state.commit.captures.map((s) => s.text), [
    'capture mood: set chat.mood to "uneasy"',
    'capture rumour: chat.rumours: removed "the harbourmaster sold the lighthouse oil"',
    'capture rumour: chat.rumours: added at the end: "the harbourmaster sold the lighthouse oil"',
  ]);
  assert.deepEqual(v.state.commit.errors, []);

  // `rumour` fails on its own: `mood` keeps its record and strips its tag; the error names `rumour` only
  const failed = structuredClone(doc);
  const c = failed.turns[0].commit;
  c.captures.find((x) => x.id === 'rumour').ops = [];
  c.commit.captures = c.commit.captures.filter((r) => r.capture !== 'rumour');
  c.commit.capture_errors = [{ capture: 'rumour', match: 0, op: 1, reason: 'not_a_list' }];
  c.stripped = [[181, 195]];
  assert.equal(checkText(JSON.stringify(failed)).verdict, 'pass');
  const fv = explainTurn(loadTrace(JSON.stringify(failed)).doc, 0, { preset });
  assert.deepEqual(fv.state.commit.captures.map((s) => s.text), ['capture mood: set chat.mood to "uneasy"']);
  assert.equal(fv.state.commit.errors.length, 1);
  assert.match(fv.state.commit.errors[0].text, /^capture rumour \(match 1\) failed \(not_a_list\), so none of its operations was applied and its tags stay visible/);
  const sentences = Object.fromEntries(fv.reply.captures.map((x) => [x.id, x.sentence.text]));
  assert.equal(sentences.mood, 'matched once');
  assert.match(sentences.rumour, /^capture rumour \(match 1\) failed/);

  // the shapes of earlier revisions fail the schema: a null capture part with one error, a flat list of operations
  for (const old of [
    { captures: null, capture_error: { capture: 'rumour', match: 0, op: 1, reason: 'not_a_list', message: 'x' } },
    { captures: [{ op: 'set', var: 'chat.mood', value: 'uneasy' }] },
    { captures: [], capture_errors: [] },
  ]) {
    const bad = structuredClone(doc);
    bad.turns[0].commit.commit = { template: bad.turns[0].commit.commit.template, picks: bad.turns[0].commit.commit.picks, ...old };
    assert.equal(checkText(JSON.stringify(bad)).verdict, 'fail', JSON.stringify(old));
  }

  // compare: the capture part is a decision; a timeout in `capture_errors` is an input (Trace 0.3 §6.1)
  const r = compareTraces(lantern(), JSON.stringify(failed));
  assert.equal(r.verdict, 'differ');
  assert.ok(r.items[0].decisions.some((d) => d.path === 'commit.commit.capture_errors'));
  const timeout = structuredClone(doc);
  timeout.turns[0].commit.commit.capture_errors = [{ capture: 'mood', reason: 'timeout' }];
  assert.deepEqual(compareTraces(lantern(), JSON.stringify(timeout)).first.members, ['recorded_timeouts']);

  // a reprocess always replaces the capture part: a capture that fails now is in `after.capture_errors`
  const e = explainEvent({}, {
    seq: 2, kind: 'reprocess', message_id: 'm2',
    captures: [{ id: 'mood', ran: true, no_match: false, matches: ['[MOOD: 7]'], ranges: [[0, 9]], ops: [] }],
    before: { template: [], picks: {}, captures: [{ capture: 'mood', ops: [{ op: 'set', var: 'chat.mood', value: 'calm' }] }] },
    after: { template: [], picks: {}, captures: [], capture_errors: [{ capture: 'mood', match: 0, op: 0, reason: 'not_text' }] },
    diagnostics: [],
  });
  assert.ok(e.lines.some((l) => /^capture mood: capture mood \(match 1\) failed \(not_text\), so none of its operations was applied/.test(l.text)), JSON.stringify(e.lines.map((l) => l.text)));
});

test('events are explained', () => {
  const e = explainEvent({}, { seq: 2, kind: 'manual', message_id: null, ops: [{ op: 'set', var: 'chat.mood', value: 'calm' }], before: { mood: 'busy' }, after: { mood: 'calm' }, diagnostics: [] });
  assert.equal(e.title.text, 'A manual change on the start of the chat');
  assert.deepEqual(e.lines.map((l) => l.text), ['set chat.mood to "calm"', 'chat.mood: "busy" → "calm"']);
});

test('compare: a trace agrees with itself', () => {
  const r = compareTraces(lantern(), lantern());
  assert.equal(r.verdict, 'equal');
  assert.equal(r.first, null);
  assert.deepEqual(r.coverage.compared, ['assembly', 'assembly.reads', 'assembly.transforms', 'commit', 'commit.reads', 'commit.transforms']);
  assert.equal(r.items[0].status, 'equal');
  assert.equal(compareTraces(harbor(), harbor()).verdict, 'equal');
  assert.equal(compareTraces(redacted(), redacted()).verdict, 'equal', 'equal digests under one key are equal');
});

test('compare: one changed decision is the first divergence', () => {
  const other = JSON.parse(lantern());
  other.turns[0].assembly.blocks[2].reason = 'toggle_off';
  other.turns[0].commit.stored = 'Something else.';
  const r = compareTraces(lantern(), other);
  assert.equal(r.verdict, 'differ');
  assert.equal(r.items[0].status, 'differ');
  assert.equal(r.first.path, 'assembly.blocks[2].reason', 'assembly comes before commit in canonical order');
  assert.match(r.first.sentence, /assembly\.blocks\[2\]\.reason differs: "when_false" in the first trace, "toggle_off" in the second/);
  assert.deepEqual(r.items[0].decisions.map((d) => d.path), ['assembly.blocks[2].reason', 'commit.stored']);

  const lore = JSON.parse(harbor());
  lore.turns[0].entries[3].reason = 'chance';
  const l = compareTraces(harbor(), lore);
  assert.equal(l.first.path, 'entries["b0/storm"].reason');
});

test('compare: a changed input says "inputs differ" and compares no decision of that turn', () => {
  const other = JSON.parse(lantern());
  other.turns[0].selections.planning = false;
  other.turns[0].assembly.blocks[2].reason = 'toggle_off';
  const r = compareTraces(lantern(), other);
  assert.equal(r.verdict, 'inputs differ');
  assert.equal(r.items[0].status, 'inputs differ');
  assert.deepEqual(r.items[0].inputs.map((d) => d.path), ['selections.planning']);
  assert.deepEqual(r.items[0].decisions, []);
  assert.deepEqual(r.first.members, ['selections']);
  assert.match(r.first.sentence, /inputs differ \(selections\)/);

  // R: the model's reply is an input too
  const reply = JSON.parse(lantern());
  reply.turns[0].commit.R = 'Another reply.';
  assert.deepEqual(compareTraces(lantern(), reply).first.members, ['commit.R']);
  // a run input makes every turn "inputs differ"
  const run = JSON.parse(lantern());
  run.run.start_state.chat.visits = 7;
  const rr = compareTraces(lantern(), run);
  assert.equal(rr.run.status, 'inputs differ');
  assert.equal(rr.items[0].status, 'inputs differ');
});

test('compare: book settings outside ScanSettings are not compared (§6.4)', () => {
  const a = JSON.parse(harbor());
  const b = structuredClone(a);
  const bk = (d) => d.run.books[0];
  bk(a).settings = { rank: 0 };
  delete bk(b).settings;
  assert.equal(compareTraces(a, b).verdict, 'equal');
  bk(b).settings = { depth: 7 };
  assert.notEqual(compareTraces(a, b).verdict, 'equal');
});

test('compare: measured values, informative values, redaction and the target rule', () => {
  // informative values are never compared
  const info = JSON.parse(lantern());
  info.turns[0].id = 'other';
  info.producer.name = 'another-runner';
  info.turns[0].assembly.info = { duration_ms: 12 };
  assert.equal(compareTraces(lantern(), info).verdict, 'equal');
  // measured values only with the same counter
  const a = JSON.parse(lantern());
  a.turns[0].assembly.messages.forEach((m) => { m.units = 10; });
  const b = structuredClone(a);
  b.turns[0].assembly.messages[0].units = 11;
  assert.equal(compareTraces(a, b).first.path, 'assembly.messages[0].units');
  b.run.cost = { method: 'chars' };
  const m = compareTraces(a, b);
  assert.equal(m.verdict, 'equal');
  assert.match(m.items[0].measured, /skipped/);
  // a full trace and its redacted copy: same lengths, no key for the text, so not comparable (never equal)
  const red = compareTraces(lantern(), redacted());
  assert.equal(red.verdict, 'not comparable');
  assert.equal(red.equal, false);
  assert.match(red.firstNotComparable.sentence, /run\.start_state\.chat\.mood can’t be compared/);
  // same key, same length, another digest: a difference, never equal and never "not comparable" (§6.3, round 5 T-1)
  const other = JSON.parse(redacted());
  const mood = other.run.start_state.chat.mood.$redacted;
  mood.digest = mood.digest.replace(/.$/, (c) => (c === '0' ? '1' : '0'));
  const dd = compareTraces(redacted(), other);
  assert.equal(dd.verdict, 'inputs differ');
  assert.equal(dd.run.status, 'inputs differ');
  // a digest missing on one side is not comparable
  const nodig = JSON.parse(redacted());
  delete nodig.run.start_state.chat.mood.$redacted.digest;
  assert.equal(compareTraces(redacted(), nodig).verdict, 'not comparable');
  // the same requested target resolved to another message: a target mismatch, not "inputs differ"
  const s1 = JSON.parse(lantern());
  Object.assign(s1.turns[0], { generation: 'swipe', requested_target: 'm3', target: 'm3' });
  const s2 = structuredClone(s1);
  Object.assign(s2.turns[0], { target: 'm1', index: 1, chat_length: 1 });
  const t = compareTraces(s1, s2);
  assert.equal(t.items[0].targetMismatch, true);
  assert.equal(t.items[0].status, 'differ');
  assert.equal(t.first.path, 'target');
});
