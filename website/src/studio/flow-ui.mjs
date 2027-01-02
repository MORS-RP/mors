// SPDX-License-Identifier: Apache-2.0
import { $, escape as h } from './ui.mjs';
import { block, choices, compileFlow, isAsk, kinds, lucien, newFlow, tryFlow } from './flow.mjs';

export const emptyTurn = () => ({ user: '', reply: '', answers: {} });
export function sampleTurns() {
  return [
    { ...emptyTurn(), reply: 'Ранг: C\nИдрис: 14\nКейлит: 32\nВаркос: 40\nСорен: 8' },
    { ...emptyTurn(), reply: 'Ранг: C → C+\nИдрис: 14 → 17 (доверие)' },
    { ...emptyTurn(), user: 'Система: Ранг: B; Идрис +5', reply: 'Люсьен молча кивает.' },
  ];
}
const count = (n) => n + ' model call' + (n === 1 ? '' : 's');
export function flowView(ui, flow, offer) {
  const { button, input, select, label, toggle, show, doc, state, draw, edit } = ui;
  if (!flow)
    return (
      '<div class="inset stack"><h3>Build a flow</h3>' +
      '<p>Track labelled values locally. Add a model question only where you need to interpret dialogue.</p>' +
      button('New flow', () => offer(newFlow()), 'solid') +
      button('Try Lucien’s System · 0 calls', () => offer(lucien(), 'lucien'), 'outline') +
      '<p>This file uses custom functions or the record editor. Its original steps are preserved.</p>' +
      doc.steps
        .map(
          (s, i) =>
            '<div class="tint"><small>Step ' +
            (i + 1) +
            ' · ' +
            h(s.do) +
            '</small><b>' +
            h(s.title || s.id) +
            '</b></div>',
        )
        .join('') +
      '</div>'
    );
  const fields = flow.fields;
  const i = (state.selectedBlock = Math.min(Math.max(0, state.selectedBlock), fields.length - 1));
  const f = fields[i];
  const change = (fn, live = false) =>
    edit(() => {
      fn();
      compileFlow(doc, flow);
    }, live);
  function add() {
    show(
      'Add a block',
      ({ button }) =>
        '<p>Local blocks read labelled lines. Questions run only when their input and conditions match.</p>' +
        Object.entries(kinds)
          .map(([kind, title]) =>
            button(
              title + (kind === 'number' ? ' · meter' : kind === 'text' ? ' · label' : ' · 1 call'),
              () => {
                $('studio-modal').close();
                change(() => {
                  let n = 1;
                  while (fields.some((x) => x.id === 'value' + n)) n++;
                  const item = block('value' + n, kind, 'Value ' + n);
                  if (isAsk(item)) {
                    item.question =
                      kind === 'yesno' ? 'Was the request accepted?' : 'What happened to the request?';
                    if (kind === 'choice') item.options = 'accepted, declined, unclear';
                  }
                  state.selectedBlock = fields.length;
                  fields.push(item);
                });
              },
              'choice',
            ),
          )
          .join(''),
    );
  }
  function bind(title, obj, key, opts = {}) {
    return label(
      title,
      input(
        title,
        obj[key],
        (v, el) =>
          change(() => {
            obj[key] = opts.number && !Number.isFinite(v) ? null : v;
            if (key === 'label') {
              const node = document.querySelector('#editor .flow-node .chosen');
              if (node) {
                node.textContent = v;
                node.title = 'Edit ' + v;
                node.setAttribute('aria-label', node.title);
              }
              const hint = $('reading-label');
              if (hint) hint.textContent = v;
            }
          }, true),
        opts,
      ),
    );
  }
  const link = (title, obj, k, values) =>
    label(
      title,
      select(title, values, obj[k], (v) => change(() => (obj[k] = v))),
    );
  const panel = () =>
    '<div class="two">' +
    bind('Panel title', flow, 'title') +
    link('Panel position', flow, 'place', {
      top: 'Top bar',
      side: 'Sidebar',
      float: 'Floating',
      message: 'Message',
    }) +
    '</div>' +
    bind('Player command prefix', flow, 'prefix', { placeholder: 'Leave empty to turn off corrections' }) +
    '<p>To edit a reading, start a player message with the prefix and a colon. Separate changes with a semicolon. For example, <code>' +
    h(flow.prefix || 'System') +
    ': ' +
    h(fields.find((x) => x.kind === 'number')?.label || 'Score') +
    ' +5</code>.</p>';
  const modelCount = fields.filter(isAsk).length;
  const details = !f
    ? ''
    : '<div class="between"><h3>' +
      h(kinds[f.kind]) +
      '</h3>' +
      button(
        'Remove',
        () =>
          change(() => {
            fields.splice(i, 1);
            for (const field of fields) if (field.condition === f.id) field.condition = '';
            for (const turn of state.flowTurns) delete turn.answers[f.id];
          }),
        'bad',
      ) +
      '</div><div class="two">' +
      bind('Label', f, 'label', { max: 70 }) +
      link('Read from', f, 'from', { assistant: 'Last reply', user: 'Player message' }) +
      '</div>' +
      (isAsk(f)
        ? bind('Semantic question', f, 'question', { rows: 2, max: 600 })
        : '<p>Reads a line like <code><span id="reading-label">' +
          h(f.label) +
          '</span>: ' +
          (f.kind === 'text' ? 'C → C+' : '14 → 17') +
          '</code>. Omitted values stay unchanged.</p>') +
      (f.kind === 'number'
        ? '<div class="flow-range">' +
          ['initial', 'min', 'max']
            .map((key, j) => bind(['Starts at', 'Minimum', 'Maximum'][j], f, key, { number: true }))
            .join('') +
          '</div>'
        : f.kind !== 'yesno'
          ? bind('Allowed values · comma separated', f, 'options', {
              placeholder: 'Leave empty for free text',
            }) + bind('Initial text', f, 'initial')
          : '') +
      (i > 0
        ? '<div class="two">' +
          link('Run when', f, 'condition', {
            '': 'Always',
            ...Object.fromEntries(fields.slice(0, i).map((x) => [x.id, x.label])),
          }) +
          (f.condition ? bind('Equals', f, 'equals') : '') +
          '</div>'
        : '') +
      '<div class="inline">' +
      toggle('Show in panel', f.visible, (v) => change(() => (f.visible = v))) +
      toggle('Send to narrator', f.share, (v) => change(() => (f.share = v))) +
      '</div>';
  const selected = state.flowSettings;
  return (
    '<div class="flow-bar between"><div><h3>Flow</h3><p>' +
    (modelCount ? 'Up to ' : '') +
    count(modelCount) +
    ' · ' +
    fields.length +
    ' tracked values</p></div><div class="inline">' +
    button(
      'Panel & commands',
      () => {
        state.flowSettings = true;
        draw();
      },
      selected ? 'outline' : '',
    ) +
    (fields.length < 24 ? button('+ Add block', add, 'solid') : '') +
    '</div></div>' +
    (fields.length
      ? '<div class="flow-canvas"><div class="flow-edge"><small>Input</small><strong>Dialogue</strong><span>+ Memory</span></div>' +
        '<div class="flow-nodes">' +
        fields
          .map(
            (x, j) =>
              '<div class="flow-node ' +
              (isAsk(x) ? 'semantic' : '') +
              '">' +
              button(
                x.label,
                () => {
                  state.selectedBlock = j;
                  state.flowSettings = false;
                  draw();
                },
                !selected && i === j ? 'chosen' : '',
                'Edit ' + x.label,
              ) +
              '<span>' +
              h(kinds[x.kind]) +
              (x.condition ? ' · If' : '') +
              '</span></div>',
          )
          .join('') +
        '</div><div class="flow-edge out"><small>Save once</small><strong>Memory</strong><span>Panel · Prompt</span></div></div>'
      : '<div class="flow-empty stack"><h3>What should this agent track?</h3><p>Start with a number or a line of text. Connect more blocks by choosing when they run.</p>' +
        button('Add the first block', add, 'outline') +
        '</div>') +
    '<div class="flow-detail stack">' +
    (selected ? '<h3>Panel & commands</h3>' + panel() : details) +
    '</div>'
  );
}
export function flowPreview(ui, flow) {
  const { state, doc, button, label, input, select, draw } = ui;
  const turns = state.flowTurns;
  const index = (state.flowTurn = Math.max(0, Math.min(state.flowTurn, turns.length - 1)));
  const turn = turns[index];
  const controls =
    '<div class="between flow-turns"><div class="inline">' +
    turns
      .map((_, j) =>
        button(
          String(j + 1),
          () => {
            state.flowTurn = j;
            draw();
          },
          index === j ? 'solid' : 'outline',
          'Turn ' + (j + 1),
        ),
      )
      .join('') +
    '</div>' +
    (turns.length < 16
      ? button(
          '+ Turn',
          () => {
            state.flowTurn = turns.push(emptyTurn()) - 1;
            draw();
          },
          'outline',
        )
      : '') +
    '</div>';
  const sample = (name, key, n) =>
    label(
      name,
      input(
        name,
        turn[key],
        (v) => {
          turn[key] = v;
          refresh();
        },
        { rows: n, max: 2000 },
      ),
    );
  function refresh() {
    $('flow-results').innerHTML = results();
  }
  function results() {
    try {
      const probe = tryFlow(doc, turns.slice(0, index + 1)).at(-1);
      const n = Object.keys(probe.requests).length;
      const fields = flow.fields.filter((f) => f.visible);
      return (
        '<div class="between"><small>Turn ' +
        (index + 1) +
        ' · ' +
        (n ? n + ' simulated' : '0 calls') +
        '</small><b>' +
        Object.keys(probe.patch).length +
        ' changed</b></div>' +
        (fields.length
          ? '<div class="paper stack flow-panel"><h3>' +
            h(flow.title) +
            '</h3>' +
            fields
              .map((f) => {
                const v = probe.values[f.id];
                return (
                  '<div><div class="between"><b>' +
                  h(f.label) +
                  '</b><span>' +
                  (Object.hasOwn(probe.patch, f.id)
                    ? '<s>' + h(probe.before[f.id] === '' ? '—' : probe.before[f.id]) + '</s> → '
                    : '') +
                  '<strong>' +
                  h(v === '' ? '—' : v) +
                  '</strong></span></div>' +
                  (f.kind === 'number'
                    ? '<progress aria-label="' +
                      h(f.label) +
                      '" value="' +
                      (v - f.min) +
                      '" max="' +
                      (f.max - f.min) +
                      '"></progress>'
                    : '') +
                  '</div>'
                );
              })
              .join('') +
            '</div>'
          : '') +
        '<details class="paper"><summary>Narrator input</summary><pre>' +
        h(probe.narrator || 'No text') +
        '</pre></details>' +
        Object.entries(probe.requests)
          .map(
            ([id, t]) =>
              '<details class="paper"><summary>Question · ' +
              h(id) +
              '</summary><pre>' +
              h(t) +
              '</pre></details>',
          )
          .join('')
      );
    } catch (e) {
      return '<div role="status" class="paper">' + h(e.message) + '</div>';
    }
  }
  return (
    '<div class="stack">' +
    controls +
    '<div class="paper stack">' +
    sample('Player message', 'user', 2) +
    (doc.trigger.phase === 'before' ? '' : sample('Reply', 'reply', 3)) +
    flow.fields
      .filter(isAsk)
      .map((f) =>
        label(
          'Simulate · ' + f.label,
          select(
            'Answer for ' + f.label,
            {
              '': 'Choose an answer',
              ...Object.fromEntries((f.kind === 'yesno' ? ['yes', 'no'] : choices(f)).map((v) => [v, v])),
            },
            turn.answers[f.id] ?? '',
            (v) => {
              turn.answers[f.id] = v;
              refresh();
            },
          ),
        ),
      )
      .join('') +
    (turns.length > 1
      ? button(
          'Remove turn',
          () => {
            turns.splice(index, 1);
            draw();
          },
          '',
        )
      : '') +
    '</div><div id="flow-results" class="stack" aria-live="polite">' +
    results() +
    '</div></div>'
  );
}
