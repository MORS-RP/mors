// SPDX-License-Identifier: Apache-2.0
// MORS Chat 0.1: mors-check on chat files (spec §3, §16) and the SillyTavern chat converter (spec Annex A).
// The SillyTavern fixtures (test/fixtures/st-chat*.jsonl) are synthetic, written for these tests: a solo chat with
// swipes, hidden messages, reasoning, tool calls, media and legacy times; a group chat; and a branch of the group chat
// with its main_chat link.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkText, convertToMors, convertToSillyTavern } from '../src/index.js';

const here = fileURLToPath(new URL('./fixtures/', import.meta.url));
const examples = fileURLToPath(new URL('../../../examples/chat/', import.meta.url));
const cli = fileURLToPath(new URL('../src/convert-cli.js', import.meta.url));
const read = (p) => readFileSync(p, 'utf8');
const lines = (text) => text.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
const jsonl = (objs) => objs.map((o) => JSON.stringify(o)).join('\n') + '\n';
const codes = (notes) => notes.map((n) => n.code);
const note = (notes, code) => notes.find((n) => n.code === code);
const NATIVE = 'sillytavern@1.20.1';

const SOLO = read(`${here}st-chat.jsonl`);
const GROUP = read(`${here}st-chat-group.jsonl`);
const BRANCH = read(`${here}st-chat-branch.jsonl`);
const EXAMPLE = read(`${examples}lantern-closing-time.mors.jsonl`);
const EXAMPLES = ['lantern-closing-time.mors.jsonl', 'lantern-closing-time.room.mors.jsonl', 'quay-fog.group.mors.jsonl'];
/** A MORS chat file as its JSON equivalent. */
const equivalent = (text) => { const [header, ...messages] = lines(text); return { ...header, messages }; };

/** SillyTavern -> MORS -> SillyTavern: every line comes back with every member. */
function roundTrip(text, opts) {
  const m = convertToMors(text, opts);
  assert.equal(m.kind, 'chat');
  assert.equal(m.check.verdict, 'pass', JSON.stringify(m.check.items.filter((i) => i.level !== 'note')));
  const back = convertToSillyTavern(m.text);
  assert.deepEqual(back.output, lines(text));
  return m;
}

test('mors-check: the chat examples pass, as JSON Lines and as the JSON equivalent', () => {
  for (const f of ['lantern-closing-time.mors.jsonl', 'lantern-closing-time.room.mors.jsonl', 'quay-fog.group.mors.jsonl']) {
    const text = read(`${examples}${f}`);
    const r = checkText(text, { filename: f });
    assert.equal(r.kind, 'chat');
    assert.equal(r.verdict, 'pass', JSON.stringify(r.items));
    assert.deepEqual(r.conversions, ['sillytavern-chat']);
    const [header, ...messages] = lines(text);
    const eq = checkText(JSON.stringify({ ...header, messages }), { filename: f });
    assert.equal(eq.verdict, 'pass', JSON.stringify(eq.items));
  }
  const r = checkText(EXAMPLE);
  assert.deepEqual(r.summary.stats, ['6 messages', '2 with swipes']);
  assert.equal(r.summary.state, 'S2');
});

test('mors-check: a SillyTavern chat file is recognised, and converts', () => {
  const r = checkText(SOLO, { filename: 'Mara.jsonl' });
  assert.equal(r.kind, 'st-chat');
  assert.equal(r.verdict, 'foreign');
  assert.deepEqual(r.conversions, ['mors-chat']);
  assert.deepEqual(r.summary.stats, ['10 messages', '2 with swipes']);
  assert.deepEqual(checkText(GROUP).summary.stats, ['7 messages', '1 with swipes', 'a group chat']);
  assert.ok(checkText(BRANCH).summary.stats.includes('a branch'));
  // a header line alone is valid JSON, and still a chat
  assert.equal(checkText(lines(SOLO)[0] && JSON.stringify(lines(SOLO)[0])).kind, 'st-chat');
});

