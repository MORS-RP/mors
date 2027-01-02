// SPDX-License-Identifier: Apache-2.0
import { computed, noRight, scanning } from './calculations.mjs';
import { $, escape as h } from './ui.mjs';
import { fieldMap, one } from './recipe.mjs';
import { extraInputs, allowedOps, simple, titleKey, operands, copySources } from './data.mjs';
import { legacy } from './data-ui.mjs';

const modes = { all: 'All', any: 'Any' };
export function valueInput(ctx, f, obj, label) {
  const choices = f.options ?? (f.type === 'boolean' ? { false: 'No', true: 'Yes' } : null);
  return choices
    ? ctx.select(label, choices, obj.value, (v) => ctx.change(() => (obj.value = v)))
    : ctx.input(label, obj.value, (v) => ctx.change(() => (obj.value = String(v)), true), {
        max: Math.min(3000, f.max ?? 320),
        placeholder: ['before', 'after'].includes(obj.op)
          ? 'HH:MM'
          : f.type === 'number'
            ? 'Whole number'
            : 'Enter a value',
      });
}
export const initial = (f) =>
  f.options ? Object.keys(f.options)[0] : f.type === 'boolean' ? 'false' : f.type === 'number' ? '0' : '';
export function conditionRows(ctx, g, prefix = '', collection = false) {
  const { button, source, change, select } = ctx;
  const fields = { ...fieldMap(source), ...(!collection ? extraInputs : {}) };
  const labels = Object.fromEntries(
    Object.entries(fields)
      .filter(([, f]) => f.type !== 'object')
      .map(([k, f]) => [k, f.label]),
  );
  return (
    g.conditions
      .map((c, i) => {
        const f = fields[c.field],
          name = prefix + 'Condition ' + (i + 1) + ' ';
        const refs = operands(fields, c);
        const history =
          !collection && !scanning(source.rules[ctx.state.index]) && !Object.hasOwn(extraInputs, c.field);
        const rhs = !Object.keys(refs).length
          ? valueInput(ctx, f, c, name + 'value')
          : '<div class="rule-operand">' +
            select(name + 'compare with', { '': 'Fixed value', ...refs }, c.other ?? '', (v) =>
              change(() => {
                if (v) {
                  c.other = v;
                  c.value = '';
                } else {
                  delete c.other;
                  c.value = ['before', 'after'].includes(c.op) ? '06:00' : initial(f);
                }
              }),
            ) +
            (c.other ? '' : valueInput(ctx, f, c, name + 'value')) +
            '</div>';
        return (
          '<div class="rule-row condition-line">' +
          select(name + 'field', labels, c.field, (v) =>
            change(() => {
              const field = fields[v];
              const next = one(v, initial(field));
              if (field.type === 'list' || v === 'exchange' || v === 'player_line') next.op = 'contains';
              g.conditions[i] = next;
            }),
          ) +
          select(
            name + 'comparison',
            { ...allowedOps(f), ...(history ? { changed: 'changed', unchanged: 'did not change' } : {}) },
            c.op,
            (v) =>
              change(() => {
                c.op = v;
                if (noRight(c)) {
                  delete c.other;
                  c.value = initial(f);
                }
                if (['before', 'after'].includes(v)) c.value = '06:00';
              }),
          ) +
          (noRight(c) ? '' : rhs) +
          (g.conditions.length > 1
            ? button(
                '×',
                () => change(() => g.conditions.splice(i, 1)),
                'cross',
                'Remove ' + prefix.toLowerCase() + 'condition ' + (i + 1),
              )
            : '') +
          '</div>'
        );
      })
      .join('') +
    (g.conditions.length < 12
      ? button(
          '+ Add condition',
          () =>
            change(() => {
              const key =
                (source.free
                  ? Object.keys(labels)
                  : ['status', 'deadline', 'pin', ...Object.keys(labels)]
                ).find((k) => !g.conditions.some((c) => c.field === k)) || titleKey(source);
              const f = fields[key];
              g.conditions.push({ field: key, op: f.type === 'list' ? 'contains' : 'is', value: initial(f) });
            }),
          '',
          prefix ? prefix + 'Add condition' : '',
        )
      : '')
  );
}
export function actionInput(ctx, fields, a, name) {
  const f = fields[a.target],
    refs = copySources(fields, a.target);
  if (scanning(ctx.source.rules[ctx.state.index]))
    for (const key of Object.keys(refs)) if (key.startsWith('prior_')) delete refs[key];
  const numeric = f.type === 'number';
  const operation = numeric
    ? ctx.select(name + ' operation', { set: 'Set to', add: 'Add to current' }, a.add ? 'add' : 'set', (v) =>
        ctx.change(() => {
          if (v === 'add') a.add = true;
          else delete a.add;
        }),
      )
    : '';
  const binding = Object.keys(refs).length
    ? ctx.select(name + ' source', { '': 'Fixed value', ...refs }, a.from ?? '', (v) =>
        ctx.change(() => {
          if (v) {
            a.from = v;
            a.value = '';
          } else {
            delete a.from;
            a.value = initial(f);
          }
        }),
      )
    : '';
  return operation + binding + (a.from ? '' : valueInput(ctx, f, a, name));
}
export function otherActions(ctx, r) {
  const { change, source, select, button } = ctx;
  const fields = fieldMap(source);
  const names = Object.fromEntries(
    Object.entries(fields)
      .filter(([k, f]) => k !== titleKey(source) && !computed(f) && simple(f))
      .map(([k, f]) => [k, f.label]),
  );
  return (
    (r.actions ?? [])
      .map(
        (a, i) =>
          '<div class="rule-row">' +
          select(
            'Action ' + (i + 2),
            Object.fromEntries(
              Object.entries(names).filter(
                ([k]) => k !== r.target && !r.actions.some((b) => b !== a && b.target === k),
              ),
            ),
            a.target,
            (v) =>
              change(() => {
                a.target = v;
                delete a.from;
                delete a.add;
                a.value = initial(fields[v]);
              }),
          ) +
          actionInput(ctx, fields, a, 'Action ' + (i + 2) + ' value') +
          button('×', () => change(() => r.actions.splice(i, 1)), 'cross bad', 'Remove action ' + (i + 2)) +
          '</div>',
      )
      .join('') +
    ((r.actions?.length ?? 0) < Math.min(5, Object.keys(names).length - 1)
      ? button('+ Add action', () =>
          change(() => {
            const key = Object.keys(names).find(
              (k) => k !== r.target && !r.actions?.some((a) => a.target === k),
            );
            (r.actions ??= []).push({ target: key, value: initial(fields[key]) });
          }),
        )
      : '')
  );
}
export function subgroups(ctx, r) {
  const { button, select, change } = ctx;
  return (
    (r.groups ?? [])
      .map(
        (g, i) =>
          '<div class="subgroup stack"><div class="between"><div class="rule-row"><b>' +
          (r.mode === 'all' ? 'AND' : 'OR') +
          '</b>' +
          select('Group ' + (i + 1) + ' match', modes, g.mode, (v) => change(() => (g.mode = v))) +
          ' of these</div>' +
          button('×', () => change(() => r.groups.splice(i, 1)), 'cross', 'Remove group ' + (i + 1)) +
          '</div>' +
          conditionRows(ctx, g, 'Group ' + (i + 1) + ' ') +
          '</div>',
      )
      .join('') +
    ((r.groups?.length ?? 0) < 4
      ? button(
          '+ Add group',
          () =>
            change(() =>
              (r.groups ??= []).push({
                mode: r.mode === 'all' ? 'any' : 'all',
                conditions: ctx.source.free
                  ? [{ field: 'title', op: 'contains', value: '' }]
                  : [one('status', 'overdue')],
              }),
            ),
          'outline',
        )
      : '')
  );
}
export function collectionsView(ctx) {
  const { doc, source, button, select, label, show, state, change, draw, go, toggle } = ctx;
  if (!source)
    return '<p class="inset">This file defines its own queries in Memory. Open Rules to inspect the functions.</p>';
  if (source.version !== 2) return legacy(ctx);
  const items = source.collections;
  state.collection = Math.max(0, Math.min(state.collection, items.length - 1));
  const item = items[state.collection];
  function configure(old) {
    show(old ? 'Rename collection' : 'New collection', (ui) => {
      let name = old?.name ?? '',
        preset = source.free ? 'blank' : 'active';
      return (
        ui.label(
          'Name',
          ui.input('Collection name', name, (v) => (name = v.trim()), {
            max: 64,
            placeholder: 'For example, Current scene',
          }),
        ) +
        (old || source.free
          ? ''
          : ui.label(
              'Start with',
              ui.select(
                'Collection template',
                { active: 'Open and overdue', late: 'Overdue only', blank: 'One condition' },
                preset,
                (v) => (preset = v),
              ),
            )) +
        '<p class="bad" role="alert" id="collection-error"></p>' +
        ui.button(
          old ? 'Save name' : 'Create collection',
          () => {
            if (!name || items.some((x) => x !== old && x.name.toLowerCase() === name.toLowerCase())) {
              $('collection-error').textContent = 'Use a distinct collection name.';
              return;
            }
            $('studio-modal').close();
            change(() => {
              if (old) {
                old.name = name;
                return;
              }
              let n = 1;
              while (items.some((c) => c.id === 'set' + n)) n++;
              state.collection =
                items.push({
                  id: 'set' + n,
                  name,
                  mode: preset === 'active' ? 'any' : 'all',
                  conditions: source.free
                    ? [{ field: 'title', op: 'contains', value: '' }]
                    : (preset === 'active'
                        ? ['open', 'overdue']
                        : [preset === 'late' ? 'overdue' : 'open']
                      ).map((v) => one('status', v)),
                  limit: 18,
                  sort: preset === 'blank' ? 'recent' : 'relevance',
                  boost: preset === 'active',
                }) - 1;
            });
          },
          'solid',
        )
      );
    });
  }
  const used =
    item &&
    (source.response.context === item.id ||
      source.narrator?.scope === item.id ||
      source.rules.some((r) => r.scope === item.id) ||
      doc.outputs.some((o) => o.widgets?.some((w) => w.value === 'memory.' + item.id)));
  const add = items.length < 12 ? button('+ New collection', () => configure(), 'solid') : '';
  return (
    '<div class="stack inset"><div class="between"><h3>Collections</h3>' +
    add +
    '</div>' +
    '<p>A collection selects existing records. Reuse it in the prompt, a table or a rule that searches memory. Editing a filter leaves the records untouched.</p>' +
    (!item
      ? source.free
        ? '<div class="tint"><b>Filter your records</b><p>Choose any field and a condition, then use the results in Narrator, Panels or Prompt &amp; Response.</p></div>'
        : '<div class="tint"><b>Try an active list</b><p>Choose Open and overdue, then rank by recent dialogue. You can limit how many promises reach the model.</p></div>'
      : '<div class="between">' +
        select(
          'Collection',
          items.map((c) => c.name),
          state.collection,
          (v) => {
            state.collection = Number(v);
            draw();
          },
        ) +
        button('Rename', () => configure(item), 'outline') +
        '</div>' +
        '<div class="contract-card stack"><div class="rule-row"><b>Match</b>' +
        select('Collection match', modes, item.mode, (v) => change(() => (item.mode = v))) +
        ' of these conditions</div>' +
        conditionRows(ctx, item, '', true) +
        '</div><div class="two">' +
        label(
          'Order by',
          select(
            'Collection order',
            { recent: 'Recently changed', oldest: 'Least recently changed', relevance: 'Dialogue relevance' },
            item.sort,
            (v) => change(() => (item.sort = v)),
          ),
        ) +
        label(
          'Maximum records',
          select(
            'Collection limit',
            Object.fromEntries([1, 3, 5, 10, 18, 25, 50, 100, 200, 300, item.limit].map((n) => [n, n])),
            item.limit,
            (v) => change(() => (item.limit = Number(v))),
          ),
        ) +
        '</div>' +
        (item.sort === 'relevance'
          ? source.free
            ? '<p>Rank by words shared between each record title and the last exchange.</p>'
            : toggle('Boost overdue records', item.boost, (v) => change(() => (item.boost = v))) +
              '<p>Recent words in the title count three times. Names and deadlines count once. Without dialogue, ties keep memory order.</p>'
          : '') +
        '<div class="tint stack">' +
        toggle('Use in the model prompt', source.response.context === item.id, (v) =>
          change(() => (source.response.context = v ? item.id : '')),
        ) +
        '<p>Only one collection can supply the model. Protected records are excluded.</p></div>' +
        '<div class="between">' +
        button('Open Panels →', () => go('Panels'), 'outline') +
        (used
          ? '<span>In use · unlink before removing</span>'
          : button('Remove collection', () => change(() => items.splice(state.collection, 1)), 'bad')) +
        '</div>') +
    '</div>'
  );
}
