// SPDX-License-Identifier: Apache-2.0
import { escape as h, pretty } from './ui.mjs';
import { blankRow, fieldMap } from './recipe.mjs';
import { titleKey, extraInputs, conditionsFor, actionsFor } from './data.mjs';
import { caption } from './fields.mjs';
import { examples, previewPrompt } from './simulation.mjs';
import { stepsFor, timeline, turnName } from './dialogue.mjs';
import { words } from './rules.mjs';

const code = (x) => '<pre>' + h(typeof x === 'string' ? x : pretty(x)) + '</pre>';
const val = (f, v) => caption(f, v) || 'Empty';
function diff(field, a, b) {
  return a === b ? val(field, b) + ' · Unchanged' : val(field, a) + ' → ' + val(field, b);
}
const fact = (name, value) => '<div class="fact"><span>' + h(name) + '</span><b>' + h(value) + '</b></div>';
const info = (title, body, open = false) =>
  '<details class="inspect"' +
  (open ? ' open' : '') +
  '><summary>' +
  h(title) +
  '</summary>' +
  body +
  '</details>';
function ruleTrace(ctx, t, index) {
  const { source } = ctx,
    fields = { ...fieldMap(source), ...extraInputs },
    r = source.rules[index];
  if (!r || !t) return '';
  return (
    '<div class="result"><div class="between"><strong>' +
    h(r.title) +
    '</strong><div class="delta">' +
    h(diff(fields[r.target], t.before[r.target], t.after[r.target])) +
    '</div></div>' +
    (r.always ? [] : conditionsFor(r))
      .map(
        (c, i) =>
          '<div class="test-line"><b class="' +
          (t.checks[i] ? '' : 'muted') +
          '">' +
          (t.checks[i] ? '✓' : '–') +
          '</b>' +
          h(words(fields, c)) +
          '<span>' +
          h(
            (['changed', 'unchanged'].includes(c.op) && t.before.previous
              ? val(fields[c.field], t.before.previous[c.field]) + ' → '
              : '') +
              val(fields[c.field], t.before[c.field]) +
              (c.other ? ' / ' + val(fields[c.other], t.before[c.other]) : ''),
          ) +
          '</span></div>',
      )
      .join('') +
    '<p>' +
    h(
      t.skip ||
        'Rule applied · ' +
          actionsFor(r)
            .map((a) => fields[a.target].label + ' set to ' + val(fields[a.target], t.after[a.target]))
            .join(' · '),
    ) +
    '</p></div>'
  );
}
function autoPreview(ctx) {
  const { source, state: s, button, select, preview } = ctx;
  const r = source.rules[s.index];
  if (!r)
    return '<div class="paper"><h3>No rule selected</h3><p>Create a Memory rule to generate examples from its conditions.</p></div>';
  const fields = { ...fieldMap(source), ...extraInputs },
    cases = examples(source, s.index);
  s.example = Math.min(cases.length - 1, s.example);
  const c = cases[s.example],
    go = (i) => {
      s.example = i;
      preview();
    };
  const count = cases.filter((x) => !x.error && !x.trace.skip).length;
  const keys = new Set([
    ...(r.always ? [] : conditionsFor(r)).flatMap((t) => (t.other ? [t.field, t.other] : [t.field])),
    ...actionsFor(r).map((a) => a.target),
    ...([true, 'yes'].includes(c.input.pin) ? ['pin'] : []),
  ]);
  const body = Array.from(keys, (k) =>
    fact(fields[k].label, k === c.missing ? 'Missing' : val(fields[k], c.trace.before[k])),
  ).join('');
  return (
    '<div class="paper auto"><div><h3>' +
    h(r.title) +
    '</h3><p>These samples test the conditions on one record. Use Dialogue to check which record wins, calculations and all changes together.</p></div>' +
    '<div class="between"><small>' +
    cases.length +
    ' cases · ' +
    count +
    ' applied</small><span>' +
    button('‹', () => go(Math.max(s.example - 1, 0)), 'arrow', 'Previous case') +
    button('›', () => go(Math.min(s.example + 1, cases.length - 1)), 'arrow', 'Next case') +
    '</span></div>' +
    select(
      'Generated example',
      cases.map((x, i) => i + 1 + '. ' + x.name),
      s.example,
      (v) => go(Number(v)),
    ) +
    '<div class="facts"><small>' +
    (c.event === 'add' ? 'New record' : c.event === 'idle' ? 'No changes proposed' : 'Existing record') +
    '</small>' +
    body +
    '</div>' +
    (c.missing && !c.error
      ? '<p>' +
        h(fields[c.missing].label) +
        (Object.hasOwn(extraInputs, c.missing)
          ? ' is unavailable. The comparison uses '
          : c.event === 'add'
            ? ' uses the default value of '
            : ' keeps the previous value of ') +
        '<b>' +
        h(val(fields[c.missing], c.trace.before[c.missing])) +
        '</b>.</p>'
      : '') +
    (s.example === 0 && !c.matches
      ? '<div class="warning">No matching example found. Check whether these conditions can hold at the same time.</div>'
      : '') +
    (c.error ? '<div class="warning">' + h(c.error) + '</div>' : ruleTrace(ctx, c.trace, s.index)) +
    info(
      'All cases',
      cases
        .map((x, i) =>
          button(
            x.name + ' · ' + (x.error ? 'Invalid' : x.trace.skip ? 'Skipped' : 'Applied'),
            () => go(i),
            i === s.example ? 'current' : '',
          ),
        )
        .join(''),
    ) +
    '</div>'
  );
}