test('mors-check: the lines of a chat file (spec §3.1)', () => {
  const [header, ...messages] = lines(EXAMPLE);
  const blank = checkText(`${JSON.stringify(header)}\n\n${JSON.stringify(messages[0])}\n`);
  assert.equal(blank.verdict, 'fail');
  assert.deepEqual(blank.items.map((i) => [i.code, i.check, i.line]), [['chat.jsonl', 'jsonl', 2]]);
  const notObject = checkText(`${JSON.stringify(header)}\n[1, 2]\n`);
  assert.equal(notObject.items[0].code, 'chat.jsonl');
  const crlf = checkText(jsonl([header, ...messages]).replace(/\n/g, '\r\n'));
  assert.equal(crlf.verdict, 'pass');
  assert.deepEqual(crlf.items.filter((i) => i.level === 'warning').map((i) => [i.code, i.spec]), [['chat.crlf', 'chat.lint']]);
  const withMessages = checkText(`${JSON.stringify({ ...header, messages: [] })}\n${JSON.stringify(messages[0])}\n`);
  assert.equal(withMessages.items[0].code, 'chat.jsonl');
  assert.equal(checkText(jsonl([{ ...header, version: '0.2' }])).items[0].code, 'format.version');
});

/** The example with one change, checked; returns the findings other than notes. */
function findings(change) {
  const [header, ...messages] = lines(EXAMPLE).map((o) => structuredClone(o));
  change(header, messages);
  return checkText(jsonl([header, ...messages])).items.filter((i) => i.level !== 'note');
}

