// SPDX-License-Identifier: Apache-2.0
import { displayValue } from './data.mjs';
import { $, escape as h } from './ui.mjs';
import { bools, blankRow, fieldMap, formField, modelField, problems, validOptions } from './recipe.mjs';

export const types = { text: 'Short text', flag: 'Yes or no', choice: 'Choice' };
const typeOf = (k, f) => f.type || (k === 'pin' ? 'flag' : f.options ? 'choice' : 'text');
const notes = {
  task: 'Required on creation. A short name for the record.',
  who: 'Who made the commitment.',
  to: 'Who is waiting for it.',
  due: 'The deadline as stated in the dialogue.',
  deadline: 'Has the deadline passed? The model needs evidence in the story.',
  status: 'The model can report an outcome. Rules can change it.',
  pin: 'Protect this record from later model updates.',
  note: 'Private note for the person reading the record.',
  reminder: 'Sent to the narrator until this record changes again.',
};
export const caption = (f, v) => (Object.hasOwn(f?.options ?? {}, v) ? f.options[v] : displayValue(v));

export function optionsFor(text, previous = {}) {
  const labels = text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (new Set(labels.map((x) => x.toLowerCase())).size !== labels.length) return null;
  const used = new Set(Object.keys(previous));
  const entries = labels.map((v, i) => {
    let key = Object.keys(previous).find((k) => previous[k] === v);
    if (!key) {
      const simple = v.toLowerCase().replace(/\s+/g, '_');
      key =
        /^[a-z][a-z0-9_]{0,31}$/.test(simple) &&
        !used.has(simple) &&
        ![
          'constructor',
          'prototype',
          'password',
          'api_key',
          'apikey',
          'secret_key',
          'access_token',
          'proxy',
          'proxy_password',
          'reverse_proxy',
          'endpoint',
          'custom_url',
          'api_url',
          'base_url',
        ].includes(simple)
          ? simple
          : 'option_' + (i + 1);
      while (used.has(key)) key += '_';
    }
    used.add(key);
    return [key, v];
  });
  const options = Object.fromEntries(entries);
  return validOptions(options) ? options : null;
}
export function editField(ctx, key) {
  const { show, source, doc, change } = ctx,
    old = source.extra[key];
  show(old ? 'Edit field' : 'Add a memory field', (ui) => {
    let text = old?.label ?? '',
      type = old?.type ?? 'text',
      choices = old?.type === 'choice' ? Object.values(old.options).join('\n') : '';
    const save = () => {
      const fields = fieldMap(source),
        editor = doc.panels?.editor;
      const fail = (msg) => {
        $('field-error').textContent = msg;
      };
      if (
        !text ||
        Object.keys(fields).some((k) => k !== key && fields[k].label.toLowerCase() === text.toLowerCase())
      )
        return fail('Enter a distinct field name.');
      if (!old && (Object.keys(source.extra).length >= 12 || editor?.fields.length >= 24))
        return fail('The field limit has been reached.');
      let n = 1;
      while (Object.hasOwn(fields, 'field' + n) || editor?.fields.some((f) => f.key === 'field' + n)) n++;
      const k = key || 'field' + n;
      const options =
        type === 'flag'
          ? bools
          : type === 'choice'
            ? optionsFor(choices, old?.type === 'choice' ? old.options : {})
            : null;
      if (type === 'choice' && !options) return fail('Enter 2–32 distinct choices of up to 64 characters each.');
      const f = { type, label: text, ...(options && { options }) };
      if (problems({ ...source, extra: { ...source.extra, [k]: f } }).some((m) => !m.startsWith('Complete')))
        return fail('A rule uses this field. Change its condition or action first.');
      $('studio-modal').close();
      change(() => {
        source.extra[k] = f;
        if (old) {
          const index = editor?.fields.findIndex((x) => x.key === k);
          if (index >= 0) {
            const prior = editor.fields[index];
            editor.fields[index] = {
              ...formField(k, f),
              ...(prior.help && { help: prior.help }),
              ...(prior.label !== old.label && { label: prior.label }),
            };
          }
          for (const out of doc.outputs)
            for (const w of out.widgets ?? []) {
              if (w.value === 'memory.' + k && w.label === old.label) w.label = text;
              for (const c of w.columns ?? []) if (c.key === k && c.label === old.label) c.label = text;
            }
        } else {
          editor?.fields.push(formField(k, f));
          const detail = doc.outputs.find((o) => doc.panels?.detail?.ids.includes(o.id));
          if (detail && detail.widgets.length < 24)
            detail.widgets.push({ type: 'text', value: 'memory.' + k, label: text });
        }
      });
    };
    return (
      '<p>Studio adds the field to the model instructions, rules and record editor.</p>' +
      ui.label(
        'Name',
        ui.input('Name', text, (v) => (text = v.trim()), { max: 64, placeholder: 'For example, Urgent' }),
      ) +
      ui.label(
        'Type',
        ui.select('Type', types, type, (v) => {
          type = v;
          $('field-options').hidden = type !== 'choice';
        }),
      ) +
      '<div id="field-options" ' +
      (type === 'choice' ? '' : 'hidden') +
      '>' +
      ui.label(
        'Choices · first is the default',
        ui.input('Choices', choices, (v) => (choices = v), { rows: 4, placeholder: 'Low, Medium, High' }),
      ) +
      '</div>' +
      '<p class="bad" role="alert" id="field-error"></p>' +
      ui.button(old ? 'Save field' : 'Add field', save, 'solid')
    );
  });
}

