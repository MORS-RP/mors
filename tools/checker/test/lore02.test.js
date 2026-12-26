// SPDX-License-Identifier: Apache-2.0
// MORS Lore 0.2: the State host (conditions, book.state, effects), max_activations, and the converters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkText, convertToMors, convertToSillyTavern, convertToCardBook } from '../src/index.js';
import { conditionProblems } from '../src/lore-state.js';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const read = (p) => readFileSync(p, 'utf8');
const errors = (r) => r.items.filter((i) => i.level === 'error');
const book = (extra, entries) => JSON.stringify({ format: 'mors.lore', version: '0.2', book: { name: 'T', ...extra }, entries });

function loreExample(version) {
  const spec = read(`${repo}spec/lore/${version}/spec.md`);
  const section = spec.slice(spec.indexOf('## 10. Example'), spec.indexOf('## 11.'));
  return section.match(/```json\n([\s\S]*?)```/)[1];
}

test('the Lore 0.2 example passes and needs Extended + State', () => {
  const r = checkText(loreExample('0.2'));
  assert.equal(r.verdict, 'pass', JSON.stringify(errors(r)));
  assert.equal(r.version, '0.2');
  assert.equal(r.summary.profile, 'Extended + State');
  assert.ok(r.items.some((i) => i.code === 'lore_state'));
  const keys = r.summary.features.map((f) => f.key);
  for (const k of ['conditions', 'effects', 'max_activations']) assert.ok(keys.includes(k), k);
});

test('a Lore 0.1 book keeps its meaning: its reserved activation.when is not a condition', () => {
  const r = checkText(read(`${repo}tests/lore/books-0.2/old-ledger.json`));
  assert.equal(r.verdict, 'pass', JSON.stringify(r.items));
  assert.equal(r.summary.profile, 'Keyword');
  assert.ok(!r.items.some((i) => i.code === 'lore_state'));
});

test('another version is refused', () => {
  const r = checkText(JSON.stringify({ format: 'mors.lore', version: '0.3', book: { name: 'T' }, entries: [] }));
  assert.equal(r.verdict, 'fail');
  assert.ok(r.items.some((i) => i.code === 'format.version'));
});

test('every Lore 0.2 fixture book passes the schema; the static-check books fail only their checks', () => {
  const dir = `${repo}tests/lore/books-0.2`;
  const failing = { 'breakwater-gates.json': 'logic.parse', 'customs-house.json': 'lore.invalid', 'ferry-crossing.json': 'lore.invalid',
    'lighthouse.json': 'lore.invalid', 'old-harbour.json': 'logic.parse', 'tide-tables.json': 'lore.invalid' };
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json') && !n.endsWith('.preset-state.json'))) {
    const r = checkText(read(`${dir}/${f}`), { filename: f });
    assert.ok(!r.items.some((i) => i.check === 'schema'), `${f}: ${JSON.stringify(r.items.filter((i) => i.check === 'schema'))}`);
    if (failing[f]) assert.ok(errors(r).every((i) => i.spec === failing[f] || i.spec === 'lore.invalid'), f);
    else assert.equal(r.verdict, 'pass', `${f}: ${JSON.stringify(errors(r))}`);
  }
});

test('condition load errors (Lore 0.2 §3.1, §6.11)', () => {
  const ctx = { ownKey: 'gates', uses: new Map([['chat', { namespace: 'chat', variables: ['hour'] }]]), entryIds: new Set(['a']) };
  const checks = (src) => conditionProblems(src, ctx).map((p) => p.check);
  assert.deepEqual(checks('chat.hour >= 6 and state.gates.open'), []);
  assert.deepEqual(checks("activations('a') < 2 and history.count > 3 and global.season == 'winter'"), []);
  assert.deepEqual(checks("state_rank('state.gates.mood', state.gates.mood) >= 1"), []);
  assert.deepEqual(checks('chat.hour >='), ['syntax']);
  assert.deepEqual(checks('random(1, 2) == 1'), ['random_in_condition']);
  assert.deepEqual(checks("history.last_user == 'x'"), ['history_member']);
  assert.deepEqual(checks('turn.x'), ['root_not_allowed']);
  assert.deepEqual(checks("activations('nowhere') < 1"), ['activations_entry']);
  assert.deepEqual(checks('activations(chat.hour) < 1'), ['activations_literal']);
  assert.deepEqual(checks("chat.weather == 'fog'"), ['variable_not_listed']);
  assert.deepEqual(checks('state.harbour.x'), ['root_not_allowed']);
  assert.deepEqual(checks('state'), ['root_not_allowed']);
  assert.deepEqual(checks("choice_label('x', 1)"), ['unknown_function']);
});

