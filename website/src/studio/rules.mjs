// SPDX-License-Identifier: Apache-2.0
import { $, escape as h, mapNames, shift } from './ui.mjs';
import { blankRow, bools, events, fieldMap, formField, one, operations, template, testRules } from './recipe.mjs';

const scenes = [
  ['Promise', 'Ada', '“I will bring the key at dawn.”', 'open', 'ahead'],
  ['Dawn', 'Lea', '“It’s past dawn. Ada still hasn’t brought the key.”', 'open', 'passed'],
  ['Returned', 'Narrator', 'Ada handed over the key.', 'kept', 'passed'],
];
export function samples() {
  return scenes.map(([, , , status, deadline]) => ({
    task: 'Bring back the brass key',
    who: 'Ada',
    to: 'Lea',
    due: 'at dawn',
    status,
    deadline,
  }));
}
const caption = (f, v) => f.options?.[v] ?? v;
const labels = (fields) => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.label]));
const first = (f) => (f.options ? Object.keys(f.options)[0] : '');
const phrases = { passed: 'has passed', ahead: 'is still ahead', unknown: 'is unknown' };
function words(fields, c) {
  const f = fields[c.field];
  if (c.field === 'deadline' && c.op === 'is') return 'Deadline ' + phrases[c.value];
  return f.label + ' ' + operations[c.op] + (c.op === 'empty' ? '' : ' ' + (caption(f, c.value) || '…'));
}
export function summary(source, index) {
  const r = source.rules[index];
  if (!r) return '';
  const fields = fieldMap(source),
    target = fields[r.target];
  const condition = r.conditions.map((c) => words(fields, c)).join(r.mode === 'all' ? ' and ' : ' or ');
  return (
    (r.enabled ? '' : 'Paused. ') +
    events[r.when] +
    ' · If ' +
    condition +
    ', set ' +
    target.label +
    ' to ' +
    (caption(target, r.value) || '…') +
    '.'
  );
}
function newField(ctx) {
  const { show, source, doc, change } = ctx;
  show('Add a memory field', (ui) => {
    let text = '',
      type = 'text';
    return (
      '<p>New fields are available to the model, rules and record editor.</p>' +
      ui.label(
        'Name',
        ui.input('Name', '', (v) => (text = v.trim()), { max: 64, placeholder: 'For example, Urgent' }),
      ) +
      ui.label(
        'Type',
        ui.select('Type', { text: 'Short text', flag: 'Yes or no' }, type, (v) => (type = v)),
      ) +
      '<p class="bad" id="field-error"></p>' +
      ui.button(
        'Add field',
        () => {
          const fields = fieldMap(source),
            editor = doc.panels?.editor;
          const keys = Object.keys(fields);
          if (!text || keys.some((k) => fields[k].label.toLowerCase() === text.toLowerCase())) {
            $('field-error').textContent = 'Enter a distinct field name.';
            return;
          }
          if (Object.keys(source.extra).length >= 12 || editor?.fields.length >= 24) {
            $('field-error').textContent = 'The field limit has been reached.';
            return;
          }
          let i = 1;
          while (keys.includes('field' + i) || editor?.fields.some((f) => f.key === 'field' + i)) i++;
          if (i > 99) return;
          const key = 'field' + i;
          $('studio-modal').close();
          change(() => {
            const f = { type, label: text, ...(type === 'flag' ? { options: bools } : {}) };
            source.extra[key] = f;
            editor?.fields.push(formField(key, f));
            const detail = doc.outputs.find((o) => doc.panels?.detail?.ids.includes(o.id));
            if (detail && detail.widgets.length < 24)
              detail.widgets.push({ type: 'text', value: 'memory.' + key, label: text });
          });
        },
        'solid',
      )
    );
  });
}
function editSample(ctx) {
  const { source, state, show, preview } = ctx;
  const fields = fieldMap(source),
    values = { ...blankRow(source), ...state.rows[state.turn] };
  show('Test data · ' + scenes[state.turn][0], (ui) => {
    return (
      '<p>Values before the rules run. Sample records stay out of exported files.</p><div class="two">' +
      Object.entries(fields)
        .map(([k, f]) =>
          ui.label(
            f.label,
            f.options
              ? ui.select(f.label, f.options, values[k], (v) => (values[k] = v))
              : ui.input(f.label, values[k], (v) => (values[k] = v), { max: 320 }),
          ),
        )
        .join('') +
      '</div><div class="between">' +
      ui.button('Restore example', () => {
        state.rows[state.turn] = samples()[state.turn];
        $('studio-modal').close();
        preview();
      }) +
      ui.button(
        'Test values',
        () => {
          state.rows[state.turn] = values;
          $('studio-modal').close();
          preview();
        },
        'solid',
      ) +
      '</div>'
    );
  });
}
function addRule(ctx) {
  const { source, state, show, change } = ctx;
  show('New rule', (ui) => {
    if (source.rules.length >= 24) return '<p>Up to 24 rules fit in a visual agent.</p>';
    return (
      '<p>Choose a starting point. Rules run in order, from top to bottom.</p>' +
      Object.entries({
        blank: 'Start from scratch',
        late: 'Mark late promises',
        remind: 'Show a narrator reminder',
        protect: 'Protect kept promises',
      })
        .map(([k, label]) =>
          ui.button(
            label,
            () => {
              $('studio-modal').close();
              change(() => {
                const item = template(k);
                let n = 2;
                const base = item.title;
                while (source.rules.some((x) => x.title === item.title)) item.title = base + ' ' + n++;
                state.index = source.rules.push(item) - 1;
              });
            },
            'choice',
          ),
        )
        .join('')
    );
  });
}
export function rules(ctx) {
  const { source, state, button, select, input, toggle, show, change, draw } = ctx;
  const fields = fieldMap(source),
    names = labels(fields),
    choices = source.rules;
  state.index = Math.min(state.index, Math.max(choices.length - 1, 0));
  const r = choices[state.index];
  const fieldsButton = button(
    'Fields',
    () =>
      show(
        'Memory fields',
        (ui) =>
          '<div class="field-list">' +
          Object.entries(fields)
            .map(
              ([k, f]) =>
                '<div class="between"><b>' +
                h(f.label) +
                '</b><span>' +
                h(f.options ? 'Choice' : 'Text') +
                ' · ' +
                h(k) +
                '</span></div>',
            )
            .join('') +
          '</div>' +
          ui.button('+ Add field', () => newField(ctx), 'solid'),
      ),
    'outline',
  );
  function manage() {
    show('Edit rule', (u) => {
      let text = r.title;
      return (
        u.label(
          'Name',
          u.input('Name', text, (v) => (text = v.trim()), { max: 80 }),
        ) +
        '<div class="between">' +
        u.button(
          'Delete rule',
          () => {
            $('studio-modal').close();
            change(() => choices.splice(state.index, 1));
          },
          'bad',
        ) +
        u.button(
          'Save name',
          () => {
            if (!text) return;
            $('studio-modal').close();
            change(() => (r.title = text));
          },
          'solid',
        ) +
        '</div>'
      );
    });
  }
  const toolbar =
    '<div class="rule-tools">' +
    (r
      ? select(
          'Rule',
          choices.map((x) => x.title),
          state.index,
          (v) => {
            state.index = Number(v);
            draw();
          },
          'rule-picker',
        ) + button('✎', manage, 'cross', 'Edit rule')
      : '') +
    button('+ New rule', () => addRule(ctx)) +
    '<span class="space"></span>' +
    fieldsButton +
    (r ? toggle(r.enabled ? 'On' : 'Off', r.enabled, (v) => change(() => (r.enabled = v))) : '') +
    '</div>';
  const more = button('Advanced · Memory expressions', () => {
    state.advanced = true;
    draw();
  });
  if (!r)
    return (
      toolbar +
      '<div class="stack inset"><h3>What should the agent remember?</h3><p>Start with a record, then add a rule. The agent can update a field, protect the record or pass a reminder to the narrator.</p>' +
      button('Create first rule', () => addRule(ctx), 'solid') +
      more +
      '</div>'
    );
  function value(f, obj, name) {
    return f.options
      ? select(name, f.options, obj.value, (v) => change(() => (obj.value = v)))
      : input(name, obj.value, (v) => change(() => (obj.value = v), true), {
          max: 320,
          placeholder: 'Enter a value',
        });
  }
  const conditions = r.conditions
    .map((c, i) => {
      const f = fields[c.field],
        prefix = 'Condition ' + (i + 1) + ' ';
      const ops = f.options ? { is: 'is', not: 'is not' } : operations;
      return (
        '<div class="rule-row">' +
        select(prefix + 'field', names, c.field, (v) =>
          change(() => (r.conditions[i] = one(v, first(fields[v])))),
        ) +
        (c.field === 'deadline' && c.op === 'is'
          ? select(prefix + 'deadline', phrases, c.value, (v) => change(() => (c.value = v)))
          : select(prefix + 'comparison', ops, c.op, (v) => change(() => (c.op = v))) +
            (c.op === 'empty' ? '' : value(f, c, prefix + 'value'))) +
        (r.conditions.length > 1
          ? button('×', () => change(() => r.conditions.splice(i, 1)), 'cross', 'Remove condition ' + (i + 1))
          : '') +
        '</div>'
      );
    })
    .join('');
  const targets = {
    ...names,
    status: 'Set status to',
    reminder: 'Show reminder',
    pin: 'Protect record',
    note: 'Set note',
  };
  delete targets.task;
  const move = (delta) =>
    change(() => {
      shift(choices, state.index, delta);
      state.index += delta;
    });
  return (
    toolbar +
    '<div class="inset stack"><div class="tint" id="sentence">' +
    h(summary(source, state.index)) +
    '</div>' +
    '<div class="flow"><div class="flow-step"><i>◷</i><div class="rule-row"><small>When</small>' +
    select('When', events, r.when, (v) => change(() => (r.when = v))) +
    '</div></div>' +
    '<div class="flow-step"><i>?</i><div class="rule-row"><small>If</small>' +
    select('Match conditions', { all: 'All', any: 'Any' }, r.mode, (v) => change(() => (r.mode = v))) +
    ' of these are true</div>' +
    conditions +
    (r.conditions.length < 12
      ? button('+ Add condition', () =>
          change(() => {
            const key =
              ['deadline', 'status', 'pin', ...Object.keys(fields)].find(
                (k) => !r.conditions.some((c) => c.field === k),
              ) || 'status';
            r.conditions.push(one(key, first(fields[key])));
          }),
        )
      : '') +
    '</div>' +
    '<div class="flow-step"><i>→</i><small>Then</small><div class="rule-row">' +
    select('Action', targets, r.target, (v) =>
      change(() => {
        r.target = v;
        r.value = v === 'pin' ? 'yes' : first(fields[v]);
      }),
    ) +
    value(fields[r.target], r, 'New value') +
    '</div></div></div>' +
    (choices.length > 1
      ? '<div class="between"><span>Rule ' +
        (state.index + 1) +
        ' of ' +
        choices.length +
        '</span><div>' +
        (state.index ? button('Move earlier', () => move(-1)) : '') +
        (state.index < choices.length - 1 ? button('Move later', () => move(1)) : '') +
        '</div></div>'
      : '') +
    '<p>Rules run on changes reported by the model. Protected records skip later agent updates. Reminders go to the narrator until the next update.</p>' +
    '<div class="between">' +
    more +
    button(
      'Test all 3 turns',
      () => {
        state.all = true;
        ctx.preview();
        $('preview').scrollIntoView();
      },
      'small-screen outline',
    ) +
    '</div></div>'
  );
}
export function timeline(ctx) {
  const { button, state, preview } = ctx;
  const go = (n) => {
    state.turn = n;
    preview();
  };
  const s = scenes[state.turn];
  return (
    '<div class="timeline">' +
    button('‹', () => go(Math.max(0, state.turn - 1)), 'arrow', 'Previous turn') +
    button('›', () => go(Math.min(2, state.turn + 1)), 'arrow', 'Next turn') +
    scenes.map(([name], i) => button(name, () => go(i), 'beat' + (i === state.turn ? ' selected' : ''))).join('') +
    '</div>' +
    '<div class="paper"><div class="line"><b>' +
    h(s[1][0]) +
    '</b><div><strong>' +
    h(s[1]) +
    '</strong><p>' +
    h(s[2]) +
    '</p></div></div>'
  );
}
export function results(ctx) {
  return ctx.state.rows.map((row, i) => {
    const input = { ...blankRow(ctx.source), ...row };
    const trace = testRules(ctx.source, input, i === 0 ? 'add' : 'update');
    return { input, trace, row: trace.at(-1)?.after ?? input };
  });
}
export function rulePreview(ctx) {
  const { source, state, preview, button, change } = ctx,
    fields = fieldMap(source);
  const r = source.rules[state.index],
    i = state.turn,
    head = timeline(ctx);
  const tests = results(ctx);
  if (!r) return head + '<p>Choose New rule to see the effect on this record.</p></div>';
  const tr = tests[i].trace[state.index],
    f = fields[r.target];
  const diff = (t) => {
    const a = caption(f, t.before[r.target]) || 'Empty',
      b = caption(f, t.after[r.target]) || 'Empty';
    return a === b ? a + ' · Unchanged' : a + ' → ' + b;
  };
  const issue = tests.findIndex(
    (t) => ['kept', 'broken', 'released'].includes(t.input.status) && ['open', 'overdue'].includes(t.row.status),
  );
  const fix =
    issue >= 0 &&
    r.target === 'status' &&
    r.mode === 'any' &&
    tests[issue].trace[state.index].checks.includes(false) &&
    !tests[issue].trace[state.index].skip;
  const notice =
    issue >= 0
      ? '<div class="warning">Check “' +
        scenes[issue][0] +
        '”. These rules reopen a resolved record.' +
        (fix ? button('Require all conditions', () => change(() => (r.mode = 'all'))) : '') +
        '</div>'
      : '';
  return (
    head +
    '<div class="between"><h3>Rule preview</h3>' +
    button(
      state.all ? 'Show this turn' : 'Test all 3 turns',
      () => {
        state.all = !state.all;
        preview();
      },
      'outline',
    ) +
    '</div>' +
    '<div class="result" aria-live="polite"><div class="between"><strong>' +
    h(tr.before.task) +
    '</strong><div><small>' +
    h(f.label) +
    '</small><div class="delta">' +
    h(diff(tr)) +
    '</div></div></div>' +
    '<div class="between"><small>Conditions</small>' +
    button('Edit sample', () => editSample(ctx)) +
    '</div>' +
    r.conditions
      .map(
        (c, j) =>
          '<div class="test-line"><b>' +
          (tr.checks[j] ? '✓' : '–') +
          '</b>' +
          h(words(fields, c)) +
          (tr.checks[j]
            ? ''
            : '<span>Actual · ' + h(caption(fields[c.field], tr.before[c.field]) || 'Empty') + '</span>') +
          '</div>',
      )
      .join('') +
    '<p>' +
    h(tr.skip || (r.mode === 'all' ? 'All conditions match.' : 'At least one condition matches.')) +
    '</p></div>' +
    notice +
    (state.all
      ? '<div class="outcomes"><small>Selected rule · three samples</small>' +
        tests
          .map((t, j) =>
            button(
              scenes[j][0] + ' · ' + diff(t.trace[state.index]),
              () => {
                state.turn = j;
                preview();
              },
              j === i ? 'current' : '',
            ),
          )
          .join('') +
        '</div>'
      : '') +
    '</div>'
  );
}
