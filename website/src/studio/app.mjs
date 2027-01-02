// SPDX-License-Identifier: Apache-2.0
import { $, widgets, pretty, escape as h, saveFile, mapNames } from './ui.mjs';
import { check, limit, parse } from './validate.mjs';
import { studioStarter as starter, visualSource, compile } from './recipe.mjs';
import { rules, summary } from './rules.mjs';
import { dataView, responseView } from './data-ui.mjs';
import { collectionsView } from './collections.mjs';
import { trailStarter, trailStory } from './trail.mjs';
import { inventoryStarter, inventoryStory } from './inventory.mjs';
import { deadlineStarter, deadlineStory } from './deadline.mjs';
import { narrator, storyPreview } from './story-ui.mjs';
import { createScenario, loadKey } from './dialogue.mjs';
import { simulation } from './preview.mjs';
import { panels, panelPreview } from './panels.mjs';
import promises from '../../../examples/agents/0.2/Promises.mors.agent.json';
import director from '../../../examples/agents/0.2/Story Director.mors.agent.json';
import meanwhile from '../../../examples/agents/0.2/Meanwhile.mors.agent.json';
import scenes from '../../../examples/agents/0.2/Behind the Scenes.mors.agent.json';

import { flowSource, lucien, newFlow } from './flow.mjs';
import { emptyTurn, flowPreview, flowView, sampleTurns } from './flow-ui.mjs';

const tabs = [
  'Flow',
  'Settings',
  'Data',
  'Prompt & Response',
  'Collections',
  'Rules',
  'Narrator',
  'Panels',
  'Privacy',
  'JSON',
];
const state = {};
let doc,
  source,
  original,
  draft,
  history = [],
  future = [],
  activeInput;