function result(ctx, step) {
  const { source, state: s, doc } = ctx,
    fields = fieldMap(source);
  const { turn, row, before, previous, proposal, trace, rows } = step;
  const exp = source.free ? turn.expectField : 'status';
  const action =
    step.event === 'none'
      ? 'No changes proposed'
      : step.event === 'add'
        ? 'Create a record'
        : 'Update ' + (step.id ?? 'missing record');
  const proposed = Object.entries(turn.values)
    .filter(([k]) => Object.hasOwn(fields, k))
    .map(([k, v]) => fact(fields[k].label, val(fields[k], v)))
    .join('');
  const input = turn.manual
    ? ''
    : info('What the model sees', code(previewPrompt(doc, step)), s.tab === 'Prompt & Response');
  const raw = turn.manual ? '' : info('Simulated reply · JSON', code(proposal));
  const defaults = blankRow(source);
  const touched = step.changed.filter(
    (k) =>
      Object.hasOwn(fields, k) &&
      (before || JSON.stringify(row[k]) !== JSON.stringify(defaults[k]) || k === 'status'),
  );
  const memory = rows.length
    ? rows
        .map(
          (r) =>
            '<div class="saved-row"><b>' +
            h(r.id + ' · ' + r[titleKey(source)]) +
            '</b>' +
            Object.entries(fields)
              .filter(([k]) => Object.hasOwn(r, k) && r[k] !== '')
              .map(([k, f]) => fact(f.label, val(f, r[k])))
              .join('') +
            '</div>',
        )
        .join('')
    : '<p>No records yet.</p>';
  const traceHtml = trace.map((t, i) => ruleTrace(ctx, t, i)).join('');
  const applied = trace.filter((t) => !t.skip).length;
  const title = step.error
    ? 'Change rejected'
    : step.protectedRow
      ? 'Protected record'
      : row
        ? row.id + ' · ' + row[titleKey(source)]
        : 'Memory unchanged';
  const body =
    '<div class="pipeline"><div><small>1 · Before this turn</small><p>' +
    (previous.length
      ? h(
          previous
            .map(
              (r) =>
                r.id +
                ' · ' +
                r[titleKey(source)] +
                (source.free ? '' : ' (' + val(fields.status, r.status) + ')'),
            )
            .join(' / '),
        )
      : 'Memory is empty. The first accepted proposal creates R1.') +
    '</p>' +
    input +
    '</div>' +
    '<div><small>2 · ' +
    (turn.manual ? 'Manual save' : 'Simulated model reply') +
    '</small><b>' +
    h(action) +
    '</b>' +
    proposed +
    (turn.manual || step.event === 'none' ? '' : fact('Supporting quote', proposal.changes[0].quote)) +
    raw +
    '</div>' +
    '<div><small>3 · Memory rules</small>' +
    (step.selections ?? [])
      .map(
        (x) =>
          '<div class="tint"><b>' +
          h(x.title) +
          '</b><p>' +
          h(
            x.count +
              ' eligible · ' +
              (x.tie
                ? 'Ambiguous match. No change.'
                : x.id
                  ? 'Selected ' + x.id + (x.mode === 'best' ? ' · ' + x.score + ' shared words' : '')
                  : x.count
                    ? 'Too few shared words. No change.'
                    : 'No match.'),
          ) +
          '</p></div>',
      )
      .join('') +
    (step.error
      ? '<div class="warning">' + h(step.error) + ' Memory did not change.</div>'
      : step.protectedRow
        ? '<p>This record is protected. The proposal is ignored.</p>'
        : !row && !trace.length
          ? '<p>No record changed.</p>'
          : !trace.length
            ? '<p>No additional rules ran.</p>'
            : trace.length > 1
              ? info(
                  applied + ' of ' + trace.length + ' rules applied',
                  traceHtml,
                  step.event === 'none' && s.tab === 'Rules',
                )
              : traceHtml) +
    '</div></div>';
  return (
    body +
    '<div class="memory-after" aria-live="polite"><small>4 · After this turn</small><strong>' +
    h(title) +
    '</strong>' +
    (row
      ? touched
          .map((k) =>
            fact(fields[k].label, before ? diff(fields[k], before[k], row[k]) : val(fields[k], row[k])),
          )
          .join('')
      : '') +
    (row && !touched.length ? '<p>Nothing changed.</p>' : '') +
    (!row && step.expected !== undefined && !step.error
      ? '<div class="expect bad">Expected a change to ' +
        h(val(fields[exp], step.expected)) +
        '. No record changed.</div>'
      : '') +
    (turn.expectNone
      ? '<div class="expect ' +
        (step.pass ? '' : 'bad') +
        '">' +
        (step.pass ? '✓ No records changed' : 'Expected no changes.') +
        '</div>'
      : '') +
    (row && step.expected !== undefined
      ? '<div class="expect ' +
        (step.pass ? '' : 'bad') +
        '">' +
        (step.pass ? '✓ Expected ' : '✕ Expected ') +
        h(val(fields[exp], step.expected)) +
        (step.pass
          ? ''
          : turn.exclusive && step.changedIds.length > 1
            ? ' · unexpected extra changes'
            : turn.expectRecord
              ? ' · check selected record and value'
              : ' · got ' + h(val(fields[exp], row[exp]))) +
        '</div>'
      : '') +
    (step.changedIds?.length > 1 ? '<p>' + h(step.changedIds.join(', ')) + ' updated.</p>' : '') +
    (row?.source
      ? info('Saved evidence', fact('Original', row.source) + (row.change ? fact('Latest', row.change) : ''))
      : '') +
    info('All records · ' + rows.length, memory) +
    '</div>'
  );
}
function dialoguePreview(ctx) {
  const { source, state: s, preview, button, change } = ctx;
  const head = timeline(ctx);
  const tests = stepsFor(ctx),
    step = tests[s.turn];
  if (!step) return head;
  if (s.tab === 'Collections' && source.version === 2) {
    const c = source.collections[s.collection];
    if (c) {
      const rows = step.selected?.[c.id] ?? [];
      return (
        head +
        '<div class="paper panels-live"><div class="between"><b>' +
        h(c.name) +
        '</b><small>' +
        rows.length +
        ' of ' +
        step.rows.length +
        ' records</small></div>' +
        (step.error ? '<p class="bad">' + h(step.error) + '</p>' : '') +
        (rows.length
          ? rows
              .map((r) =>
                fact(
                  r.id + ' · ' + r[titleKey(source)],
                  source.free
                    ? c.conditions.map((x) => val(fieldMap(source)[x.field], r[x.field])).join(' · ')
                    : val(fieldMap(source).status, r.status),
                ),
              )
              .join('')
          : '<p>No matching records on this turn.</p>') +
        '<p>After this turn · dialogue changes and filters apply immediately.</p></div>'
      );
    }
  }
  const risk = tests.find(
    (t) =>
      t.row &&
      ['kept', 'broken', 'released'].includes(t.input.status) &&
      ['open', 'overdue'].includes(t.row.status),
  );
  const offender = risk?.trace.findIndex(
    (t, i) =>
      !t.skip &&
      source.rules[i].target === 'status' &&
      source.rules[i].mode === 'any' &&
      t.checks.includes(false),
  );
  const notice = risk
    ? '<div class="warning">Check “' +
      h(turnName(risk.turn, tests.indexOf(risk))) +
      '”. These rules reopen a resolved record.' +
      (offender >= 0
        ? button('Require all conditions', () => change(() => (source.rules[offender].mode = 'all')))
        : '') +
      '</div>'
    : '';
  const expected = tests.filter((t) => t.expected !== undefined || t.turn.expectNone || t.error);
  const fields = fieldMap(source),
    status = fields.status;
  const outcome = (t) =>
    t.error
      ? 'Rejected'
      : !t.row
        ? 'No change'
        : t.protectedRow
          ? 'Protected'
          : source.free
            ? (!t.before ? 'Created' : 'Updated') +
              ' · ' +
              (t.turn.expectField ? val(fields[t.turn.expectField], t.row[t.turn.expectField]) : t.row.title)
            : !t.before
              ? 'Created · ' + val(status, t.row.status)
              : diff(status, t.before.status, t.row.status);
  const report =
    '<div class="outcomes"><small>' +
    (expected.length
      ? expected.filter((t) => t.pass).length + ' of ' + expected.length + ' checks passed'
      : 'Add expected values to check outcomes') +
    '</small>' +
    tests
      .map((t, i) =>
        button(
          turnName(t.turn, i) + ' · ' + outcome(t) + (t.pass === false ? ' · Check' : ''),
          () => {
            s.turn = i;
            s.record = null;
            preview();
          },
          i === s.turn ? 'current' : '',
        ),
      )
      .join('') +
    '</div>';
  return (
    head +
    '<div class="between run-bar"><div><small>Turn ' +
    (s.turn + 1) +
    ' of ' +
    tests.length +
    '</small><strong class="delta' +
    (step.pass === false ? ' bad' : '') +
    '">' +
    h((step.id && step.row ? step.id + ' · ' : '') + outcome(step)) +
    '</strong></div>' +
    button(
      s.all ? 'Hide results' : tests.length === 1 ? 'Test turn' : 'Test all ' + tests.length + ' turns',
      () => {
        s.all = !s.all;
        preview();
      },
      'outline',
    ) +
    '</div>' +
    '<div class="paper">' +
    (s.all ? report : '') +
    notice +
    result(ctx, step) +
    '</div>'
  );
}
export function simulation(ctx) {
  const { state: s, button, preview } = ctx;
  const switcher =
    '<div class="test-modes">' +
    [
      ['dialogue', 'Dialogue'],
      ['auto', 'Auto examples'],
    ]
      .map(([key, title]) =>
        button(
          title,
          () => {
            s.mode = key;
            s.example = 0;
            preview();
          },
          s.mode === key ? 'current' : '',
        ),
      )
      .join('') +
    '</div>';
  return (
    (s.tab === 'Rules' ? switcher : '') +
    (s.tab === 'Rules' && s.mode === 'auto' ? autoPreview(ctx) : dialoguePreview(ctx))
  );
}
