// SPDX-License-Identifier: Apache-2.0
import { computed, canCompute } from './calculations.mjs';
import { calculationControls, calculationLabel } from './builder-ui.mjs';
import { $, escape as h, pretty } from './ui.mjs';
import { optionsFor, caption, fieldsView } from './fields.mjs';
import { fieldMap, problems, upgradeDoc } from './recipe.mjs';
import {
  titleKey,
  kinds,
  origins,
  automatic,
  allowed,
  defaultValue,
  propertyName,
  simple,
  choicesFor,
  draftFields,
  conditionsFor,
  actionsFor,
} from './data.mjs';

export const badge = (t) => '<span class="datatype">' + h(t) + '</span>';
const typeName = (f) => kinds[f.type] ?? 'Yes or no';
const list = (s) =>
  s
    .split(/[,\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
const close = () => $('studio-modal').close();
const warn = (msg) => ($('config-error').textContent = msg);
const alert = '<p id="config-error" class="bad" role="alert"></p>';
const number = (ui, label, obj, k) =>
  ui.label(
    label,
    ui.input(label, obj[k], (v) => (obj[k] = v), { number: true }),
  );
const writeOptions = (k, type) => {
  if (['pin', 'note', 'reminder'].includes(k)) return { manual: origins.manual };
  if (['title', 'task'].includes(k)) return { both: origins.both, add: origins.add };
  return Object.fromEntries(
    Object.entries(origins).filter(([write]) =>
      write === 'calculated'
        ? k.startsWith('field') && canCompute(type)
        : ['date', 'text'].includes(type) || !automatic({ write }),
    ),
  );
};

export function valueControl(
  ui,
  f,
  label,
  value,
  set,
  { optional = false, hint = '', defaultEditor = false } = {},
) {
  const reset = (v) => set(v === '' && optional ? undefined : v);
  const extra = optional ? { '': hint || 'Keep the current value' } : {};
  if (f.options) return ui.select(label, { ...extra, ...f.options }, value ?? '', reset);
  if (f.type === 'boolean')
    return ui.select(label, { ...extra, false: 'No', true: 'Yes' }, value ?? '', (v) =>
      v === '' ? reset('') : set(v === 'true'),
    );
  if (f.type === 'list') {
    return ui.input(
      label,
      value?.join('\n'),
      (v) =>
        set(
          v.trim()
            ? v
                .split(/\n/)
                .map((x) => x.trim())
                .filter(Boolean)
            : optional
              ? undefined
              : [],
        ),
      { rows: 3, placeholder: hint || 'One item per line' },
    );
  }
  if (f.type === 'object') {
    const parts = { ...defaultValue(f), ...value };
    return (
      '<div class="stack nested">' +
      f.properties
        .map((p) =>
          ui.label(
            p,
            ui.input(
              label + ' · ' + p,
              parts[p],
              (v) => {
                parts[p] = v;
                set(optional && !Object.values(parts).some(Boolean) ? undefined : { ...parts });
              },
              { max: f.max, placeholder: p },
            ),
          ),
        )
        .join('') +
      '</div>'
    );
  }
  if (f.type === 'number')
    return ui.input(label, value, (v, el) => set(!el.value && optional ? undefined : v), {
      number: true,
      placeholder: hint || 'Whole number',
    });
  return ui.input(label, value, reset, {
    max: f.max,
    placeholder: hint || (f.type === 'date' ? 'Date in the story' : defaultEditor ? 'Empty' : 'Optional'),
  });
}
function shapeFields(doc, k, f, old) {
  const editor = doc.panels?.editor;
  if (editor) {
    const entries = editor.fields;
    const index = entries.findIndex((x) => x.key === k || x.key.startsWith(k + '_'));
    const others = entries.filter((x) => x.key !== k && !x.key.startsWith(k + '_'));
    if (f)
      others.splice(
        index < 0 ? others.length : index,
        0,
        ...draftFields(k, f).map((x) => {
          const prior = entries.find((p) => p.key === x.key);
          return prior && prior.label !== old?.label ? { ...x, label: prior.label } : x;
        }),
      );
    editor.fields = others;
  }
  for (const out of doc.outputs) {
    if (out.kind !== 'panel') continue;
    for (const w of out.widgets) {
      if (w.value === 'memory.' + k && w.type === 'number' && f?.type !== 'number') w.type = 'text';
      if (w.value === 'memory.' + k && w.label === old?.label && f) w.label = f.label;
      for (const c of w.columns ?? []) if (c.key === k && c.label === old?.label && f) c.label = f.label;
    }
    if (!f) out.widgets = out.widgets.filter((w) => w.value !== 'memory.' + k);
  }
  if (!old && f) {
    const detail = doc.outputs.find((o) => doc.panels?.detail?.ids.includes(o.id));
    if (detail && detail.widgets.length < 24)
      detail.widgets.push({
        type: f.type === 'number' ? 'number' : 'text',
        label: f.label,
        value: 'memory.' + k,
      });
  }
}
function editData(ctx, key) {
  const { show, source, doc, change } = ctx,
    fields = fieldMap(source),
    old = fields[key],
    custom = !old || Object.hasOwn(source.extra, key);
  let n = 1;
  while (Object.hasOwn(fields, 'field' + n) || doc.panels?.editor?.fields.some((f) => f.key === 'field' + n))
    n++;
  const k = key || 'field' + n;
  let f = structuredClone(old ?? { label: '', type: 'text', required: false, max: 320, write: 'both' });
  // Earlier yes/no fields store 'yes' and 'no' rather than JSON booleans.
  if (f.type === 'flag') f.type = 'choice';
  let choices = f.options ? Object.values(f.options).join('\n') : '';
  let props = f.properties?.join(', ') ?? 'city, country';
  const render = () =>
    show(old ? 'Edit ' + old.label : 'Add a field', (ui) => {
      const hasMax = ['text', 'date', 'list', 'object'].includes(f.type);
      const updateType = (t) => {
        f = { label: f.label, write: 'both', required: f.required, type: t, max: t === 'list' ? 120 : 320 };
        if (t === 'list') f.count = 8;
        if (t === 'object') f.properties = list(props);
        render();
      };
      const remove = () => {
        const bound =
          source.narrator?.parts.some((p) => p.field === k) ||
          Object.values(fields).some(
            (x) => computed(x) && [x.formula.a, x.formula.b, x.formula.refresh].includes(k),
          ) ||
          source.rules.some((r) => r.pick?.fields?.includes(k)) ||
          [...source.rules, ...source.collections].some(
            (r) =>
              conditionsFor(r).some((c) => c.field === k || c.other === k) ||
              actionsFor(r).some((a) => a.target === k || a.from === k || a.from === 'prior_' + k),
          );
        if (
          bound ||
          source.response.unique.includes(k) ||
          doc.outputs.some((o) =>
            o.widgets?.some(
              (w) =>
                w.columns?.some((c) => c.key === k) || (w.value === 'memory.' + k && o.widgets.length === 1),
            ),
          )
        )
          return warn(
            'Remove references in calculations, rules, collections, duplicate checks, narrator or panels first.',
          );
        close();
        change(() => {
          delete source.extra[k];
          shapeFields(doc, k, null, old);
        });
      };
      const save = () => {
        f.label = f.label.trim();
        if (
          !f.label ||
          Object.entries(fields).some(
            ([x, item]) => x !== k && item.label.toLowerCase() === f.label.toLowerCase(),
          )
        )
          return warn('Use a distinct field name.');
        if (f.type === 'choice') {
          f.options = optionsFor(choices, old?.type === 'choice' ? old.options : {});
          if (!f.options) return warn('Enter 2–32 distinct choices. The first is the default.');
          delete f.default;
        }
        if (f.type === 'object') {
          f.properties = list(props);
          if (
            !f.properties.length ||
            f.properties.length > 6 ||
            !f.properties.every(propertyName) ||
            new Set(f.properties).size !== f.properties.length
          )
            return warn(
              'Use 1–6 distinct property names such as city, country. Start with a lowercase letter. Use letters a–z, digits or underscores.',
            );
        }
        if (hasMax && (!Number.isInteger(f.max) || f.max < 1 || f.max > 3000))
          return warn('Choose a length from 1 to 3,000.');
        if (
          f.type === 'list' &&
          (!Number.isInteger(f.count) || f.count < 1 || f.count > 32 || f.count * f.max > 30000)
        )
          return warn('Choose 1–32 items and at most 30,000 characters in total.');
        if (f.type === 'number' && !Number.isSafeInteger(f.default ?? 0))
          return warn('Enter a whole number.');
        if (!allowed(f, 'update')) delete f.updateRequired;
        if (automatic(f)) delete f.default;
        const next = structuredClone(source);
        if (custom) next.extra[k] = f;
        else {
          const { type, options, ...settings } = f;
          next.schema[k] = settings;
        }
        const error = problems(next).find((x) => !x.startsWith('Complete'));
        if (error)
          return warn(
            error.includes('rule') || error.includes('collection')
              ? 'Change the rules and collections that use this field first.'
              : error,
          );
        close();
        change(() => {
          Object.assign(source, next);
          shapeFields(doc, k, f, old);
        });
      };
      return (
        '<div class="stack setup-form">' +
        ui.label(
          'Name',
          ui.input('Name', f.label, (v) => (f.label = v), { max: 64, placeholder: 'For example, Priority' }),
        ) +
        (custom
          ? ui.label('Type', ui.select('Type', kinds, f.type, updateType))
          : badge(typeName(f) + ' · Built in')) +
        (custom && f.type === 'choice'
          ? ui.label(
              'Choices · first is the default',
              ui.input('Choices', choices, (v) => (choices = v), {
                rows: 3,
                placeholder: 'Low, Medium, High',
              }),
            )
          : '') +
        (f.type === 'object'
          ? ui.label(
              'Property names · text values',
              ui.input('Property names', props, (v) => (props = v)),
            )
          : '') +
        ui.label(
          'Filled by',
          ui.select('Filled by', writeOptions(k, f.type), f.write, (v) => {
            f.write = v;
            if (!computed(f)) {
              delete f.formula;
              delete f.readable;
            } else {
              delete f.default;
              f.required = false;
            }
            render();
          }),
        ) +
        (computed(f) ? calculationControls(ui, fields, k, f, render) : '') +
        (!['pin', 'note', 'reminder'].includes(k) && !allowed(f, 'add') && !allowed(f, 'update')
          ? ui.toggle('Allow in narrator output', !!f.share, (v) => (f.share = v))
          : '') +
        (automatic(f) ? '<p>Copied when a record is created. Updates preserve the original value.</p>' : '') +
        (hasMax
          ? '<div class="two">' +
            number(
              ui,
              f.type === 'text' || f.type === 'date' ? 'Max characters' : 'Characters per item',
              f,
              'max',
            ) +
            (f.type === 'list' ? number(ui, 'Max items', f, 'count') : '') +
            '</div>'
          : '') +
        (f.type === 'date' && !computed(f)
          ? '<p>Story dates are stored as text. Rules compare times in HH:MM and do not infer calendar dates.</p>'
          : '') +
        (!computed(f) && !automatic(f) && !(custom && f.type === 'choice') && f.type !== 'object'
          ? ui.label(
              'Default value',
              valueControl(ui, f, 'Default value', defaultValue(f), (v) => (f.default = v), {
                defaultEditor: true,
              }),
            )
          : '') +
        (k === titleKey(source)
          ? '<p>Every record needs a title.</p>'
          : computed(f)
            ? ''
            : ui.toggle('Required on creation', f.required, (v) => (f.required = v))) +
        (allowed(f, 'update')
          ? ui.toggle('Required in every model update', !!f.updateRequired, (v) => (f.updateRequired = v))
          : '') +
        alert +
        '<div class="between">' +
        (old && custom ? ui.button('Remove field', remove, 'bad') : ui.button('Cancel', close)) +
        ui.button(old ? 'Save field' : 'Add field', save, 'solid') +
        '</div></div>'
      );
    });
  render();
}
function duplicates(ctx) {
  const { source, show, change } = ctx,
    cfg = source.response,
    keys = new Set(cfg.unique);
  show(
    'Duplicate checks',
    (ui) =>
      '<p>' +
      (source.free ? 'Reject' : 'For Open and Overdue records, reject') +
      ' a duplicate if all selected fields match. Text ignores case and repeated spaces. Clear every field to switch this off.</p><div class="stack">' +
      Object.entries(fieldMap(source))
        .filter(([, f]) => simple(f))
        .map(([k, f]) => ui.toggle(f.label, keys.has(k), (v) => (v ? keys.add(k) : keys.delete(k))))
        .join('') +
      ui.button(
        'Save checks',
        () => {
          close();
          change(() => (cfg.unique = [...keys]));
        },
        'solid',
      ) +
      '</div>',
  );
}
export function legacy(ctx) {
  if (!ctx.source) return '';
  return (
    '<div class="tint inset"><b>Earlier Studio format</b><p>Keep this file as it is or enable typed data and explicit add and update actions. This changes the response format and may require a memory transfer in your app.</p>' +
    ctx.button('Enable new tools', () => ctx.edit(() => upgradeDoc(ctx.doc, ctx.source)), 'outline') +
    '</div>'
  );
}
export function dataView(ctx) {
  const { source, button, guide, go } = ctx;
  if (source?.version !== 2) return legacy(ctx) + fieldsView(ctx);
  const fields = fieldMap(source),
    cfg = source.response;
  const group = (model) =>
    Object.entries(fields)
      .filter(([, f]) => (allowed(f, 'add') || allowed(f, 'update')) === model)
      .map(([k, f]) => {
        const def = caption(f, defaultValue(f));
        return (
          '<div class="schema-row"><div><b>' +
          h(f.label) +
          '</b> <code>' +
          h(k) +
          '</code></div>' +
          badge(typeName(f)) +
          button('Edit', () => editData(ctx, k), '', 'Edit ' + f.label) +
          '<p>' +
          h(computed(f) ? 'Calculated · ' + calculationLabel(fields, k, f) : origins[f.write]) +
          (computed(f) && f.readable ? ' · Model can read' : '') +
          (f.required ? ' · Required' : '') +
          (f.updateRequired ? ' · Required on update' : '') +
          '</p>' +
          '<p class="limits">' +
          h(
            f.options
              ? Object.values(f.options).join(' · ')
              : f.properties
                ? f.properties.join(' · ')
                : f.type === 'list'
                  ? f.count + ' items × ' + f.max + ' characters'
                  : ['text', 'date'].includes(f.type)
                    ? 'Up to ' + f.max + ' characters'
                    : '',
          ) +
          (!computed(f) && !automatic(f) ? ' · Default ' + h(def || 'empty') : '') +
          '</p></div>'
        );
      })
      .join('');
  return (
    '<div class="stack inset"><div class="between"><h3>Record fields</h3>' +
    button('How records work', guide) +
    (source.free ? button('Examples', ctx.library, 'outline') : '') +
    button('+ Add field', () => editData(ctx), 'solid') +
    '</div>' +
    (source.free && !Object.keys(source.extra).length
      ? '<div class="tint"><b>What should your agent remember?</b><p>Rename Title and add a field for each detail. Choose a number, a choice or a list. For a derived value, choose Calculation under Filled by. Then describe what the model should notice in Prompt &amp; Response.</p></div>'
      : '<p>A record holds one ' +
        (source.generic ? 'item' : 'promise') +
        '. Choose who fills each field and which values are required. On an update, omitted fields keep their values.</p>') +
    '<div class="tint"><div class="between"><b>Prevent duplicates</b>' +
    button('Edit checks', () => duplicates(ctx), 'outline') +
    '</div><p>' +
    h(cfg.unique.map((k) => fields[k].label).join(' + ') || 'Off') +
    '</p></div>' +
    '<small>From the model</small><div>' +
    group(true) +
    '</div><small>Calculations, scene and manual input</small><div>' +
    group(false) +
    '</div>' +
    '<p>The first accepted proposal gets the ID R1. A later proposal uses that ID to update the same record.</p>' +
    button('Next · Prompt & Response →', () => go('Prompt & Response'), 'outline') +
    '</div>'
  );
}
export function responseView(ctx) {
  const { source, doc, button, select, label, change, go } = ctx;
  const cfg = source.response,
    fields = fieldMap(source);
  const limits = (key, name, range) =>
    label(
      name,
      select(name, Object.fromEntries([...new Set([...range, cfg[key]])].map((n) => [n, n])), cfg[key], (v) =>
        change(() => (cfg[key] = Number(v))),
      ),
    );
  const action = (op, title, key) => {
    const enabled = cfg[key];
    const items = Object.entries(fields).filter(([, f]) => allowed(f, op));
    return (
      '<div class="contract-card stack"><div class="between"><b>' +
      title +
      '</b>' +
      ctx.toggle(enabled ? 'Enabled' : 'Disabled', enabled, (v) =>
        change(() => {
          cfg[key] = v;
          if (!cfg.create && !cfg.update) cfg[key === 'create' ? 'update' : 'create'] = true;
        }),
      ) +
      '</div>' +
      (enabled
        ? '<p>' +
          (op === 'add' ? 'The agent assigns the ID.' : 'Only IDs sent to the model can change.') +
          ' A matching quote is required.</p><div class="chips">' +
          items
            .map(([k, f]) =>
              button(
                f.label + ((op === 'add' ? f.required : f.updateRequired) ? ' *' : ''),
                () => editData(ctx, k),
                '',
                'Configure ' + f.label + ' for ' + op,
              ),
            )
            .join('') +
          '</div>' +
          '<details class="inspect"><summary>Example reply</summary><pre>' +
          h(pretty({ changes: [doc.memory.data.examples[op]] })) +
          '</pre></details>'
        : '') +
      '</div>'
    );
  };
  return (
    '<div class="between"><h3>Response</h3>' +
    button('Edit data →', () => go('Data')) +
    '</div>' +
    '<p>Choose what the model can return. Click a field to edit it. A star marks a required value.</p>' +
    action('add', 'Create a record', 'create') +
    action('update', 'Update a record', 'update') +
    '<div class="contract-card"><div class="between"><b>No changes</b>' +
    button('Open rules →', () => go('Rules')) +
    '</div><p>An empty list runs rules for “No changes proposed” and “Every reply”. Rejected replies leave memory untouched.</p></div>' +
    '<div class="two">' +
    limits('limit', 'Changes per reply', [1, 2, 3, 4]) +
    limits('capacity', 'Record limit', [25, 50, 100, 200, 300]) +
    '</div>' +
    label(
      'Records sent to the model',
      select(
        'Records sent to the model',
        { '': 'All unprotected records', ...choicesFor(source) },
        cfg.context,
        (v) => change(() => (cfg.context = v)),
      ),
    ) +
    label(
      'Evidence from the last two messages',
      select(
        'Evidence policy',
        {
          strict: 'Three or more words or the whole message',
          excerpt: 'Any matching excerpt',
          whole: 'Whole message',
        },
        cfg.quote,
        (v) => change(() => (cfg.quote = v)),
      ),
    ) +
    ctx.toggle('Include scene details in the model prompt', cfg.shareScene, (v) =>
      change(() => (cfg.shareScene = v)),
    ) +
    '<p>When off, rules and automatic fields can still read the scene locally. Date, time, day and location are omitted from the scene section.</p>' +
    ctx.toggle('Store original and latest quotes', cfg.evidence, (v) => change(() => (cfg.evidence = v))) +
    '<p>Protected records stay out of the model input. A rejected change cancels that reply’s entire batch.</p>' +
    '<details class="inspect"><summary>Generated response instructions</summary><pre>' +
    h(doc.memory.data.instructions) +
    '</pre></details>'
  );
}