const modal = $('studio-modal');
const clone = structuredClone;
function message(text, error = false) {
  $('notice').hidden = !text;
  $('notice').textContent = text;
  $('notice').classList.toggle('bad', error);
}
function show(title, contents) {
  const ui = widgets();
  ui.render(
    modal,
    '<div class="between"><h2 id="modal-title">' +
      h(title) +
      '</h2>' +
      ui.button('×', () => modal.close(), 'cross', 'Close') +
      '</div>' +
      contents(ui),
  );
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function changed() {
  return draft != null || JSON.stringify(doc) !== original;
}
function status() {
  const issues = check(doc);
  const error = issues[0];
  $('library').textContent = (doc.name || 'Untitled') + ' ▾';
  $('library').title = (doc.name || 'Untitled') + ' · Choose an agent';
  $('validation').textContent = draft != null ? 'Apply edits' : error ? '⚠ Check file' : '✓ Checks passed';
  $('validation').classList.toggle('bad', !!error);
  $('validation').title = error || 'Schema and local checks. The host checks its own capabilities.';
  $('undo').disabled = !history.length || draft != null;
  $('redo').disabled = !future.length || draft != null;
  $('export').disabled = !!error || draft != null;
  if (error) message(error, true);
  else if (draft == null) message('');
}
function load(next, demo = false) {
  doc = next;
  original = JSON.stringify(doc);
  history = [];
  future = [];
  draft = null;
  Object.assign(state, {
    selectedBlock: demo === 'lucien' ? 1 : 0,
    flowSettings: false,
    flowTurns: demo === 'lucien' ? sampleTurns() : [emptyTurn()],
    flowTurn: demo === 'lucien' ? 1 : 0,
    tab: flowSource(doc)
      ? 'Flow'
      : next.memory?.data?.studio?.free
        ? 'Data'
        : doc.memory
          ? 'Rules'
          : 'Settings',
    index: 0,
    collection: 0,
    ...createScenario(!!next.memory?.data?.studio?.generic),
    ...(demo === true ? { story: 'The missed deadline', turns: deadlineStory(), turn: 1, index: 1 } : {}),
    ...(demo === 'trail'
      ? { tab: 'Rules', turns: trailStory(), turn: 3, index: 0, story: 'Two compasses' }
      : {}),
    ...(demo === 'inventory'
      ? { tab: 'Rules', turns: inventoryStory(), turn: 1, index: 1, story: 'Into the caves' }
      : {}),
    testRecall: '',
    step: 0,
    view: 'index',
    panel: 0,
    advanced: false,
    fn: 'prepare',
    widget: 0,
  });
  draw();
}
function offer(next, demo = false) {
  if (
    (changed() || state.past.length) &&
    !confirm('Open another agent? This discards unexported edits and the current test dialogue.')
  )
    return;
  modal.close();
  load(next, demo);
}
function library() {
  show(
    'Choose an agent',
    ({ button }) =>
      '<p>Work locally. Export a file to keep your changes.</p>' +
      button('New flow · Start without a model', () => offer(newFlow()), 'choice') +
      button('New agent · Empty rule list', () => offer(starter(true)), 'choice') +
      '<h3>Visual examples</h3>' +
      button('Lucien’s System · 0 calls', () => offer(lucien(), 'lucien'), 'choice') +
      button('Lost & found · Match one record', () => offer(trailStarter(), 'trail'), 'choice') +
      '<p>Compare two compasses, skip a tie and follow a manual edit. Check the calculated time and label in Data.</p>' +
      button('Inventory · Running low', () => offer(inventoryStarter(), 'inventory'), 'choice') +
      '<p>Compare a quantity with a threshold and send low supplies to the narrator.</p>' +
      button('Promises · Visual starter', () => offer(starter()), 'choice') +
      button('Promises · Missed deadline', () => offer(deadlineStarter(), true), 'choice') +
      '<p>See how a rule updates memory when the model finds no changes. Open Dawn and try editing the player’s line.</p>' +
      '<h3>Original 0.2 examples</h3><p>These use custom Memory functions. Edit them in Advanced.</p>' +
      [promises, director, meanwhile, scenes]
        .map((example) => button(example.name, () => offer(clone(example)), 'choice'))
        .join(''),
  );
}
function edit(fn, live = false) {
  const el = document.activeElement;
  if (!live || activeInput !== el) {
    history.push(clone(doc));
    if (history.length > 40) history.shift();
  }
  activeInput = live ? el : null;
  future = [];
  fn();
  if (live) {
    status();
    preview();
    if ($('sentence')) $('sentence').textContent = summary(source, state.index);
  } else draw();
}
function travel(from, to) {
  if (!from.length || draft != null) return;
  to.push(doc);
  doc = from.pop();
  draw();
}
function navigate(fn) {
  if (draft != null && !confirm('Discard the pending JSON edits?')) return;
  draft = null;
  fn();
  draw();
}
function preview() {
  const ui = widgets();
  const flow = flowSource(doc);
  if (flow) {
    $('story-title').textContent = 'Try your flow';
    $('story-label').textContent = 'Test dialogue · Live memory';
    ui.render($('preview'), flowPreview({ ...ui, doc, state, draw }, flow));
    return;
  }
  const interactive = !!source;
  const auto = interactive && state.mode === 'auto' && state.tab === 'Rules';
  $('story-title').textContent = interactive ? (auto ? 'Rule examples' : state.story) : doc.name;
  $('story-label').textContent = interactive
    ? auto
      ? 'Generated locally'
      : 'Test dialogue · Simulated replies'
    : 'Structure preview';
  const context = {
    ...ui,
    doc,
    source,
    state,
    draw,
    edit,
    show,
    preview,
    change: (fn) =>
      edit(() => {
        fn();
        compile(doc, source);
      }),
  };
  const body =
    state.tab === 'Narrator' && source?.version === 2
      ? storyPreview(context)
      : state.tab === 'Panels'
        ? panelPreview(context)
        : interactive
          ? simulation(context)
          : '<div class="paper stack"><h3>' +
            h(doc.name) +
            '</h3><p>' +
            h(doc.description) +
            '</p><p>' +
            h(doc.trigger.phase) +
            ' · ' +
            doc.steps.filter((s) => s.do === 'ask').length +
            ' model step(s)</p>' +
            '<p>' +
            Object.keys(doc.memory?.functions ?? {}).length +
            ' memory functions · ' +
            (doc.outputs ?? []).filter((o) => o.kind === 'panel').length +
            ' panels</p><p>Imported functions stay in the document. Studio does not execute custom code. Open Panels to inspect the layout.</p></div>';
  ui.render($('preview'), body);
}
function raw(ui, value, replace, label) {
  const text = pretty(value);
  const editor = ui.input(
    label,
    text,
    (v) => {
      draft = v === text ? null : v;
      message('');
      status();
    },
    { code: true, rows: 18 },
  );
  return (
    '<div class="stack"><div class="between"><strong>' +
    h(label) +
    '</strong><div>' +
    ui.button('Discard', () => {
      draft = null;
      draw();
    }) +
    ui.button(
      'Apply JSON',
      () => {
        try {
          if (draft == null) return;
          const candidate = clone(doc);
          const next = replace
            ? (replace(candidate, JSON.parse(draft)), parse(pretty(candidate)))
            : parse(draft);
          draft = null;
          edit(() => {
            doc = next;
          });
        } catch (e) {
          message(e.message, true);
        }
      },
      'outline',
    ) +
    '</div></div>' +
    editor +
    '</div>'
  );
}
function advanced(ui) {
  const fns = doc.memory?.functions;
  if (!fns) return '<p>This agent has no Memory profile. Use JSON for its state and steps.</p>';
  if (!Object.hasOwn(fns, state.fn))
    state.fn = Object.hasOwn(fns, 'prepare') ? 'prepare' : Object.keys(fns)[0];
  return (
    '<div class="stack">' +
    (source
      ? ui.button('‹ Visual rules', () => navigate(() => (state.advanced = false)), 'outline')
      : '<p>Custom Memory program. Studio keeps the original logic intact. Choose a function to edit its parameters and expression.</p>' +
        (doc.id === promises.id
          ? '<div class="tint"><p>The visual starter uses a simpler version of Promises. Follow one record from a promise through a missed deadline to its return.</p>' +
            ui.button('Open Promises · Visual starter', () => offer(starter())) +
            '</div>'
          : '')) +
    '<p>Editing generated functions directly may switch this file to Advanced mode. <a href="/spec/agents/0.2/#19-mors-memory-expressions-mors-me" target="_blank" rel="noopener">ME reference ↗</a></p>' +
    ui.label(
      'Function',
      ui.select('Function', mapNames(Object.keys(fns)), state.fn, (v) => navigate(() => (state.fn = v))),
    ) +
    raw(ui, fns[state.fn], (d, v) => (d.memory.functions[state.fn] = v), 'Function source') +
    '</div>'
  );
}
function settings(ui) {
  const { select, label, bind } = ui;
  const historyInput = doc.inputs?.find((i) => i.from === 'history');
  const channel = doc.outputs?.find((o) => o.kind === 'channel');
  return (
    '<div class="stack inset"><div class="between"><h3>Agent settings</h3>' +
    ui.button('New or example', library, 'outline') +
    '</div>' +
    bind('Name', doc, 'name', { max: 120 }) +
    bind('Description', doc, 'description', { rows: 3 }) +
    '<div class="two">' +
    bind('Agent ID', doc, 'id') +
    label(
      'Key',
      ui.input('Key', doc.key, (v) =>
        edit(() => {
          if (channel && channel.name === 'agent.' + doc.key + '.' + channel.name.split('.').at(-1))
            channel.name = 'agent.' + v + '.' + channel.name.split('.').at(-1);
          doc.key = v;
        }, true),
      ),
    ) +
    '</div>' +
    '<div class="two">' +
    label(
      'Trigger',
      select(
        'Trigger',
        { after: 'After reply', before: 'Before reply', manual: 'Manual' },
        doc.trigger.phase,
        (v) =>
          edit(() => {
            doc.trigger.phase = v;
            if (v !== 'before') delete doc.trigger.wait_ms;
          }),
      ),
    ) +
    bind('Run every N replies', doc.trigger, 'every', { number: true, optional: true, placeholder: '1' }) +
    '</div>' +
    (historyInput ? bind('Recent messages', historyInput, 'last', { number: true, optional: true }) : '') +
    (channel
      ? '<div class="two">' +
        bind('Narrator channel', channel, 'name') +
        bind('Token budget', channel, 'budget', { number: true, optional: true }) +
        '</div>'
      : '') +
    (doc.memory?.controls ?? [])
      .map((c) =>
        label(
          c.label,
          select(c.label, c.options, c.default, (v) => edit(() => (c.default = v))),
        ),
      )
      .join('') +
    (doc.steps.some((s) => s.do === 'ask')
      ? '<p>The host selects the actual model and asks for permission. Running an agent can cost tokens.</p>'
      : '<p>Runs locally without a model.</p>') +
    '</div>'
  );
}
function go(tab) {
  navigate(() => {
    state.tab = tab;
    state.advanced = false;
    if (tab !== 'Rules') state.mode = 'dialogue';
    $('preview').closest('.stage').scrollTop = 0;
  });
  $('sections').scrollIntoView({ block: 'nearest' });
}
function guide() {
  if (source?.free)
    return show(
      'How records work',
      (ui) =>
        '<div class="guide-steps">' +
        [
          [
            'Data',
            'Rename Title and add fields. For a read-only value choose Calculation under Filled by. You can copy scene data, join text or calculate a quantity.',
          ],
          [
            'Prompt & Response',
            'Tell the model what to notice. Use Add turn to simulate one proposed change and its supporting line.',
          ],
          [
            'Rules',
            'Choose an event. Use Updated to compare a field with its previous value. Choose Every reply to find one record by its words. Try a manual save under Add turn.',
          ],
          ['Collections', 'Select records using your fields. Set their order and how many to return.'],
          [
            'Narrator',
            'Choose which records and fields reach the next reply. Check the actual message on the right.',
          ],
          ['Panels', 'Choose the columns in each table and the fields to show when a record opens.'],
        ]
          .map(
            ([tab, detail], i) =>
              '<div>' +
              ui.button(i + 1 + ' · ' + tab + ' →', () => {
                modal.close();
                go(tab);
              }) +
              '<p>' +
              detail +
              '</p></div>',
          )
          .join('') +
        '</div>',
    );
  const keyExample =
    state.turns[0]?.key === 'promise' && state.turns[1]?.key === 'dawn' && state.turns[2]?.key === 'return';
  const visit = (tab, turn) => {
    modal.close();
    if (keyExample) {
      state.turn = turn;
      state.record = null;
      state.mode = 'dialogue';
      if (tab === 'Panels' && doc.panels) {
        state.view = 'index';
        state.panel = Math.max(0, doc.panels.index.ids.indexOf('closed'));
      }
    }
    go(tab);
  };
  const emptyTurn = state.turns[1]?.target === 'none';
  const stages = [
    [
      'Prompt & Response',
      0,
      'Ask the model to track explicit promises and report a passed deadline only when the story shows it. In Dialogue, open Edit turn to play the model yourself.',
    ],
    [
      'Data',
      0,
      'Ada promises Lea the brass key at dawn. The model supplies the task, names, due time and a quote. A verified new promise gets its own ID, R1. Add a field here to choose its type.',
    ],
    ...(source?.version === 2
      ? [
          [
            'Collections',
            1,
            'Choose Open and overdue to create a list of pending promises. Use this list in the prompt, a table or a rule. The preview shows its contents after each turn.',
          ],
        ]
      : []),
    [
      'Rules',
      1,
      emptyTurn
        ? 'On Dawn, the simulated model proposes no changes. Check the conditions against Lea’s words. Change “past dawn” to “before dawn” and see what happens.'
        : 'The Mark late promises rule changes Open to Overdue when the model updates R1 with Deadline = Passed. Try changing Deadline to Ahead in Edit turn.',
    ],
    [
      'Panels',
      2,
      'When Ada returns the key, the model sets R1 to Kept. In Index, bind a table to Resolved to show it. In Detail, choose the fields to display.',
    ],
  ];
  show(
    'How records work',
    ({ button }) =>
      '<p>A record is one item the agent remembers. Follow a single promise through the visual starter.</p>' +
      '<div class="guide-steps">' +
      stages
        .map(
          ([tab, turn, detail], i) =>
            '<div>' +
            button(i + 1 + ' · ' + tab + ' →', () => visit(tab, turn)) +
            '<p>' +
            detail +
            '</p></div>',
        )
        .join('') +
      '</div><p>' +
      (keyExample
        ? 'Click a step to open its turn. If you’re starting from scratch, add the rule with + New rule → Mark late promises.'
        : 'Load the three sample turns to try them with your current rules. Restore your own turns with Edit dialogue → Undo edit.') +
      '</p>' +
      button(
        keyExample ? 'Open the first turn' : 'Load the key example',
        () => {
          if (!keyExample) loadKey({ state, preview });
          modal.close();
          state.turn = 0;
          state.record = null;
          state.mode = 'dialogue';
          preview();
          $('preview').closest('.stage').scrollIntoView({ block: 'nearest' });
        },
        'solid',
      ),
  );
}
function prompt(ui) {
  const asks = doc.steps.filter((x) => x.do === 'ask');
  if (!asks.length) return '<p class="inset">There are no model calls. Edit the steps in JSON.</p>';
  state.step = Math.min(state.step, asks.length - 1);
  const s = asks[state.step];
  return (
    '<div class="stack inset"><div class="between"><h3>Model instructions</h3>' +
    (source ? ui.button('How records work', guide, 'outline') : '') +
    '</div>' +
    (source
      ? '<div class="tint"><b>From dialogue to memory</b><p>Tell the model what to notice. It proposes a new record or updates an existing ID. Studio supplies the field list and current records. In the preview, you play the model.</p>' +
        ui.button('View data & types →', () => go('Data')) +
        '</div>'
      : '') +
    (asks.length > 1
      ? ui.label(
          'Step',
          ui.select(
            'Step',
            asks.map((x) => x.id),
            state.step,
            (v) => {
              state.step = Number(v);
              draw();
            },
          ),
        )
      : '') +
    '<div class="two">' +
    ui.label(
      'Model role',
      ui.select('Model role', mapNames(Object.keys(doc.models)), s.role, (v) => edit(() => (s.role = v))),
    ) +
    ui.bind('Max reply tokens', s, 'max_tokens', { number: true, optional: true }) +
    '</div>' +
    ui.bind('Model hint', doc.models[s.role], 'hint') +
    ui.bind('System instructions', s, 'system', { rows: 7, optional: true }) +
    ui.bind('Prompt', s, 'prompt', { rows: source?.version === 2 ? 3 : 8 }) +
    (source?.version === 2 ? responseView(ui) : '') +
    (source
      ? '<p>Studio appends the fields, choices, existing records and recent dialogue. Use Dialogue to test how each proposal changes memory.</p>'
      : '') +
    '</div>'
  );
}
function privacy(ui) {
  if (!doc.memory) return '<p class="inset">The Privacy profile requires Memory.</p>';
  function policy(key, value) {
    edit(() => {
      doc.privacy ??= {};
      if (value) doc.privacy[key] = value;
      else delete doc.privacy[key];
      const p = doc.requires.profiles;
      if (!Object.keys(doc.privacy).length) {
        delete doc.privacy;
        doc.requires.profiles = p.filter((s) => s !== 'privacy');
      } else if (!p.includes('privacy')) p.push('privacy');
    });
  }
  function peers(key, text) {
    return (
      '<div class="stack"><strong>' +
      text +
      '</strong>' +
      (doc.privacy?.[key] ?? [])
        .map(
          (id) =>
            '<div class="between"><span>' +
            h(id) +
            '</span>' +
            ui.button('Remove', () => {
              const ids = doc.privacy[key].filter((x) => x !== id);
              policy(key, ids.length ? ids : null);
            }) +
            '</div>',
        )
        .join('') +
      ui.button(
        '+ Add agent ID',
        () =>
          show(text, (u) => {
            let id = '';
            return (
              u.label(
                'Exact agent ID',
                u.input('Exact agent ID', '', (v) => (id = v.trim())),
              ) +
              u.button(
                'Add',
                () => {
                  const ids = doc.privacy?.[key] ?? [];
                  if (!id || ids.includes(id) || id === doc.id || ids.length >= 8 || id.length > 256) {
                    $('peer-error').textContent =
                      'Use a distinct full agent ID. Up to eight IDs are allowed.';
                    return;
                  }
                  modal.close();
                  policy(key, [...ids, id]);
                },
                'solid',
              ) +
              '<p class="bad" id="peer-error"></p>'
            );
          }),
        'outline',
      ) +
      '</div>'
    );
  }
  return (
    '<div class="stack inset"><h3>Privacy & access</h3><p>' +
    (doc.steps.some((s) => s.do === 'ask')
      ? 'The model receives the prepared prompt. '
      : 'This agent runs locally. ') +
    'The narrator can see text from the live channel. Keep private details out of shared text.</p>' +
    ui.toggle('Show a spoiler warning', doc.privacy?.spoilers, (v) => policy('spoilers', v)) +
    '<p>Both agents and the owner must allow sharing. Only a publish function can share data.</p>' +
    peers('recipients', 'Allowed recipients') +
    peers('accepts', 'Accepted senders') +
    '<p>Declared inputs · ' +
    h((doc.inputs ?? []).map((i) => i.from).join(', ') || 'None') +
    '</p></div>'
  );
}
function draw() {
  source = visualSource(doc);
  activeInput = null;
  if (source) state.index = Math.max(0, Math.min(state.index, source.rules.length - 1));
  const flow = flowSource(doc);
  const sections = flow ? ['Flow', 'Settings', 'Privacy', 'JSON'] : tabs;
  if (!sections.includes(state.tab)) state.tab = sections[0];
  const nav = widgets();
  nav.render(
    $('sections'),
    sections.map((t) => nav.button(t, () => go(t), state.tab === t ? 'current' : '')).join(''),
  );
  const ui = widgets();
  ui.bind = (name, obj, k, opts = {}) =>
    ui.label(
      name,
      ui.input(
        name,
        obj[k],
        (v, el) =>
          edit(() => {
            if (opts.optional && el.value === '') delete obj[k];
            else obj[k] = v;
          }, true),
        opts,
      ),
    );
  const context = {
    ...ui,
    source,
    doc,
    state,
    edit,
    draw,
    show,
    go,
    guide,
    library,
    preview,
    change: (fn, live = false) =>
      edit(() => {
        fn();
        compile(doc, source);
      }, live),
  };
  let body;
  switch (state.tab) {
    case 'Flow':
      body = flowView(context, flow, offer);
      break;
    case 'Settings':
      body = settings(ui);
      break;
    case 'Prompt & Response':
      body = prompt(context);
      break;
    case 'Data':
      body = dataView(context);
      break;
    case 'Collections':
      body = collectionsView(context);
      break;
    case 'Rules':
      body = source && !state.advanced ? rules(context) : '<div class="inset">' + advanced(ui) + '</div>';
      break;
    case 'Narrator':
      body = narrator(context);
      break;
    case 'Panels':
      body = panels(context);
      break;
    case 'Privacy':
      body = privacy(ui);
      break;
    case 'JSON':
      body = '<div class="inset">' + raw(ui, doc, null, 'Agent document') + '</div>';
      break;
  }
  ui.render($('editor'), body);
  preview();
  status();
}
$('library').onclick = library;
$('editor').addEventListener('focusout', () => {
  activeInput = null;
});
$('validation').onclick = () =>
  message(
    check(doc)[0] || 'Schema and local checks only. Verify custom expressions and templates in your host.',
  );
$('open').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > limit) throw Error('Choose a file up to 2 MB.');
    offer(parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())));
  } catch (error) {
    message('Could not open file. ' + error.message, true);
  }
};
$('export').onclick = () => {
  try {
    if (draft != null) return;
    const next = parse(pretty(doc));
    saveFile(next);
    original = JSON.stringify(doc);
    message('Download requested. The file contains the agent recipe only.');
  } catch (error) {
    message(error.message, true);
  }
};
$('undo').onclick = () => travel(history, future);
$('redo').onclick = () => travel(future, history);
window.addEventListener('beforeunload', (event) => {
  if (changed() || state.past.length) {
    event.preventDefault();
    event.returnValue = true;
  }
});
const example = new URLSearchParams(location.search).get('example');
if (example === 'lucien') load(lucien(), 'lucien');
else if (example === 'flow') load(newFlow());
else if (example === 'inventory') load(inventoryStarter(), 'inventory');
else if (example === 'promises') load(starter());
else if (example === 'deadline') load(deadlineStarter(), true);
else load(starter(true));
