// SPDX-License-Identifier: Apache-2.0
import { formulas, refreshOptions, searches, searchable } from './calculations.mjs';

export function calculationLabel(fields, k, f) {
  const x = f.formula,
    def = formulas(fields, k, f.type)[x.op];
  return (
    def.label +
    ' · ' +
    def.left[x.a] +
    (x.b ? ' / ' + def.right[x.b] : '') +
    ' · ' +
    refreshOptions(fields, k)[x.refresh]
  );
}
export function calculationControls(ui, fields, key, f, render) {
  const opts = formulas(fields, key, f.type);
  const reset = (op) => {
    const def = opts[op],
      prev = f.formula;
    const a = Object.keys(def.left)[0],
      b = def.right && Object.keys(def.right);
    f.formula = {
      op,
      a,
      ...(b ? { b: b.find((k) => k !== a) ?? b[0] } : {}),
      ...(op === 'join' ? { separator: ' · ' } : {}),
      refresh: prev?.refresh ?? '',
    };
  };
  if (!f.formula) reset(Object.keys(opts)[0]);
  const x = f.formula,
    def = opts[x.op];
  const names = Object.fromEntries(Object.entries(opts).map(([k, o]) => [k, o.label]));
  return (
    '<div class="tint stack">' +
    ui.label(
      'Calculation',
      ui.select('Calculation', names, x.op, (v) => {
        reset(v);
        render();
      }),
    ) +
    '<div class="' +
    (def.right ? 'two' : '') +
    '">' +
    ui.label(
      def.right ? 'First value' : 'Source',
      ui.select('First value', def.left, x.a, (v) => (x.a = v)),
    ) +
    (def.right
      ? ui.label(
          'Second value',
          ui.select('Second value', def.right, x.b, (v) => (x.b = v)),
        )
      : '') +
    '</div>' +
    (x.op === 'join'
      ? ui.label(
          'Separator',
          ui.input('Separator', x.separator, (v) => (x.separator = v), { max: 64 }),
        )
      : '') +
    ui.label(
      'Recalculate',
      ui.select('Recalculate', refreshOptions(fields, key), x.refresh, (v) => (x.refresh = v)),
    ) +
    '<p>Recomputed locally. Rules can read this value.</p>' +
    ui.toggle('Show to model as read-only', !!f.readable, (v) => (f.readable = v)) +
    '</div>'
  );
}

export function searchControls(ctx, r, fields) {
  const { select, label, change, toggle } = ctx;
  const pick = r.pick,
    options = searchable(fields);
  return (
    '<div class="stack search-settings">' +
    label(
      'Which matching records?',
      select(
        'Which matching records?',
        {
          all: 'Every match',
          only: 'Only if exactly one matches',
          best: 'Best word match · skip ties',
        },
        pick?.mode ?? 'all',
        (mode) =>
          change(() => {
            if (mode === 'all') delete r.pick;
            else
              r.pick =
                mode === 'best'
                  ? { mode, text: 'player_line', fields: [Object.keys(options)[0]], min: 1 }
                  : { mode };
          }),
      ),
    ) +
    (!pick
      ? ''
      : pick.mode === 'only'
        ? '<p>After the conditions below, skip this rule if several records still qualify.</p>'
        : '<div class="two">' +
          label(
            'Look in',
            select('Search message', searches, pick.text, (v) => change(() => (pick.text = v))),
          ) +
          label(
            'Minimum shared words',
            select(
              'Minimum shared words',
              Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, i + 1])),
              pick.min,
              (v) => change(() => (pick.min = Number(v))),
            ),
          ) +
          '</div>' +
          '<div class="stack"><b>Compare with</b><div class="search-fields">' +
          Object.entries(options)
            .map(([k, l]) =>
              toggle(l, pick.fields.includes(k), (on) =>
                change(() => {
                  if (on && pick.fields.length < 12) pick.fields.push(k);
                  if (!on && pick.fields.length > 1) pick.fields = pick.fields.filter((x) => x !== k);
                }),
              ),
            )
            .join('') +
          '</div><p>Choose 1–12 fields. Each distinct matching word counts once. Short words and common words may be ignored. A tie leaves memory unchanged.</p></div>') +
    (r.scope ? '<p>Only records within the collection limit can match.</p>' : '') +
    '</div>'
  );
}
