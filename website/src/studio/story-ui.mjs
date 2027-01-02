// SPDX-License-Identifier: Apache-2.0
import { escape as h, shift } from './ui.mjs';
import { fieldMap } from './recipe.mjs';
import { choicesFor } from './data.mjs';
import { legacy } from './data-ui.mjs';
import { modes, publicFields, narratorDefaults, part } from './story-engine.mjs';
import { timeline, stepsFor } from './dialogue.mjs';
import { simulator } from './local.mjs';

const hint = (t) => '<p class="story-hint">' + h(t) + '</p>';
const modeOf = (doc) => doc.memory.controls?.find((c) => c.key === 'recall');
function custom(ctx) {
  return ctx.source
    ? legacy(ctx)
    : '<div class="stack inset"><h3>Custom memory</h3><p>This agent has its own output function. You can inspect it under Rules.</p></div>';
}
export function narrator(ctx) {
  const { doc, source: s, button, select, label, input, change, edit, bind, go, state } = ctx;
  if (s?.version !== 2) return custom(ctx);
  const n = s.narrator,
    channel = doc.outputs.find((o) => o.kind === 'channel');
  if (!channel) return custom(ctx);
  const head =
    '<div class="stack inset"><div class="between"><h3>Narrator output</h3>' +
    button('View collections →', () => go('Collections')) +
    '</div>';
  if (!n)
    return (
      head +
      '<p>' +
      (s.free ? 'Nothing is sent yet.' : 'Only manually entered or rule-generated reminders are sent now.') +
      ' Choose a collection and the fields to include in the next reply.</p>' +
      button('Build from records', () => change(() => (s.narrator = narratorDefaults(s))), 'solid') +
      '</div>'
    );
  const fields = publicFields(fieldMap(s));
  const control = modeOf(doc);
  const parts = n.parts
    .map((p, i) => {
      const number = i + 1;
      const move = (delta) => change(() => shift(n.parts, i, delta));
      const text = (k, name) =>
        input(name + ' ' + number, p[k], (v) => change(() => (p[k] = v), true), { max: 250, placeholder: name });
      return (
        '<div class="story-part"><div class="between"><span class="part-n">' +
        number +
        '</span>' +
        select('Output field ' + number, fields, p.field, (v) =>
          change(() => {
            p.field = v;
          }),
        ) +
        '<span class="inline">' +
        (i ? button('↑', () => move(-1), 'icon', 'Move part ' + number + ' up') : '') +
        (i + 1 < n.parts.length ? button('↓', () => move(1), 'icon', 'Move part ' + number + ' down') : '') +
        (n.parts.length > 1
          ? button('×', () => change(() => n.parts.splice(i, 1)), 'cross bad', 'Remove part ' + number)
          : '') +
        '</span></div>' +
        '<div class="two">' +
        label('Before', text('prefix', 'Before')) +
        label('After', text('suffix', 'After')) +
        '</div></div>'
      );
    })
    .join('');
  const saveMode = (v) =>
    edit(() => {
      control.default = v;
      state.testRecall = '';
    });
  return (
    head +
    '<div class="two">' +
    label(
      'Records',
      select('Narrator records', { all: 'All records', ...choicesFor(s) }, n.scope, (v) =>
        change(() => (n.scope = v)),
      ),
    ) +
    label('Default in the app', select('Default in the app', modes, control?.default ?? 'always', saveMode)) +
    '</div>' +
    '<div class="two">' +
    label(
      'Maximum reminders',
      select(
        'Maximum reminders',
        Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, i + 1])),
        n.limit,
        (v) => change(() => (n.limit = Number(v))),
      ),
    ) +
    bind('Token budget', channel, 'budget', { number: true }) +
    '</div>' +
    hint(
      'Collection order is preserved. When relevant keeps lines whose fields share words with recent dialogue. You can try each mode in the preview.',
    ) +
    label(
      'Introduction',
      input('Introduction', n.heading, (v) => change(() => (n.heading = v), true), {
        rows: 3,
        max: 1000,
        placeholder: 'Optional instructions for the narrator',
      }),
    ) +
    '<div class="between"><h3>One line per record</h3>' +
    (n.parts.length < 16
      ? button(
          '+ Add part',
          () =>
            change(() =>
              n.parts.push(
                part(
                  Object.keys(fields).find((k) => !n.parts.some((p) => p.field === k)) ?? Object.keys(fields)[0],
                  ' · ',
                ),
              ),
            ),
          'outline',
        )
      : '') +
    '</div>' +
    hint(
      'Empty fields lose their punctuation. Include spaces in Before and After. Evidence stays private. To include a rule or scene field, allow it in Data first.',
    ) +
    '<div class="contract-card parts-list">' +
    parts +
    '</div>' +
    label(
      'Placement',
      select(
        'Placement',
        { before_character: 'Before character', after_character: 'After character', before_chat: 'Before chat' },
        channel.default_place?.anchor ?? 'before_chat',
        (v) => edit(() => (channel.default_place = { anchor: v })),
      ),
    ) +
    '<div class="between">' +
    button('Reset layout', () => change(() => (s.narrator = narratorDefaults(s))), 'outline') +
    button(s.free ? 'Disable output' : 'Use manual reminders', () =>
      change(() => {
        delete s.narrator;
        state.testRecall = '';
      }),
    ) +
    '</div></div>'
  );
}
const fact = (k, v) => '<div class="fact"><span>' + h(k) + '</span><b>' + h(v) + '</b></div>';
export function storyPreview(ctx) {
  const { source: s, state, doc, select, label, preview } = ctx;
  const head = timeline(ctx);
  const step = stepsFor(ctx)[state.turn];
  if (!step) return head;
  const recall = state.testRecall || modeOf(doc)?.default || 'always';
  const run = simulator(s);
  const context = {
    rows: step.rows,
    recent: step.recent,
    host: { options: { recall } },
    budget: doc.outputs.find((o) => o.kind === 'channel')?.budget,
  };
  const output = run(s.narrator ? 'studioSelection' : 'render', context);
  const policy = s.narrator
    ? label(
        'Preview mode',
        select(
          'Preview mode',
          { '': 'App default · ' + modes[modeOf(doc)?.default ?? 'always'], ...modes },
          state.testRecall,
          (v) => {
            state.testRecall = v;
            preview();
          },
        ),
      )
    : '';
  return (
    head +
    '<div class="paper stack narrator-test"><h3>What the narrator sees</h3>' +
    policy +
    (step.error ? '<p class="warning">' + h(step.error) + '</p>' : '') +
    (s.narrator ? fact('Records included', output.ids.length ? output.ids.join(', ') : 'None') : '') +
    (output.text
      ? '<div class="output-text">' +
        h(output.text) +
        '</div>' +
        hint(
          'Before host token checks · ' +
            Array.from(output.text).length +
            ' characters. The host can omit a message over budget.',
        )
      : '<p>' +
        h(recall === 'off' ? 'Reminders are off.' : 'No matching text for this turn. No message is sent.') +
        '</p>') +
    '</div>'
  );
}
