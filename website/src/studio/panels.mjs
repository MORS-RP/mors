// SPDX-License-Identifier: Apache-2.0
import { escape as h, shift, mapNames } from './ui.mjs';
import { table, groups, fieldMap } from './recipe.mjs';
import { timeline, stepsFor } from './dialogue.mjs';
import { simulator } from './local.mjs';
import { choicesFor, titleKey } from './data.mjs';
import { caption } from './fields.mjs';

const types = ['text', 'number', 'badge', 'meter', 'list', 'table'];
const titles = { index: 'Index', detail: 'Detail', reveal: 'Reveal', editor: 'Editor' };
const fieldNames = (source) => Object.fromEntries(Object.entries(fieldMap(source)).map(([k, f]) => [k, f.label]));
const list = (doc, view) => doc.panels[view].ids.map((id) => doc.outputs.find((o) => o.id === id));
function buttons(ctx, items, i, what) {
  const { edit, button } = ctx;
  return (
    '<div class="inline">' +
    (i ? button('↑', () => edit(() => shift(items, i, -1)), 'icon', 'Move ' + what + ' up') : '') +
    (i + 1 < items.length
      ? button('↓', () => edit(() => shift(items, i, 1)), 'icon', 'Move ' + what + ' down')
      : '') +
    (items.length > 1 ? button('×', () => edit(() => items.splice(i, 1)), 'cross', 'Remove ' + what) : '') +
    '</div>'
  );
}
function widget(ctx, w, i, widgets) {
  const { source, input, button, label, edit, select, state, bind } = ctx;
  const main = state.view === 'index';
  const keys = source ? fieldNames(source) : null;
  const bindings = source
    ? Object.fromEntries(
        Object.entries(
          main
            ? { ...(source.free ? { all: groups.all } : groups), ...choicesFor(source) }
            : state.view === 'reveal'
              ? { source: 'Original quote', change: 'Latest quote' }
              : keys,
        ).map(([k, v]) => ['memory.' + k, v]),
      )
    : null;
  const bindOptions = bindings && Object.hasOwn(bindings, w.value);
  const kind = source ? (main ? ['table'] : ['text', 'badge']) : types;
  const type = select('Widget type', mapNames([...new Set([...kind, w.type])]), w.type, (v) =>
    edit(() => {
      w.type = v;
      if (v === 'table') w.columns = [{ key: titleKey(source), label: 'Title' }];
      else delete w.columns;
    }),
  );
  const key = bindOptions
    ? select('Binding', bindings, w.value, (v) => edit(() => (w.value = v)))
    : input('Binding', w.value, (v) => edit(() => (w.value = v), true));
  let body =
    '<div class="between"><strong>Widget ' +
    (i + 1) +
    '</strong>' +
    buttons(ctx, widgets, i, 'widget') +
    '</div>' +
    '<div class="two">' +
    label('Widget type', type) +
    label('Binding', key) +
    '</div>' +
    bind('Widget label', w, 'label', { optional: true });
  if (w.type === 'meter')
    body +=
      '<div class="two">' +
      bind('Minimum', w, 'min', { number: true, optional: true }) +
      bind('Maximum', w, 'max', { number: true, optional: true }) +
      '</div>';
  if (w.type === 'table') {
    body +=
      '<small>Columns</small>' +
      w.columns
        .map((c, j) => {
          const ctrl =
            keys && Object.hasOwn(keys, c.key)
              ? select('Field ' + (j + 1), keys, c.key, (v) =>
                  edit(() => {
                    c.key = v;
                    c.label = keys[v];
                  }),
                )
              : input('Field ' + (j + 1), c.key, (v) => edit(() => (c.key = v), true));
          return (
            '<div class="column">' +
            label(
              'Label',
              input('Column label ' + (j + 1), c.label, (v) => edit(() => (c.label = v), true)),
            ) +
            label('Field', ctrl) +
            buttons(ctx, w.columns, j, 'column') +
            '</div>'
          );
        })
        .join('') +
      (w.columns.length < 12
        ? button(
            '+ Add column',
            () =>
              edit(() => {
                const id =
                  Object.keys(keys ?? {}).find((k) => !w.columns.some((c) => c.key === k)) || titleKey(source);
                w.columns.push({ key: id, label: keys?.[id] ?? 'Column' });
              }),
            'dashed',
          )
        : '');
  }
  return '<div class="widget stack">' + body + '</div>';
}
export function panels(ctx) {
  const { doc, source, button, select, state, edit, draw, bind, label } = ctx;
  if (!doc.panels)
    return '<p class="inset">This file has no bound Memory panels. Its original outputs are available in JSON.</p>';
  if (!doc.panels[state.view]) state.view = 'index';
  const stage = doc.panels[state.view],
    views = Object.fromEntries(Object.keys(doc.panels).map((k) => [k, titles[k]]));
  const nav = select('View', views, state.view, (k) => {
    state.view = k;
    state.panel = 0;
    draw();
  });
  let body =
    '<div class="two">' +
    label('View', nav) +
    label(
      'Source function',
      source
        ? '<code>' + h(stage.source) + '</code>'
        : select(
            'Source function',
            mapNames(Object.keys(doc.memory.functions).filter((k) => doc.memory.functions[k].params.length === 1)),
            stage.source,
            (v) => edit(() => (stage.source = v)),
          ),
    ) +
    '</div>';
  if (state.view === 'editor') {
    body +=
      bind('Create button', stage, 'create') +
      '<div class="two">' +
      bind('Edit button', stage, 'edit') +
      bind('Save button', stage, 'save') +
      '</div>' +
      stage.fields
        .map(
          (f, i) =>
            '<div class="column">' +
            bind('Label', f, 'label') +
            '<code>' +
            h(f.key) +
            ' · ' +
            h(f.type) +
            '</code><div class="inline">' +
            (i ? button('↑', () => edit(() => shift(stage.fields, i, -1)), 'icon', 'Move field up') : '') +
            (i < stage.fields.length - 1
              ? button('↓', () => edit(() => shift(stage.fields, i, 1)), 'icon', 'Move field down')
              : '') +
            '</div></div>',
        )
        .join('');
    return '<div class="stack inset">' + body + '</div>';
  }
  const panels = list(doc, state.view);
  state.panel = Math.min(state.panel, panels.length - 1);
  const current = panels[state.panel];
  function add() {
    let n = 1;
    while (doc.outputs.some((o) => o.id === 'panel' + n)) n++;
    const item = table('panel' + n, 'New panel', 'all', source);
    if (state.view !== 'index')
      item.widgets = [{ type: 'text', label: 'Record', value: 'memory.' + titleKey(source) }];
    doc.outputs.push(item);
    state.panel = stage.ids.push(item.id) - 1;
  }
  body +=
    '<div class="pills">' +
    panels
      .map((p, i) =>
        button(
          p.title || 'Untitled',
          () => {
            state.panel = i;
            draw();
          },
          state.panel === i ? 'current' : '',
        ),
      )
      .join('') +
    (doc.outputs.length < 32 ? button('+ Add panel', () => edit(add)) : '') +
    '</div>' +
    '<div class="between">' +
    bind('Panel title', current, 'title') +
    '<div class="inline">' +
    (state.panel
      ? button('←', () => edit(() => shift(stage.ids, state.panel--, -1)), 'icon', 'Move panel left')
      : '') +
    (state.panel < stage.ids.length - 1
      ? button('→', () => edit(() => shift(stage.ids, state.panel++, 1)), 'icon', 'Move panel right')
      : '') +
    (panels.length > 1
      ? button(
          'Remove',
          () =>
            edit(() => {
              doc.outputs.splice(doc.outputs.indexOf(current), 1);
              stage.ids.splice(state.panel, 1);
            }),
          'bad',
        )
      : '') +
    '</div></div>' +
    current.widgets.map((w, i) => widget(ctx, w, i, current.widgets)).join('') +
    (current.widgets.length < 32
      ? button(
          '+ Add widget',
          () =>
            edit(() =>
              current.widgets.push(
                state.view === 'index'
                  ? table('', '', 'all', source).widgets[0]
                  : state.view === 'reveal' && source?.version === 2
                    ? { type: 'text', value: 'memory.source', label: 'Original quote' }
                    : { type: 'text', value: 'memory.' + titleKey(source), label: 'Record' },
              ),
            ),
          'outline',
        )
      : '');
  return '<div class="stack inset">' + body + '</div>';
}
export function panelPreview(ctx) {
  const { source, doc, state, button, draw, select, preview } = ctx;
  if (!doc.panels) return '<p>No bound panels.</p>';
  const head = source
    ? timeline(ctx) + '<div class="paper panels-live">'
    : '<div class="paper"><p>Layout only. Custom functions and private values are not evaluated.</p>';
  const step = source ? stepsFor(ctx)[state.turn] : null;
  const rows = step?.rows ?? [],
    fields = source ? fieldMap(source) : {};
  const selected = rows.find((r) => r.id === state.record) ?? step?.row ?? rows[0];
  const picker =
    rows.length > 1 && state.view !== 'index'
      ? select(
          'Preview record',
          Object.fromEntries(rows.map((r) => [r.id, r.id + ' · ' + r[titleKey(source)]])),
          selected.id,
          (v) => {
            state.record = v;
            preview();
          },
        )
      : '';
  const display = (row, k) => (row && Object.hasOwn(row, k) ? caption(fields[k], row[k]) || '—' : '—');
  const cell = (row, k, label) =>
    '<div class="panel-cell"><small>' + h(label) + '</small><p>' + h(display(row, k)) + '</p></div>';
  const view = doc.panels[state.view];
  if (state.view === 'editor') {
    const form = source?.version === 2 ? simulator(source)('form', { id: selected?.id, rows }) : selected;
    return (
      head +
      picker +
      '<h3>' +
      h(selected ? view.edit : view.create) +
      '</h3>' +
      view.fields.map((f) => cell(form, f.key, f.label + ' · ' + f.type)).join('') +
      '<b>' +
      h(view.save) +
      '</b></div>'
    );
  }
  const items = list(doc, state.view);
  const matches = (w, r) =>
    step?.panels?.[w.value.slice(7)]?.some((x) => x.id === r.id) ||
    w.value === 'memory.all' ||
    w.value === 'memory.' + r.status ||
    (w.value === 'memory.closed' && !['open', 'overdue'].includes(r.status));
  const pills = items
    .map((p, i) =>
      button(
        p.title +
          (source && state.view === 'index'
            ? ' ' + rows.filter((r) => p.widgets.some((w) => matches(w, r))).length
            : ''),
        () => {
          state.panel = i;
          draw();
        },
        state.panel === i ? 'current' : '',
      ),
    )
    .join('');
  const panel = items[state.panel] ?? items[0];
  const render = (w) => {
    const chosen = !source
      ? [null]
      : state.view === 'index'
        ? (step?.panels?.[w.value.slice(7)] ?? rows.filter((r) => matches(w, r)))
        : selected
          ? [state.view === 'reveal' && !source.response?.evidence ? {} : selected]
          : [];
    return (
      '<div class="result">' +
      (w.label ? '<b>' + h(w.label) + '</b>' : '') +
      (!chosen.length
        ? '<p>No records on this turn.</p>'
        : chosen
            .map((r) =>
              w.type === 'table'
                ? '<div class="two saved-row">' + w.columns.map((c) => cell(r, c.key, c.label)).join('') + '</div>'
                : cell(r, w.value.slice(7), w.type),
            )
            .join('')) +
      '</div>'
    );
  };
  return (
    head +
    '<h3>' +
    h(doc.name) +
    '</h3>' +
    picker +
    '<div class="pills">' +
    pills +
    '</div>' +
    panel.widgets.map(render).join('') +
    '</div>'
  );
}
