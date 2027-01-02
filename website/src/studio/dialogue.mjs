// SPDX-License-Identifier: Apache-2.0
import { $, escape as h, shift } from './ui.mjs';
import { blankRow, fieldMap, modelField, statuses } from './recipe.mjs';
import { computed } from './calculations.mjs';
import { allowed, valueOK, titleKey, simple } from './data.mjs';
import { valueControl } from './data-ui.mjs';
import { caption } from './fields.mjs';
import { eventFor, keyStory, replay } from './simulation.mjs';

export const historySize = (doc) => doc.inputs?.find((i) => i.from === 'history')?.last;
export const stepsFor = (ctx) => replay(ctx.source, ctx.state.turns, historySize(ctx.doc));
export const turnName = (turn, i) => turn.label || 'Turn ' + (i + 1);
export function createScenario(blank = false) {
  return {
    turns: blank ? [] : keyStory(),
    turn: 0,
    story: blank ? 'My dialogue' : 'The locked carriage',
    example: 0,
    all: false,
    mode: 'dialogue',
    past: [],
    future: [],
    record: null,
  };
}
function snapshot(s) {
  return { turns: structuredClone(s.turns), story: s.story, turn: s.turn };
}
function update(ctx, fn) {
  const s = ctx.state;
  s.past.push(snapshot(s));
  if (s.past.length > 30) s.past.shift();
  s.future = [];
  fn();
  s.turn = Math.min(Math.max(0, s.turn), Math.max(0, s.turns.length - 1));
  s.record = null;
  s.mode = 'dialogue';
  $('studio-modal').close();
  ctx.preview();
}
function travel(ctx, from, to) {
  const s = ctx.state;
  to.push(snapshot(s));
  Object.assign(s, from.pop());
  s.record = null;
  $('studio-modal').close();
  ctx.preview();
}
function editTurn(ctx, index) {
  const { state: s, show, source } = ctx;
  const previous = stepsFor(ctx).slice(0, index);
  const fields = fieldMap(source),
    defaults = blankRow(source);
  const original = s.turns[index];
  const modern = source.version === 2;
  const targets = {
    ...(!modern || source.response.create ? { new: 'Create a record' } : {}),
    none: 'No changes',
  };
  const manualTargets = { new: 'Create by hand' };
  const existing = new Map();
  for (const step of previous) {
    if (step.event !== 'add' || !step.row) continue;
    const row = previous.at(-1).rows.find((r) => r.id === step.id);
    if (!row) continue;
    existing.set(step.turn.key, row);
    manualTargets[step.turn.key] = 'Edit ' + row.id + ' · ' + row[titleKey(source)];
    if (modern && (!source.response.update || [true, 'yes'].includes(row.pin))) continue;
    targets[step.turn.key] = 'Update ' + row.id + ' · ' + row[titleKey(source)];
  }
  const draft = original
    ? structuredClone(original)
    : { key: crypto.randomUUID(), speaker: '', text: '', target: Object.keys(targets)[0], values: {} };
  const currentTargets = () => (draft.manual ? manualTargets : targets);
  if (!Object.hasOwn(currentTargets(), draft.target))
    currentTargets()[draft.target] = 'Unavailable record · choose another';
  // Keep old proposals intact in the scenario until the author confirms this edit.
  const values = Object.fromEntries(
    Object.entries(draft.values).filter(
      ([k, v]) =>
        Object.hasOwn(fields, k) &&
        (modern
          ? (draft.manual ? !computed(fields[k]) : allowed(fields[k], eventFor(draft))) &&
            valueOK(fields[k], v)
          : modelField(k) && (!fields[k].options || Object.hasOwn(fields[k].options, v))),
    ),
  );
  const slot = () => (draft.manual ? 'manual' : 'model') + draft.target;
  const caches = new Map([[slot(), values]]);
  const render = () =>
    show((original ? 'Edit turn ' : 'Add turn ') + (index + 1), (ui) => {
      const event = eventFor(draft),
        old = existing.get(draft.target);
      const attrs = caches.get(slot()) ?? {};
      caches.set(slot(), attrs);
      const proposal = Object.entries(fields)
        .filter(([k, f]) => (modern ? (draft.manual ? !computed(f) : allowed(f, event)) : modelField(k)))
        .map(([key, f]) => {
          const current = old?.[key] ?? defaults[key];
          const hint = (old ? 'Keep ' : 'Default · ') + (caption(f, current) || 'empty');
          const note = (
            modern
              ? draft.manual
                ? f.required
                : event === 'add'
                  ? f.required
                  : f.updateRequired
              : event === 'add' && key === 'task'
          )
            ? ' · required'
            : '';
          const value = attrs[key] ?? '';
          const set = (v) => {
            if ((v === '' || v === undefined) && !draft.manual) delete attrs[key];
            else attrs[key] = v;
          };
          return ui.label(
            f.label + note,
            modern
              ? valueControl(ui, f, f.label, attrs[key] ?? (draft.manual ? current : undefined), set, {
                  optional: !draft.manual,
                  hint,
                })
              : f.options
                ? ui.select(f.label, { '': hint, ...f.options }, value, set)
                : ui.input(f.label, value, set, {
                    max: 320,
                    placeholder: old ? hint : key === 'task' ? 'What should be remembered?' : 'Optional',
                  }),
          );
        })
        .join('');
      const submit = () => {
        const error = (msg) => ($('turn-error').textContent = msg);
        if (draft.manual) {
          draft.speaker = 'Manual edit';
          draft.text = currentTargets()[draft.target];
          delete draft.user;
          delete draft.player;
          delete draft.quote;
        }
        if (!draft.speaker.trim() || !draft.text.trim())
          return error('Add a speaker and a line of dialogue.');
        if (draft.user?.trim() && (!draft.player?.trim() || draft.role === 'user'))
          return error('Pair a named player line with a character reply.');
        if (event === 'update' && !old) return error('Choose an existing record.');
        if (event === 'add' && !attrs[titleKey(source)]?.trim())
          return error('Enter a ' + fields[titleKey(source)].label.toLowerCase() + ' for the new record.');
        if (modern && !draft.manual && event !== 'none') {
          for (const [k, f] of Object.entries(fields)) {
            if (!allowed(f, event)) continue;
            if ((event === 'add' ? f.required : f.updateRequired) && !Object.hasOwn(attrs, k))
              return error('Enter ' + f.label + '.');
            if (Object.hasOwn(attrs, k) && !valueOK(f, attrs[k]))
              return error('Check ' + f.label + ' and its limits.');
          }
        }
        if (source.free && (!draft.expectField || draft.expected === '' || draft.expected === undefined))
          delete draft.expected;
        draft.values = event === 'none' ? {} : attrs;
        if (!draft.expectField || draft.expected === undefined) {
          delete draft.exclusive;
          delete draft.expectRecord;
        }
        if (event !== 'none') {
          delete draft.expectNone;
          delete draft.expectRecord;
        }
        if (event === 'none') {
          if (!modern) delete draft.expected;
          delete draft.quote;
        }
        update(ctx, () => {
          s.turns[index] = draft;
          s.turn = index;
        });
      };
      return (
        '<div class="turn-form stack">' +
        (modern && ctx.doc.panels?.editor
          ? ui.label(
              'Step type',
              ui.select(
                'Step type',
                { model: 'Dialogue · simulate a reply', manual: 'Manual save · no model' },
                draft.manual ? 'manual' : 'model',
                (v) => {
                  draft.manual = v === 'manual';
                  if (!draft.manual && draft.speaker === 'Manual edit') {
                    draft.speaker = '';
                    draft.text = '';
                  }
                  if (!Object.hasOwn(currentTargets(), draft.target))
                    draft.target = Object.keys(currentTargets())[0];
                  render();
                },
              ),
            )
          : '') +
        (draft.manual
          ? ''
          : '<div class="two">' +
            ui.label(
              'Speaker',
              ui.input('Speaker', draft.speaker, (v) => (draft.speaker = v), { max: 64, placeholder: 'Ada' }),
            ) +
            ui.label(
              'Role',
              ui.select(
                'Dialogue role',
                { assistant: 'Character', user: 'Player' },
                draft.role || 'assistant',
                (v) => (draft.role = v),
              ),
            ) +
            '</div>') +
        ui.label(
          'Turn name · optional',
          ui.input('Turn name', draft.label, (v) => (draft.label = v), {
            max: 32,
            placeholder: 'Turn ' + (index + 1),
          }),
        ) +
        (draft.manual
          ? ''
          : (modern
              ? '<details class="inspect" ' +
                (draft.user ? 'open' : '') +
                '><summary>Player line before this reply</summary><div class="stack">' +
                ui.label(
                  'Player name',
                  ui.input('Player name', draft.player, (v) => (draft.player = v), {
                    max: 64,
                    placeholder: 'Lea',
                  }),
                ) +
                ui.label(
                  'Player message',
                  ui.input('Player message', draft.user, (v) => (draft.user = v), {
                    rows: 4,
                    placeholder: 'Optional. Both messages belong to the same turn.',
                  }),
                ) +
                '</div></details>'
              : '') +
            ui.label(
              'Dialogue',
              ui.input('Dialogue', draft.text, (v) => (draft.text = v), {
                rows: 3,
                placeholder: 'What did the character say or do?',
              }),
            )) +
        (modern
          ? '<details class="inspect"><summary>Scene · optional</summary><div class="two">' +
            Object.entries({
              place: 'Scene location',
              scene_clock: 'Scene clock',
              scene_day: 'Day',
              scene_date: 'Scene date',
            })
              .map(([k, label]) =>
                ui.label(
                  label,
                  ui.input(
                    label,
                    draft.scene?.[k],
                    (v) => {
                      draft.scene ??= {};
                      draft.scene[k] = v;
                    },
                    { max: 120, placeholder: 'Keep previous' },
                  ),
                ),
              )
              .join('') +
            '</div></details>'
          : '') +
        (draft.manual
          ? '<div class="tint stack"><b>Record editor</b><p>This save uses the current scene without adding a chat message. Calculations run automatically.</p>'
          : '<div class="tint stack"><div><b>Simulated model reply</b><p>You play the model. Choose what it noticed in this line. Changing the words alone won’t fill the fields.</p></div>') +
        ui.label(
          'Action',
          ui.select(draft.manual ? 'Manual action' : 'Model action', currentTargets(), draft.target, (v) => {
            draft.target = v;
            render();
          }),
        ) +
        (event === 'none'
          ? '<p>No proposal. Rules for empty responses can still run.</p>'
          : (!draft.manual && [true, 'yes'].includes(old?.pin)
              ? '<div class="warning">This record is protected. The agent will skip this update.</div>'
              : '') +
            '<div class="two">' +
            proposal +
            '</div>' +
            (draft.manual
              ? ''
              : ui.label(
                  'Supporting quote · optional',
                  ui.input('Supporting quote', draft.quote, (v) => (draft.quote = v), {
                    max: modern ? 400 : 600,
                    placeholder: 'Use the whole line',
                  }),
                ))) +
        '</div>' +
        (source.free && event === 'none'
          ? ui.toggle('Expect no records to change', !!draft.expectNone, (v) => {
              draft.expectNone = v;
              delete draft.expectField;
              delete draft.expected;
              render();
            })
          : '') +
        (draft.expectNone && event === 'none'
          ? ''
          : source.free
            ? ui.label(
                'Check after this turn',
                ui.select(
                  'Expected field',
                  {
                    '': 'Skip this check',
                    ...Object.fromEntries(
                      Object.entries(fields)
                        .filter(([, f]) => simple(f))
                        .map(([k, f]) => [k, f.label]),
                    ),
                  },
                  draft.expectField ?? '',
                  (v) => {
                    draft.expectField = v;
                    delete draft.expected;
                    render();
                  },
                ),
              ) +
              (fields[draft.expectField]
                ? ui.label(
                    'Expected value',
                    valueControl(
                      ui,
                      fields[draft.expectField],
                      'Expected value',
                      draft.expected,
                      (v) => (draft.expected = v),
                      { optional: true, hint: 'Skip this check' },
                    ),
                  )
                : '')
            : event === 'none' && !modern
              ? ''
              : ui.label(
                  event === 'none'
                    ? 'Expected status of first changed record'
                    : 'Expected status after the rules',
                  ui.select(
                    'Expected status',
                    { '': 'Skip this check', ...statuses },
                    draft.expected || '',
                    (v) => (draft.expected = v),
                  ),
                )) +
        (source.free && fields[draft.expectField]
          ? (event === 'none'
              ? ui.label(
                  'Expected record',
                  ui.select(
                    'Expected record',
                    {
                      '': 'Any changed record',
                      ...Object.fromEntries(
                        [...existing].map(([key, row]) => [key, row.id + ' · ' + row[titleKey(source)]]),
                      ),
                    },
                    draft.expectRecord ?? '',
                    (v) => (draft.expectRecord = v),
                  ),
                )
              : '') +
            ui.toggle('No other records may change', !!draft.exclusive, (v) => (draft.exclusive = v))
          : '') +
        '<div class="turn-submit"><p class="bad" role="alert" id="turn-error"></p><div class="between">' +
        ui.button('Cancel', () => $('studio-modal').close()) +
        ui.button(original ? 'Save turn' : 'Add turn', submit, 'solid') +
        '</div></div></div>'
      );
    });
  render();
}
export function loadKey(ctx) {
  update(ctx, () => {
    const { turns, story } = createScenario();
    Object.assign(ctx.state, { turns, story, turn: 0 });
  });
}
export function editStory(ctx) {
  const { state: s, show } = ctx;
  const refresh = (fn) => {
    update(ctx, fn);
    editStory(ctx);
  };
  show('Test dialogue', (ui) => {
    let title = s.story;
    return (
      '<p>Start with empty memory. Each turn can create or update one record. Changing an earlier line replays the following turns.</p>' +
      '<div class="between">' +
      ui.input('Dialogue title', s.story, (v) => (title = v.trim()), { max: 60 }) +
      ui.button(
        'Rename',
        () => {
          if (title) refresh(() => (s.story = title));
        },
        'outline',
      ) +
      '</div>' +
      '<div class="dialog-list">' +
      s.turns
        .map((t, i) => {
          const move = (delta) =>
            refresh(() => {
              shift(s.turns, i, delta);
              s.turn = i + delta;
            });
          return (
            '<div class="turn-item">' +
            ui.button(
              i + 1 + '. ' + t.speaker + ' · ' + t.text.slice(0, 68),
              () => editTurn(ctx, i),
              'turn-link',
              'Edit turn ' + (i + 1),
            ) +
            (i ? ui.button('↑', () => move(-1), 'icon', 'Move turn ' + (i + 1) + ' up') : '') +
            (i < s.turns.length - 1
              ? ui.button('↓', () => move(1), 'icon', 'Move turn ' + (i + 1) + ' down')
              : '') +
            ui.button('×', () => refresh(() => s.turns.splice(i, 1)), 'cross bad', 'Remove turn ' + (i + 1)) +
            '</div>'
          );
        })
        .join('') +
      '</div><div class="between">' +
      ui.button('+ Add turn', () => editTurn(ctx, s.turns.length), 'solid') +
      (s.past.length ? ui.button('Undo edit', () => travel(ctx, s.past, s.future)) : '') +
      (s.future.length ? ui.button('Redo edit', () => travel(ctx, s.future, s.past)) : '') +
      '</div>' +
      '<div class="between">' +
      ui.button(
        'New dialogue',
        () =>
          update(ctx, () => {
            s.turns = [];
            s.story = 'My dialogue';
            s.turn = 0;
          }),
        'outline',
      ) +
      (ctx.source.free ? '' : ui.button('Load key example', () => loadKey(ctx), 'outline')) +
      '</div>' +
      '<p>Kept in this page until you reload or open another agent. Test dialogue stays out of the agent file.</p>'
    );
  });
}
export function timeline(ctx) {
  const { state: s, preview, button, select } = ctx;
  const go = (n) => {
    s.turn = n;
    s.record = null;
    preview();
  };
  const turn = s.turns[s.turn];
  const bar =
    '<div class="between dialogue-actions">' +
    button('Edit dialogue', () => editStory(ctx)) +
    button('+ Add turn', () => editTurn(ctx, s.turns.length), 'outline') +
    '</div>';
  if (!turn)
    return (
      bar +
      '<div class="paper"><h3>Empty memory</h3><p>Add a line of dialogue, then choose the fields the model would send back. Studio applies your rules and remembers the result on the next turn.</p>' +
      button('Create the first turn', () => editTurn(ctx, 0), 'solid') +
      (ctx.source.free ? '' : button('Use the Promises example', () => loadKey(ctx), 'outline')) +
      '</div>'
    );
  const nav =
    s.turns.length <= 3
      ? s.turns
          .map((t, i) => button(turnName(t, i), () => go(i), 'beat' + (i === s.turn ? ' selected' : '')))
          .join('')
      : select(
          'Dialogue turn',
          s.turns.map((t, i) => i + 1 + ' / ' + s.turns.length + ' · ' + (t.label || t.speaker)),
          s.turn,
          (v) => go(Number(v)),
        );
  return (
    bar +
    '<div class="timeline">' +
    button('‹', () => go(Math.max(0, s.turn - 1)), 'arrow', 'Previous turn') +
    nav +
    button('›', () => go(Math.min(s.turns.length - 1, s.turn + 1)), 'arrow', 'Next turn') +
    '</div>' +
    '<div class="paper">' +
    (turn.user
      ? '<div class="line player-line"><b>' +
        h(Array.from(turn.player || '')[0]) +
        '</b><div><strong>' +
        h(turn.player) +
        '</strong><p>' +
        h(turn.user) +
        '</p></div></div>'
      : '') +
    '<div class="line"><b>' +
    h(Array.from(turn.speaker)[0]) +
    '</b><div><strong>' +
    h(turn.speaker) +
    '</strong><p>' +
    h(turn.text) +
    '</p></div>' +
    button('Edit turn', () => editTurn(ctx, s.turn), 'edit-turn') +
    '</div></div>'
  );
}
