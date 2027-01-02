// SPDX-License-Identifier: Apache-2.0
import { triggers, computed, noRight, scanning, historical } from './calculations.mjs';
import { searchControls } from './builder-ui.mjs';
import { $, escape as h, shift } from './ui.mjs';
import { events, fieldMap, one, operations, template } from './recipe.mjs';
import { conditionsFor, choicesFor, extraInputs, actionsFor, simple, titleKey } from './data.mjs';
import { conditionRows, subgroups, otherActions, actionInput, initial } from './collections.mjs';
import { caption } from './fields.mjs';

const labels = (fields) => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.label]));
const first = (f) => (f.options ? Object.keys(f.options)[0] : '');
const phrases = { passed: 'has passed', ahead: 'is still ahead', unknown: 'is unknown' };
export function words(fields, c) {
  const f = fields[c.field];
  if (c.other) return f.label + ' ' + operations[c.op] + ' ' + fields[c.other].label;
  if (c.field === 'deadline' && c.op === 'is') return 'Deadline ' + phrases[c.value];
  return f.label + ' ' + operations[c.op] + (noRight(c) ? '' : ' ' + (caption(f, c.value) || '…'));
}
export function summary(source, index) {
  const r = source.rules[index];
  if (!r) return '';
  const fields = { ...fieldMap(source), ...extraInputs };
  const phrase = (g) =>
    [
      ...g.conditions.map((c) => words(fields, c)),
      ...(g.groups ?? []).map((child) => '(' + phrase(child) + ')'),
    ].join(g.mode === 'all' ? ' and ' : ' or ');
  const scope = scanning(r) && r.scope ? ' in ' + choicesFor(source)[r.scope] : '';
  const short = !r.always && r.groups?.length && phrase(r).length > 210;
  const effect = actionsFor(r)
    .map(
      (a) =>
        (a.add ? 'change ' : 'set ') +
        fields[a.target].label +
        (a.add ? ' by ' : ' to ') +
        (a.from
          ? a.from.startsWith('prior_')
            ? 'previous ' + fields[a.from.slice(6)].label
            : fields[a.from].label
          : fields[a.target].type === 'text'
            ? '“' + (a.value || '…') + '”'
            : caption(fields[a.target], a.value) || '…'),
    )
    .join(' and ');
  const test = short
    ? phrase({ ...r, groups: [] }) +
      ' ' +
      (r.mode === 'all' ? 'and' : 'or') +
      ' ' +
      r.groups.length +
      ' condition group' +
      (r.groups.length === 1 ? '' : 's')
    : phrase(r);
  return (
    (r.enabled ? '' : 'Paused. ') +
    (triggers[r.when] ?? events[r.when]) +
    (r.pick?.mode === 'best' ? ' · best word match' : r.pick ? ' · single match' : '') +
    scope +
    (r.always ? ' · ' : ' · If ' + test + ', ') +
    effect.replace(/[.]+$/, '') +
    '.'
  );
}
function addRule(ctx) {
  const { source, state, show, change } = ctx;
  show('New rule', (ui) => {
    if (source.rules.length >= 24) return '<p>Up to 24 rules fit in a visual agent.</p>';
    return (
      '<p>Choose a starting point. Rules run in order, from top to bottom.</p>' +
      Object.entries(
        source.free
          ? {
              blank: 'Start from scratch',
              mention: 'When a player mentions a record',
              clock: 'When the scene reaches a time',
            }
          : {
              blank: 'Start from scratch',
              late: 'Mark late promises',
              remind: 'Show a narrator reminder',
              protect: 'Protect kept promises',
            },
      )
        .map(([k, label]) =>
          ui.button(
            label,
            () => {
              $('studio-modal').close();
              change(() => {
                const item = template(source.free ? 'blank' : k);
                if (source.free) {
                  const fields = fieldMap(source);
                  item.conditions = [{ field: 'title', op: 'contains', value: '' }];
                  if (k === 'mention')
                    Object.assign(item, {
                      title: 'Match the player’s words',
                      when: 'idle',
                      conditions: [{ field: 'player_line', op: 'contains', value: '', other: 'title' }],
                    });
                  if (k === 'clock')
                    Object.assign(item, {
                      title: 'Check the scene clock',
                      when: 'idle',
                      conditions: [{ field: 'scene_clock', op: 'after', value: '12:00' }],
                    });
                  item.target =
                    Object.keys(fields).find(
                      (k) => !['title', 'pin'].includes(k) && !computed(fields[k]) && simple(fields[k]),
                    ) ?? 'pin';
                  item.value = item.target === 'pin' ? 'yes' : initial(fields[item.target]);
                }
                let n = 2;
                const base = item.title;
                while (source.rules.some((x) => x.title === item.title)) item.title = base + ' ' + n++;
                state.index = source.rules.push(item) - 1;
                state.example = 0;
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
  const fieldsButton = button('How records work', () => ctx.guide(), 'outline');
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
            state.example = 0;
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
      '<div class="stack inset"><h3>What should the agent remember?</h3><p>Set up a record in Data. In Prompt &amp; Response, tell the model what to notice. Then choose when a rule should run.</p>' +
      button('Set up record fields', () => ctx.go('Data'), 'outline') +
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
  const modern = source.version === 2;
  const conditions = modern
    ? conditionRows(ctx, r) + subgroups(ctx, r)
    : r.conditions
        .map((c, i) => {
          const f = fields[c.field],
            prefix = 'Condition ' + (i + 1) + ' ';
          const ops = f.options
            ? { is: 'is', not: 'is not' }
            : { is: 'is', not: 'is not', contains: 'contains', empty: 'is empty' };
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
              ? button(
                  '×',
                  () => change(() => r.conditions.splice(i, 1)),
                  'cross',
                  'Remove condition ' + (i + 1),
                )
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
  delete targets[titleKey(source)];
  for (const key of Object.keys(targets))
    if (
      !fields[key] ||
      computed(fields[key]) ||
      !simple(fields[key]) ||
      r.actions?.some((a) => a.target === key)
    )
      delete targets[key];
  const choicesWhen = modern
    ? {
        ...events,
        ...triggers,
        change: 'Model · create or update',
        add: 'Model · create',
        update: 'Model · update',
      }
    : { ...events };
  if (!modern) delete choicesWhen.idle;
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
    select('When', choicesWhen, r.when, (v) => {
      const reset =
        scanning({ when: v }) &&
        (conditionsFor(r).some(historical) || actionsFor(r).some((a) => a.from?.startsWith('prior_')));
      if (
        reset &&
        !confirm(
          'This event searches unchanged records. Reset comparisons and actions that need a previous value?',
        )
      )
        return draw();
      change(() => {
        r.when = v;
        if (!scanning(r)) {
          delete r.scope;
          delete r.pick;
        } else {
          for (const g of [r, ...(r.groups ?? [])])
            for (const c of g.conditions)
              if (historical(c)) {
                c.op = 'is';
                c.value = initial(fields[c.field]);
              }
          for (const a of actionsFor(r))
            if (a.from?.startsWith('prior_')) {
              delete a.from;
              a.value = initial(fields[a.target]);
            }
        }
      });
    }) +
    (scanning(r)
      ? select(
          'Check records',
          { '': 'All unprotected records', ...choicesFor(source) },
          r.scope ?? '',
          (v) => change(() => (r.scope = v)),
        )
      : '') +
    '</div>' +
    (scanning(r) ? searchControls(ctx, r, fields) : '') +
    '</div>' +
    '<div class="flow-step"><i>?</i><div class="rule-row"><small>If</small>' +
    select(
      'Match conditions',
      { all: 'All', any: 'Any', ...(modern ? { always: 'No conditions' } : {}) },
      r.always ? 'always' : r.mode,
      (v) =>
        change(() => {
          if (v === 'always') r.always = true;
          else {
            delete r.always;
            r.mode = v;
          }
        }),
    ) +
    (r.always ? ' · Apply on this event</div>' : ' of these are true</div>' + conditions) +
    (!modern && r.conditions.length < 12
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
        delete r.add;
        delete r.from;
        r.value = v === 'pin' ? 'yes' : initial(fields[v]);
      }),
    ) +
    (modern ? actionInput(ctx, fields, r, 'New value') : value(fields[r.target], r, 'New value')) +
    '</div>' +
    (modern ? otherActions(ctx, r) : '') +
    '</div></div>' +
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
    (scanning(r)
      ? '<p>Checks unprotected records ' +
        (r.when === 'idle'
          ? 'when the model proposes no changes.'
          : 'that the model did not change this turn.') +
        ' Selection uses the saved records before rules run.</p>'
      : Object.hasOwn(triggers, r.when)
        ? '<p>Manual saves use the editor and current scene. No dialogue or model call is needed.</p>'
        : '<p>Rules run in order after the model proposes a change. Protected records stay unchanged.</p>') +
    '<div class="between">' +
    more +
    button(
      'Open preview',
      () => {
        state.mode = 'dialogue';
        ctx.preview();
        $('preview').closest('.stage').scrollIntoView();
      },
      'small-screen outline',
    ) +
    '</div></div>'
  );
}
