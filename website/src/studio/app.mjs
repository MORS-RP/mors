// SPDX-License-Identifier: Apache-2.0
import { $, widgets, pretty, escape as h, saveFile, mapNames } from './ui.mjs';
import { check, limit, parse } from './validate.mjs';
import { starter, visualSource, compile } from './recipe.mjs';
import { rules, rulePreview, samples, summary } from './rules.mjs';
import { panels, panelPreview } from './panels.mjs';
import promises from '../../../examples/agents/0.2/Promises.mors.agent.json';
import director from '../../../examples/agents/0.2/Story Director.mors.agent.json';
import meanwhile from '../../../examples/agents/0.2/Meanwhile.mors.agent.json';
import scenes from '../../../examples/agents/0.2/Behind the Scenes.mors.agent.json';

const tabs = ['Settings', 'Prompt', 'Memory', 'Panels', 'Privacy', 'JSON'];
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
}
function changed() {
  return draft != null || JSON.stringify(doc) !== original;
}
function status() {
  const issues = check(doc);
  const error = issues[0];
  $('library').textContent = (doc.name || 'Untitled') + ' ▾';
  $('validation').textContent = draft != null ? 'Apply edits' : error ? '⚠ Check file' : '✓ Checks passed';
  $('validation').classList.toggle('bad', !!error);
  $('validation').title = error || 'Schema and local checks. The host checks its own capabilities.';
  $('undo').disabled = !history.length || draft != null;
  $('redo').disabled = !future.length || draft != null;
  $('export').disabled = !!error || draft != null;
  if (error) message(error, true);
  else if (draft == null) message('');
}
function load(next) {
  doc = next;
  original = JSON.stringify(doc);
  history = [];
  future = [];
  draft = null;
  Object.assign(state, {
    tab: doc.memory ? 'Memory' : 'Settings',
    index: 0,
    turn: 1,
    all: false,
    rows: samples(),
    step: 0,
    view: 'index',
    panel: 0,
    advanced: false,
    fn: 'prepare',
    widget: 0,
  });
  draw();
}
function offer(next) {
  if (changed() && !confirm('Discard unexported changes and open this agent?')) return;
  modal.close();
  load(next);
}
function library() {
  show(
    'Choose an agent',
    ({ button }) =>
      '<p>Work locally. Export a file to keep your changes.</p>' +
      button('New agent · Empty rule list', () => offer(starter(true)), 'choice') +
      button('Promises · Visual starter', () => offer(starter()), 'choice') +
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
  const interactive = !!source;
  $('story-title').textContent = interactive ? 'The locked carriage' : doc.name;
  $('story-label').textContent = interactive ? 'Test scene · Preview' : 'Structure preview';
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
    state.tab === 'Panels'
      ? panelPreview(context)
      : interactive
        ? rulePreview(context)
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
          const next = replace ? (replace(candidate, JSON.parse(draft)), parse(pretty(candidate))) : parse(draft);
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
  if (!Object.hasOwn(fns, state.fn)) state.fn = 'prepare';
  return (
    '<div class="stack">' +
    (source
      ? ui.button('‹ Visual rules', () => navigate(() => (state.advanced = false)), 'outline')
      : '<p>Custom Memory program. Studio keeps the original logic intact. Choose a function to edit its parameters and expression.</p>') +
    '<p>Editing generated functions directly may switch this file to Advanced mode. <a href="/spec/agents/0.2/expressions/" target="_blank" rel="noopener">ME reference ↗</a></p>' +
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
    '<p>The host selects the actual model and asks for permission. Running an agent can cost tokens. Use JSON to edit additional settings.</p></div>'
  );
}
function prompt(ui) {
  const asks = doc.steps.filter((x) => x.do === 'ask');
  if (!asks.length) return '<p class="inset">There are no model calls. Edit the steps in JSON.</p>';
  state.step = Math.min(state.step, asks.length - 1);
  const s = asks[state.step];
  return (
    '<div class="stack inset"><h3>Model instructions</h3>' +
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
    ui.bind('Prompt', s, 'prompt', { rows: 8 }) +
    (source
      ? '<p>Studio appends the fields, choices, existing records and recent dialogue. Rules run on records the model adds or updates. A passed deadline needs evidence from the conversation.</p>'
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
                    $('peer-error').textContent = 'Use a distinct full agent ID. Up to eight IDs are allowed.';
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
    '<div class="stack inset"><h3>Privacy & access</h3><p>The model receives the prepared prompt. The narrator can see text from the live channel. Keep private details out of both.</p>' +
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
  const nav = widgets();
  nav.render(
    $('sections'),
    tabs
      .map((t) => nav.button(t, () => navigate(() => (state.tab = t)), state.tab === t ? 'current' : ''))
      .join(''),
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
    preview,
    change: (fn, live = false) =>
      edit(() => {
        fn();
        compile(doc, source);
      }, live),
  };
  let body;
  switch (state.tab) {
    case 'Settings':
      body = settings(ui);
      break;
    case 'Prompt':
      body = prompt(ui);
      break;
    case 'Memory':
      body = source && !state.advanced ? rules(context) : '<div class="inset">' + advanced(ui) + '</div>';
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
  message(check(doc)[0] || 'Schema and local checks only. Verify custom expressions and templates in your host.');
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
  if (changed()) {
    event.preventDefault();
    event.returnValue = true;
  }
});
load(starter());