test('mors-check: schema findings point at the line and the member', () => {
  const items = findings((h, m) => { m[2].content = 'both inline and swiped'; });
  assert.equal(items.length, 1);
  assert.equal(items[0].code, 'schema');
  assert.equal(items[0].line, 4);
  assert.equal(items[0].path, '/messages/2');
  assert.match(items[0].detail, /"content" isn't allowed here \(a message with swipes keeps these on each swipe\)/);
  const persona = findings((h, m) => { m[2].persona = { name: 'Ilya' }; });
  assert.equal(persona[0].code, 'schema');
  const time = findings((h, m) => { m[1].created = '2026-12-24T21:41:12'; });
  assert.equal(time[0].path, '/messages/1/created');
});

test('mors-check: the static checks of spec §16', () => {
  const check = (change) => findings(change).map((i) => [i.code, i.spec, i.check, i.path]);
  assert.deepEqual(check((h, m) => { m[3].id = 'm1'; }), [['chat.duplicate_id', 'chat.invalid', 'duplicate_id', '/messages/3/id']]);
  assert.deepEqual(check((h, m) => { m[2].swipes[0].id = 'm4'; }), [['chat.duplicate_id', 'chat.invalid', 'duplicate_id', '/messages/4/id']]);
  assert.deepEqual(check((h, m) => { m[2].active = 2; }), [['chat.active_range', 'chat.invalid', 'active_range', '/messages/2/active']]);
  assert.deepEqual(check((h) => { h.fork = { chat: h.id, message: 'm9', swipe: 0 }; }),
    [['chat.fork', 'chat.invalid', 'fork', '/fork/chat'], ['chat.fork', 'chat.invalid', 'fork', '/fork/message']]);
  assert.deepEqual(check((h) => { h.fork = { chat: 'other', message: 'm2', swipe: 5 }; }), [['chat.fork', 'chat.invalid', 'fork', '/fork/swipe']]);
  // an imported branch may name its source without the fork point (§14.2); a fork names a chat or a source
  assert.deepEqual(check((h) => { h.fork = { source_name: 'The Lantern at closing time' }; }), []);
  assert.deepEqual(check((h) => { h.fork = { source_name: 'x', swipe: 0 }; }).map((f) => f[2]), ['schema']);
  assert.deepEqual(check((h) => { h.fork = {}; }).map((f) => f[2]), ['schema']);
  assert.deepEqual(check((h) => { h.members[0].ref = 'preset'; }), [['chat.unknown_ref', 'chat.invalid', 'unknown_ref', '/members/0/ref']]);
  assert.deepEqual(check((h, m) => { m[2].swipes[1].gen.preset = 'nothing'; }), [['chat.unknown_ref', 'chat.invalid', 'unknown_ref', '/messages/2/swipes/1/gen/preset']]);
  assert.deepEqual(check((h) => { h.refs.preset.path = '../lantern.json'; }), [['chat.ref_path', 'chat.invalid', 'ref_path', '/refs/preset/path']]);
  assert.deepEqual(check((h) => { h.refs.second = { kind: 'lorebook', name: 'Again', binding: 'harbor' }; }),
    [['chat.duplicate_binding', 'chat.invalid', 'duplicate_binding', '/refs/second/binding']]);
  assert.deepEqual(check((h) => { h.settings.context_start = 'm7'; }), [['chat.unknown_message', 'chat.invalid', 'unknown_message', '/settings/context_start']]);
  assert.deepEqual(check((h, m) => { m[5].speaker = 'odile'; }), [['chat.unknown_member', 'chat.invalid', 'unknown_member', '/messages/5/speaker']]);
  assert.deepEqual(check((h, m) => { m[1].speaker = 'mara'; }), [['chat.unknown_member', 'chat.invalid', 'unknown_member', '/messages/1/speaker']]);
  // a swipe may name its own speaker, a member (§5.3); a user message's swipes have none
  assert.deepEqual(check((h, m) => { m[2].swipes[0].speaker = 'mara'; }), []);
  assert.deepEqual(check((h, m) => { m[2].swipes[0].speaker = 'tobin'; }), [['chat.unknown_member', 'chat.invalid', 'unknown_member', '/messages/2/swipes/0/speaker']]);
  assert.deepEqual(check((h, m) => { m[1] = { id: 'm1', role: 'user', speaker: 'user', active: 0, swipes: [{ content: 'x', speaker: 'mara' }] }; }).map((f) => f[2]), ['schema']);
  assert.deepEqual(check((h, m) => { m[4].greeting = true; }), [['chat.greeting', 'chat.invalid', 'greeting', '/messages/4/greeting'],
    ['chat.greeting', 'chat.invalid', 'greeting', '/messages/4/role']]);
  assert.deepEqual(check((h, m) => { m[0].swipes[0].activated = []; }), [['chat.greeting', 'chat.invalid', 'greeting', '/messages/0/swipes/0/activated']]);
  assert.deepEqual(check((h, m) => { m[5].native = { 'example@1': { api_key: 'sk-not-a-key' } }; }),
    [['connection_field', 'chat.invalid', 'reserved_name', '/messages/5/native/example@1/api_key']]);
  // a reserved name the schema also rejects fails both checks (as Preset §12)
  assert.deepEqual(check((h, m) => { m[5].gen.api_key = 'sk-not-a-key'; }).map((f) => f[2]), ['schema', 'reserved_name']);
  // names someone else chose are not checked: state values, option answers, tool arguments
  assert.deepEqual(check((h, m) => { h.state.head.chat.password = 'swordfish'; h.settings.options.proxy = 'x'; m[5].commit.template[0].value = { endpoint: 1 }; }), []);
  assert.deepEqual(check((h, m) => { m[1].content = { $redacted: { length: 3 } }; }), [['chat.redaction', 'chat.invalid', 'redaction', '/messages/1/content']]);
  assert.deepEqual(check((h, m) => { delete m[5].activated; }), [['chat.activation_missing', 'chat.lint', 'activation_missing', '/messages/5']]);
  assert.deepEqual(check((h, m) => { m[5].activated = ['reach/mill']; }), [['chat.unknown_binding', 'chat.lint', 'unknown_binding', '/messages/5/activated/0']]);
});

test('mors-check: a redacted chat (spec §13.2)', () => {
  const r = (v) => ({ $redacted: { length: v.length } });
  const items = findings((h, m) => {
    h.privacy = { includes_text: false, redaction: { method: 'hmac-sha256', key_id: '1a7d6d4517c9b9fa' } };
    for (const msg of m) for (const alt of msg.swipes ?? [msg]) {
      alt.content = r(alt.content);
      if (alt.raw) alt.raw = r(alt.raw);
      if (alt.reasoning) alt.reasoning.text = r(alt.reasoning.text);
    }
  });
  // the hashes of the references stay, which a redacted chat leaves out; the test key is reported
  assert.deepEqual(items.map((i) => [i.code, i.path]), [
    ['chat.redaction', '/refs/card/sha256'], ['chat.redaction', '/refs/preset/sha256'], ['chat.redaction', '/refs/harbor/sha256'],
    ['chat.test_key', '/privacy/redaction/key_id']]);
});

test('SillyTavern -> MORS: a solo chat, field by field (Annex A.1)', () => {
  const { output: doc, notes, filename } = roundTrip(SOLO, { filename: 'Mara - 2026-12-25@10h00m00s.jsonl' });
  assert.equal(filename, 'Mara - 2026-12-25@10h00m00s.mors.jsonl');
  assert.equal(doc.id, '4f1c2a9e-7b3d-4c58-a1e6-0d9f8b2c7e41');
  assert.deepEqual(doc.members, [{ id: 'mara', name: 'Mara', ref: 'card' }]);
  assert.deepEqual(doc.refs.chat_lore, { kind: 'lorebook', name: 'Harbor Lore', binding: 'chat', scope: 'chat' });
  assert.deepEqual(doc.settings.author_note, { text: 'Keep the storm in the background.', depth: 4, role: 'system', position: 'at_depth', interval: 1 });
  assert.deepEqual(doc.settings.card, { scenario: 'A storm has closed the harbour.' });
  assert.deepEqual(doc.settings.persona, { name: 'Ilya', ref: 'persona' });
  assert.equal(doc.settings.memory, 'Ilya arrived in the storm; Mara expects trouble.');
  assert.deepEqual(doc.native[NATIVE].line.chat_metadata.variables, { coins: '3' });
  const m = doc.messages;
  // the tool reply of line 10 (SillyTavern before 1.20) is folded into the reply after it, so there is no st-8
  assert.deepEqual(m.map((x) => x.id), ['st-0', 'st-1', 'st-2', 'st-3', 'st-4', 'st-5', 'st-6', 'st-7', 'st-9']);
  assert.deepEqual(m.map((x) => [x.role, x.hidden ?? false]), [['assistant', false], ['user', false], ['assistant', false], ['assistant', true],
    ['user', true], ['narrator', false], ['system', true], ['assistant', false], ['assistant', false]]);
  // every alternative is marked as imported (spec §6.3): SillyTavern records no activation history
  assert.deepEqual([...new Set(m.flatMap((x) => (x.swipes ?? [x]).map((a) => a.origin)))], ['imported']);
  // the greeting: its swipes are the card's greetings
  assert.equal(m[0].greeting, true);
  assert.deepEqual(m[0].swipes.map((s) => s.greeting_index), [0, 1]);
  assert.equal(m.filter((x) => x.greeting).length, 1);
  // swipes: one copy of the active text, everything per swipe
  assert.equal(m[2].active, 1);
  assert.equal(m[2].content, undefined);
  assert.deepEqual(m[2].swipes[1].reasoning, { text: 'She knows that knock: twice, then a pause.', duration_ms: 1830, signature: 'sig-0001' });
  assert.equal(m[2].swipes[0].reasoning, undefined);
  assert.deepEqual(m[2].swipes[1].gen, { api: 'openai', model: 'example-model', tokens: { out: 41, counted: 'local' },
    started: '2026-12-25T10:01:02.000Z', finished: '2026-12-25T10:01:09.000Z' });
  assert.deepEqual(m[2].swipes[1].native[NATIVE].extra, { reasoning_type: 'model' });
  // personas per message; times; tool calls; attachments
  assert.deepEqual(m[1].persona, { name: 'Ilya' });
  assert.equal(m[4].created, '2026-12-25T10:03:00.000Z');
  assert.equal(m[7].created, '2026-12-25T10:05:00Z');
  assert.deepEqual(m[7].tool_calls, [{ id: 'call_7', name: 'tide_table', arguments: '{"harbor":"Harbor Town"}', result: '{"height_m":0.4}', text_before: 'Let me look that up.' }]);
  assert.deepEqual(m[7].attachments, [{ id: 'st-7-a0', kind: 'image', mime: 'image/png', name: 'Tide chart', uri: 'https://example.org/mors/tide.png' }]);
  // the folded tool reply: its call, with its result, on the reply; the line waits in native for the way back
  assert.deepEqual(m[8].swipes[0].tool_calls, [{ id: 'call_8', name: 'tide_table', arguments: '{}', result: '{"height_m":0.5}' }]);
  assert.deepEqual(m[8].native[NATIVE].tool_lines, [lines(SOLO)[9]]);
  assert.deepEqual(note(notes, 'import.tools_folded').entries, ['line 10 into line 11']);
  // the stale copy of the active swipe stays for the way back; `mes` wins
  assert.equal(m[8].swipes[0].content, 'The fire pops. "Sit," she says.');
  assert.deepEqual(m[8].native[NATIVE].restore, { set: { '/swipes/0': 'The fire pops.' } });
  // the import report
  for (const c of ['import.ids_generated', 'import.native_kept', 'import.hidden_mapped', 'import.ref_unresolved', 'import.timestamp_assumed']) {
    assert.ok(codes(notes).includes(c), c);
  }
  assert.deepEqual(note(notes, 'import.hidden_mapped').entries, ['line 5', 'line 6']);
  assert.ok(note(notes, 'import.native_kept').entries.some((e) => e.includes('/user/images/Mara/sketch.png')));
  assert.ok(!codes(notes).includes('import.connection_dropped'));
  assert.ok(!codes(notes).includes('import.members_inferred'));
});

test('SillyTavern -> MORS: a group chat, members from the messages', () => {
  const { output: doc, notes } = roundTrip(GROUP, { filename: 'Fog on the quay.jsonl' });
  assert.deepEqual(doc.members, [{ id: 'mara', name: 'Mara', ref: 'card_mara' }, { id: 'tobin', name: 'Tobin', ref: 'card_tobin' }]);
  assert.deepEqual(doc.messages.map((m) => m.speaker), ['mara', 'tobin', 'user', 'tobin', 'mara', 'user', 'tobin']);
  // one greeting per member, each with its own swipes
  assert.deepEqual(doc.messages.filter((m) => m.greeting).map((m) => [m.speaker, m.swipes?.length ?? 1]), [['mara', 1], ['tobin', 2]]);
  assert.deepEqual(note(notes, 'import.members_inferred').entries, ['Mara, Tobin']);
  assert.deepEqual(doc.messages[4].native[NATIVE].extra.branches, ['Fog on the quay - Branch #1']);
});

test('SillyTavern -> MORS: a branch names its fork by id when its source chat is given', () => {
  // without its source, the branch names it by file name and has no fork point (spec §14.2)
  const alone = roundTrip(BRANCH, { filename: 'Fog on the quay - Branch #1.jsonl' });
  assert.deepEqual(alone.output.fork, { source_name: 'Fog on the quay' });
  assert.equal(alone.output.native[NATIVE].line.chat_metadata.main_chat, undefined);
  assert.deepEqual(note(alone.notes, 'import.fork_by_name').entries, ['"Fog on the quay": the fork point is not in this file']);
  const source = { text: GROUP, filename: 'Fog on the quay.jsonl' };
  const joined = roundTrip(BRANCH, { filename: 'Fog on the quay - Branch #1.jsonl', source });
  assert.deepEqual(joined.output.fork, { chat: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d', message: 'st-4', source_name: 'Fog on the quay' });
  assert.deepEqual(note(joined.notes, 'import.fork_by_name').entries, ['"Fog on the quay": continues from message st-4']);
  // the shared beginning has the same ids in both documents (spec §14.2)
  const main = convertToMors(GROUP, { filename: 'Fog on the quay.jsonl' }).output;
  assert.deepEqual(joined.output.messages.slice(0, 5).map((m) => m.id), main.messages.slice(0, 5).map((m) => m.id));
  // without extra.branches, the shared beginning gives the fork point
  const unlinked = { text: jsonl(lines(GROUP).map((o) => { const c = structuredClone(o); delete c.extra?.branches; return c; })), filename: 'Fog on the quay.jsonl' };
  assert.equal(convertToMors(BRANCH, { filename: 'Fog on the quay - Branch #1.jsonl', source: unlinked }).output.fork.message, 'st-4');
});

test('SillyTavern -> MORS: an active swipe out of range, and connection data', () => {
  const objs = lines(SOLO);
  objs[3].swipe_id = 7;
  roundTrip(jsonl(objs), { filename: 'clamped.jsonl' });
  const clamped = convertToMors(jsonl(objs), { filename: 'clamped.jsonl' });
  assert.equal(clamped.output.messages[2].active, 1);
  assert.deepEqual(note(clamped.notes, 'import.swipe_clamped').entries, ['line 4: 7 → 1']);
  objs[3].swipe_id = 1;
  objs[0].chat_metadata.reverse_proxy = 'https://proxy.example';
  objs[2].extra.api_key = 'sk-not-a-key';
  const r = convertToMors(jsonl(objs), { filename: 'keys.jsonl' });
  assert.equal(r.check.verdict, 'pass');
  assert.deepEqual(note(r.notes, 'import.connection_dropped').entries, ['line 1.chat_metadata.reverse_proxy', 'line 3.extra.api_key']);
  const back = convertToSillyTavern(r.text).output;
  assert.equal(back[0].chat_metadata.reverse_proxy, undefined);
  assert.equal(back[2].extra.api_key, undefined);
});

test('MORS -> SillyTavern -> MORS: state rides in chat_metadata.mors_state (MORS State draft §12.4)', () => {
  const st = convertToSillyTavern(EXAMPLE);
  assert.equal(st.filename, 'The Lantern at closing time.jsonl');
  const [header, ...messages] = st.output;
  assert.equal(header.chat_metadata.integrity, '5d0c7a52-3f1e-4b8e-9a61-2c4f0e7b9d13');
  assert.equal(header.chat_metadata.world_info, 'Harbor Town');
  assert.equal(header.chat_metadata.note_prompt, 'Keep the ghost at the edge of the scene.');
  assert.equal(header.chat_metadata.mors_state.format, 'mors.state');
  assert.equal(header.chat_metadata.mors_state.log.messages.length, 6);
  // the active swipe at the top level and in swipe_info, as SillyTavern keeps it
  assert.equal(messages[2].swipe_id, 1);
  assert.equal(messages[2].mes, messages[2].swipes[1]);
  // what SillyTavern has no field for rides in `mors` records (Annex A.4): the id and persona reference of the
  // message, and the alternative's missing origin (a message the user typed has none; an import would say "imported")
  assert.deepEqual(messages[3], { name: 'Ilya', is_user: true, is_system: true, send_date: '2026-12-24T21:43:40+02:00',
    mes: "(Out of character: let's keep the ghost subtle for now.)", extra: { mors: { swipe: 0, origin: null } },
    mors: { id: 'm3', persona: { name: 'Ilya', ref: 'persona' } } });
  const { mors: reply, ...extra } = messages[5].extra;
  assert.deepEqual(extra, { model: 'example-model', reasoning: 'The user asks what kind of light. Mara has not seen it herself; she repeats what she heard and changes the subject.', reasoning_duration: 2140 });
  assert.deepEqual(Object.keys(reply), ['swipe', 'raw', 'origin', 'activated', 'gen']);
  // the swipe's own record sits in its swipe_info, and the active swipe's also at the top level
  assert.equal(messages[2].swipe_info[0].extra.mors.id, 'm2a');
  assert.deepEqual(messages[2].extra.mors, messages[2].swipe_info[1].extra.mors);
  assert.equal(messages[2].extra.mors.id, 'm2b');
  // the header's record names the chat it was written for, and keeps the title (SillyTavern renames imported files)
  assert.deepEqual(Object.keys(header.chat_metadata.mors), ['id', '$schema', 'title', 'created', 'updated', 'producer', 'refs', 'settings', 'native']);
  assert.equal(header.chat_metadata.mors.native, null);
  for (const c of ['export.state_carried', 'export.mors_carried']) assert.ok(codes(st.notes).includes(c), c);
  assert.ok(!codes(st.notes).includes('export.records_lost'));
  const back = convertToMors(st.text, { filename: st.filename });
  assert.equal(back.check.verdict, 'pass');
  assert.deepEqual(back.output, equivalent(EXAMPLE));
  // and back again: SillyTavern gets the same file
  assert.deepEqual(convertToSillyTavern(back.text).output, st.output);
});

test('MORS -> SillyTavern -> MORS: every example comes back deep-equal (Annex A.4)', () => {
  for (const f of EXAMPLES) {
    const text = read(`${examples}${f}`);
    const st = convertToSillyTavern(text);
    const back = convertToMors(st.text, { filename: st.filename });
    assert.equal(back.check.verdict, 'pass', f);
    assert.deepEqual(back.output, equivalent(text), f);
    // the import report does not ask for a fork source that the record already gave
    assert.ok(!codes(back.notes).includes('import.fork_by_name'), f);
    assert.deepEqual(convertToSillyTavern(back.text).output, st.output, f);
  }
  // the branch: its title has a character file systems refuse, so the record keeps it; its fork comes back by id
  const room = convertToSillyTavern(read(`${examples}lantern-closing-time.room.mors.jsonl`));
  assert.equal(room.filename, 'The Lantern at closing time_ a room for the night.jsonl');
  assert.equal(room.output[0].chat_metadata.main_chat, '5d0c7a52-3f1e-4b8e-9a61-2c4f0e7b9d13');
  assert.deepEqual(room.output[0].chat_metadata.mors.fork, { chat: '5d0c7a52-3f1e-4b8e-9a61-2c4f0e7b9d13', message: 'm2', swipe: 0 });
  assert.equal(room.output[0].chat_metadata.mors.title, 'The Lantern at closing time: a room for the night');
});

test('Annex A.4: a chat from SillyTavern goes back without records, and records survive what SillyTavern does', () => {
  // no record where the mapping gives everything back
  for (const [text, opts] of [[SOLO, { filename: 'Mara.jsonl' }], [GROUP, { filename: 'Fog on the quay.jsonl' }],
    [BRANCH, { filename: 'Fog on the quay - Branch #1.jsonl', source: { text: GROUP, filename: 'Fog on the quay.jsonl' } }]]) {
    const st = convertToSillyTavern(convertToMors(text, opts).text);
    assert.ok(!JSON.stringify(st.output).includes('"mors":'), opts.filename);
    assert.ok(!codes(st.notes).includes('export.mors_carried'), opts.filename);
  }
  // a new swipe made in SillyTavern starts with a copy of the active swipe's extra, record included: the record is
  // for swipe 0, so the new swipe is read as SillyTavern's own (imported, no id, no speaker)
  const st = convertToSillyTavern(read(`${examples}quay-fog.group.mors.jsonl`)).output;
  const a5 = st[6];
  a5.swipes.push('Mara shakes her head and goes inside.');
  a5.swipe_info.push({ send_date: '2026-12-25T06:14:00+02:00', extra: structuredClone(a5.extra) });
  a5.swipe_id = 2;
  a5.mes = a5.swipes[2];
  a5.extra = structuredClone(a5.swipe_info[2].extra);
  const back = convertToMors(jsonl(st), { filename: 'Fog on the quay.jsonl' });
  assert.equal(back.check.verdict, 'pass', JSON.stringify(back.check.items.filter((i) => i.level !== 'note')));
  const m = back.output.messages[5];
  assert.equal(m.id, 'a5');
  assert.deepEqual(m.swipes.map((s) => [s.speaker ?? m.speaker, s.origin]), [['mara', 'generated'], ['tobin', 'regenerated'], ['mara', 'imported']]);
  // SillyTavern imports a chat file under a name of its own, keeping its content: the chat keeps its MORS title
  const lantern = convertToSillyTavern(EXAMPLE);
  const renamed = convertToMors(lantern.text, { filename: 'Mara - 2026-12-26@09h00m00s imported.jsonl' });
  assert.deepEqual(renamed.output, equivalent(EXAMPLE));
  // a branch that SillyTavern makes gets a new integrity and copies the chat's metadata, record included: only what
  // a branch shares with its chat applies; its own id, title, times and fork come from the branch file
  const room = convertToSillyTavern(read(`${examples}lantern-closing-time.room.mors.jsonl`)).output;
  room[0].chat_metadata.integrity = '0b1d2e3f-4a5b-4c6d-8e7f-90a1b2c3d4e5';
  room[0].chat_metadata.main_chat = 'The Lantern at closing time_ a room for the night';
  const copy = convertToMors(jsonl(room), { filename: 'The Lantern at closing time_ a room for the night - Branch #2.jsonl' });
  assert.equal(copy.check.verdict, 'pass');
  assert.equal(copy.output.id, '0b1d2e3f-4a5b-4c6d-8e7f-90a1b2c3d4e5');
  assert.equal(copy.output.title, 'The Lantern at closing time_ a room for the night - Branch #2');
  assert.deepEqual(copy.output.fork, { source_name: 'The Lantern at closing time_ a room for the night' });
  assert.ok(codes(copy.notes).includes('import.fork_by_name'));
  assert.deepEqual(copy.output.refs, equivalent(EXAMPLE).refs);
  // the message records come along: the shared messages keep their MORS ids (spec §14.2)
  assert.deepEqual(copy.output.messages.map((x) => x.id), ['m0', 'm1', 'm2', 'b3', 'b4']);
});

test('a swipe\'s own speaker: SillyTavern shows the active swipe\'s, the record keeps the others (spec §5.3, Annex A.4)', () => {
  const doc = equivalent(read(`${examples}quay-fog.group.mors.jsonl`));
  doc.messages[5].active = 1;   // the swipe a regenerate gave to Tobin
  const st = convertToSillyTavern(doc);
  assert.equal(st.output[6].name, 'Tobin');
  assert.equal(st.output[6].swipe_info[1].extra.mors.speaker, 'tobin');
  const back = convertToMors(st.text, { filename: st.filename }).output;
  assert.deepEqual(back, doc);
});

test('SillyTavern -> MORS: tool replies before 1.20 fold into the reply after them (Annex A.1)', () => {
  const objs = lines(SOLO);
  // a run of two tool lines folds into one reply, in file order; a tool line with no reply after it stays
  const second = structuredClone(objs[9]);
  second.extra.tool_invocations[0].id = 'call_8b';
  const trailing = structuredClone(objs[9]);
  trailing.extra.tool_invocations[0].id = 'call_9';
  const text = jsonl([...objs.slice(0, 10), second, objs[10], trailing]);
  const m = roundTrip(text, { filename: 'tools.jsonl' });
  const ids = m.output.messages.map((x) => x.id);
  assert.deepEqual(ids.slice(-2), ['st-10', 'st-11']);
  assert.ok(!ids.includes('st-8') && !ids.includes('st-9'));
  const reply = m.output.messages.at(-2);
  assert.deepEqual(reply.swipes[0].tool_calls.map((c) => c.id), ['call_8', 'call_8b']);
  assert.equal(reply.native[NATIVE].tool_lines.length, 2);
  const last = m.output.messages.at(-1);
  assert.deepEqual([last.role, last.hidden, last.tool_calls.map((c) => c.id)], ['system', true, ['call_9']]);
  assert.deepEqual(note(m.notes, 'import.tools_folded').entries, ['lines 10, 11 into line 12']);
  // a reply with swipes gets the calls on every swipe, each generated with their results
  const swiped = structuredClone(objs);
  swiped[10].swipes.push('The fire pops twice.');
  swiped[10].swipe_info.push({ send_date: '2026-12-25T10:06:30.000Z', extra: { api: 'openai', model: 'example-model' } });
  const both = roundTrip(jsonl(swiped), { filename: 'tools.jsonl' });
  assert.deepEqual(both.output.messages.at(-1).swipes.map((s) => s.tool_calls.map((c) => c.id)), [['call_8'], ['call_8']]);
});

test('MORS -> SillyTavern: a group chat with an attachment and a tool call', () => {
  const st = convertToSillyTavern(read(`${examples}quay-fog.group.mors.jsonl`));
  const m = st.output.slice(1);
  assert.deepEqual(m.map((x) => x.name), ['Mara', 'Tobin', 'Ilya', 'Ilya', 'Tobin', 'Mara']);
  assert.deepEqual(m[2].extra.media, [{ url: 'https://example.org/mors/buoy-sketch.png', type: 'image', title: 'buoy-sketch.png' }]);
  assert.deepEqual(m[4].extra.swipe_tool_calls, [{ text: '', tool_invocations: [{ id: 'call-1', displayName: 'tide_table', name: 'tide_table',
    parameters: '{"harbor":"Harbor Town","hour":"07:00"}', result: '{"height_m":0.4,"turning":"ebb"}' }] }]);
  // hidden_from rides in the message's record (Annex A.4)
  assert.deepEqual(m[3].mors.hidden_from, ['mara']);
});

test('mors-convert: a branch with --fork-source, and back with --to sillytavern', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'mors-chat-'));
  try {
    const out = join(tmp, 'branch.mors.jsonl');
    const stdout = execFileSync('node', [cli, `${here}st-chat-branch.jsonl`, '--fork-source', `${here}st-chat-group.jsonl`, '-o', out], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert.equal(stdout, '');
    const doc = lines(read(out));
    assert.deepEqual(doc[0].fork, { chat: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d', message: 'st-4', source_name: 'Fog on the quay' });
    const back = join(tmp, 'branch.jsonl');
    execFileSync('node', [cli, out, '--to', 'sillytavern', '-o', back], { stdio: 'ignore' });
    assert.deepEqual(lines(read(back)), lines(BRANCH));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('a SillyTavern chat without an integrity id keeps the id it got when its file is renamed', () => {
  const [header, ...rest] = lines(read(`${here}st-chat.jsonl`));
  const meta = { ...header.chat_metadata };
  delete meta.integrity;
  const source = jsonl([{ ...header, chat_metadata: meta }, ...rest]);
  const first = convertToMors(source, { filename: 'Harbour talk.jsonl' });
  assert.ok(codes(first.notes).includes('import.ids_generated'));
  const back = convertToSillyTavern(first.text);
  const [backHeader, ...backRest] = lines(back.output?.text ?? back.text);
  assert.equal(backHeader.chat_metadata.integrity, first.output.id ?? equivalent(first.text).id);
  assert.deepEqual(backRest, rest);
  // SillyTavern renames files it imports: the id survives, the title follows the file name as it does there
  const again = convertToMors(jsonl([backHeader, ...backRest]), { filename: 'Mara - 2026-12-25 imported.jsonl' });
  assert.equal(equivalent(again.text).id, equivalent(first.text).id);
});