export function fieldsView(ctx) {
  const { doc, source, button, go, guide } = ctx;
  if (!source) {
    const list = doc.panels?.editor?.fields ?? [];
    return (
      '<div class="stack inset"><h3>Record editor fields</h3><p>This agent uses custom memory functions. Its form shows the editable fields. Other values can be computed by the agent.</p>' +
      list
        .map((f) => {
          const choices = typeof f.options === 'string' ? doc.memory?.data?.[f.options] : f.options;
          return (
            '<div class="schema-row"><b>' +
            h(f.label) +
            '</b><code>' +
            h(f.key) +
            '</code><span>' +
            h(f.type) +
            '</span><p>' +
            h(Object.values(choices ?? {}).join(' · ')) +
            '</p></div>'
          );
        })
        .join('') +
      button('Open Memory', () => go('Rules'), 'outline') +
      '</div>'
    );
  }
  const defaults = blankRow(source),
    fields = fieldMap(source);
  const group = (model) =>
    Object.entries(fields)
      .filter(([k]) => modelField(k) === model)
      .map(([k, f]) => {
        const help =
          source.generic && ['who', 'task', 'to'].includes(k)
            ? k === 'task'
              ? 'Required on creation.'
              : ''
            : notes[k];
        const def = caption(f, defaults[k]) || 'Empty';
        return (
          '<div class="schema-row"><div><b>' +
          h(f.label) +
          '</b> <code>' +
          h(k) +
          '</code></div>' +
          '<span class="datatype">' +
          h(types[typeOf(k, f)]) +
          '</span>' +
          (source.extra[k] ? button('Edit', () => editField(ctx, k), '', 'Edit ' + f.label) : '') +
          (help ? '<p>' + h(help) + '</p>' : '') +
          '<p class="limits">' +
          (f.options ? h(Object.values(f.options).join(' · ')) + '<br>' : 'Up to 320 characters · ') +
          (k === 'task' ? 'Required' : 'Default · ' + h(def)) +
          '</p></div>'
        );
      })
      .join('');
  return (
    '<div class="stack inset"><div class="between"><h3>Record fields</h3><div class="inline">' +
    button('How records work', guide) +
    button('+ Add field', () => editField(ctx), 'solid') +
    '</div></div>' +
    '<p>Each record is one ' +
    (source.generic ? 'item' : 'promise') +
    '. These fields tell the model what to extract. On an update, any field the model leaves out keeps its previous value.</p>' +
    '<div class="tint"><b>How updates find a record</b><p>Leave <code>id</code> out to create a record. The agent assigns a text ID like R1. Return that ID to update it. Every change needs a <code>quote</code> from the latest exchange as evidence.</p></div>' +
    '<small>From the model</small><div>' +
    group(true) +
    '</div>' +
    '<small>Set by rules or by you</small><div>' +
    group(false) +
    '</div>' +
    '<p>The built-in types are fixed. Use + Add field for your own text, yes/no or choice fields. In Panels, use a field as a table column or a detail.</p>' +
    button('Next · Memory rules →', () => go('Rules'), 'outline') +
    '</div>'
  );
}