test('a condition with a load error makes the entries it covers invalid, and its finding points at it', () => {
  const r = checkText(read(`${repo}tests/lore/books-0.2/breakwater-gates.json`));
  const parse = r.items.filter((i) => i.spec === 'logic.parse');
  assert.equal(parse.length, 8);
  assert.ok(parse.some((i) => i.path === '/groups/0/when' && i.id === undefined));
  assert.ok(parse.some((i) => i.path === '/entries/1/activation/when' && i.id === 'random_gate'));
  // a book condition covers every entry
  const old = checkText(read(`${repo}tests/lore/books-0.2/old-harbour.json`));
  assert.deepEqual(old.items.filter((i) => i.spec === 'logic.parse').map((i) => i.path), ['/book/when']);
});

test("State's checks inside book.state, and effect_var keeps the entry valid (Lore 0.2 §3.1)", () => {
  const r = checkText(read(`${repo}tests/lore/books-0.2/tide-tables.json`));
  const got = r.items.filter((i) => i.spec === 'lore.invalid' || i.spec === 'state.lint').map((i) => `${i.spec}/${i.check}`).sort();
  assert.deepEqual(got, ['lore.invalid/constraint_range', 'lore.invalid/constraint_type', 'lore.invalid/duplicate_variable',
    'lore.invalid/effect_var', 'lore.invalid/uses', 'state.lint/default']);
  const ev = r.items.find((i) => i.check === 'effect_var');
  assert.equal(ev.id, 'gauge');
  assert.equal(ev.path, '/entries/1/effects/0');
  // reserved names inside book.state and effect values are the author's data (§3.2)
  assert.ok(!r.items.some((i) => i.check === 'reserved_name'));
  const ns = checkText(book({ state: { namespace: 'chat', variables: [{ name: 'x', type: 'bool' }] } }, []));
  assert.ok(ns.items.some((i) => i.check === 'namespace'));
});

test('a reserved name in an effect value is allowed, elsewhere in an entry it is not', () => {
  const ok = checkText(book({ state: { namespace: 'n', variables: [{ name: 'm', type: 'map' }] } },
    [{ id: 'a', content: 'x', effects: [{ op: 'set', var: 'state.n.m', value: { password: 'p' } }] }]));
  assert.ok(!ok.items.some((i) => i.check === 'reserved_name'), JSON.stringify(ok.items));
  const bad = checkText(book({}, [{ id: 'a', content: 'x', extensions: { 'x-app': { password: 'p' } } }]));
  assert.ok(bad.items.some((i) => i.check === 'reserved_name'));
});

test('an unbounded list that the book writes is a lint', () => {
  const r = checkText(book({ state: { namespace: 'n', variables: [{ name: 'l', type: 'list' }] } },
    [{ id: 'a', content: 'x', effects: [{ op: 'push', var: 'state.n.l', value: 1 }] }]));
  assert.ok(r.items.some((i) => i.spec === 'state.lint' && i.check === 'unbounded'));
});

test('MORS Lore 0.2 to SillyTavern: conditions and limits write entries disabled, effects and book.state are reported', () => {
  const doc = JSON.parse(read(`${repo}tests/lore/books-0.2/omens.json`));
  const { output, notes } = convertToSillyTavern(doc);
  const byComment = Object.fromEntries(Object.values(output.entries).map((e) => [e.comment, e]));
  assert.equal(byComment.whisper.disable, true);
  assert.equal(byComment.rumour.disable, true);
  const ids = notes.map((n) => n.code);
  assert.ok(ids.includes('condition_disabled') && ids.includes('limit_disabled'), JSON.stringify(ids));
  const tower = convertToSillyTavern(JSON.parse(read(`${repo}tests/lore/books-0.2/signal-tower.json`)));
  const tids = tower.notes.map((n) => n.code);
  assert.ok(tids.includes('effects_lost') && tids.includes('book_state_lost'), JSON.stringify(tids));
  const byC = Object.fromEntries(Object.values(tower.output.entries).map((e) => [e.comment, e]));
  assert.equal(byC.semaphore.disable, true); // covered by the group's condition
  assert.equal(byC.plain.disable, false);
  // a card lorebook follows the same rules
  const card = convertToCardBook(JSON.parse(read(`${repo}tests/lore/books-0.2/omens.json`)));
  assert.ok(card.output.data.entries.some((e) => e.enabled === false));
});

test('SillyTavern to MORS still writes Lore 0.1: no SillyTavern field needs a 0.2 member', () => {
  const st = read(fileURLToPath(new URL('./fixtures/st-worldinfo-full.json', import.meta.url)));
  const { output, check } = convertToMors(st, { filename: 'full.json' });
  assert.equal(output.version, '0.1');
  assert.equal(check.verdict, 'pass');
});
