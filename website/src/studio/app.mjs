// SPDX-License-Identifier: Apache-2.0
import { $, widgets, pretty, escape as h, saveFile } from './ui.mjs';
import { limit, parse } from './validate.mjs';
import { buildBoard } from './board.mjs';
import { boardView, initBoard, refreshBoard } from './board-ui.mjs';
import { examples, openFlow, startFlow } from './flow-library.mjs';

const state = {};
let doc,
  original,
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
  return JSON.stringify(doc) !== original;
}
function status() {
  const error = state.board.issues[0]?.text;
  $('library').textContent = (doc.name || 'Untitled') + ' ▾';
  $('library').title = (doc.name || 'Untitled') + ' · Choose a flow';
  $('validation').textContent = error ? 'Draft' : '✓ Checks passed';
  $('validation').title = error || 'Schema and local checks. The host checks its own capabilities.';
  $('undo').disabled = !history.length;
  $('redo').disabled = !future.length;
  $('export').disabled = !!error;
  message('');
}
function load(next, demo) {
  doc = next;
  state.board = initBoard(doc, demo);
  $('agent-studio').classList.remove('board-focus');
  original = JSON.stringify(doc);
  history = [];
  future = [];
  draw();
}
function offer(next, demo) {
  if (
    changed() &&
    !confirm('Open another flow? This discards unexported edits and the current test dialogue.')
  )
    return;
  modal.close();
  load(next, demo);
}
function newFlow() {
  const { doc, demo } = startFlow();
  offer(doc, demo);
}
function library() {
  show(
    'Choose a flow',
    ({ button }) =>
      '<p>Work locally. Export a file to keep your changes.</p>' +
      button('New flow · Start with a blank canvas', newFlow, 'choice') +
      '<h3>Examples</h3>' +
      examples
        .map(
          ({ title, build, demo, help }) =>
            button(title, () => offer(build(), demo), 'choice') + (help ? '<p>' + h(help) + '</p>' : ''),
        )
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
  // The current inspector keeps references to this document during live edits.
  const next = buildBoard(doc);
  for (const k of Object.keys(doc)) delete doc[k];
  Object.assign(doc, next);
  if (live) {
    refreshBoard(doc, state.board);
    status();
  } else draw();
}
function travel(from, to) {
  if (!from.length) return;
  to.push(doc);
  doc = from.pop();
  draw();
}
function draw() {
  activeInput = null;
  boardView({ doc, state, edit, draw, show, offer });
  status();
}
$('library').onclick = library;
let resizeFrame;
window.addEventListener('resize', () => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    state.board?.fit?.();
  });
});
$('new-flow').onclick = newFlow;
window.addEventListener('keydown', (e) => {
  if (modal.open) return;
  if (e.key === 'Escape' && $('agent-studio').classList.contains('board-focus')) $('flow-expand').click();
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.target.closest('input,textarea,select')) {
    e.preventDefault();
    $(e.shiftKey ? 'redo' : 'undo').click();
  }
});
$('editor').addEventListener('focusout', () => {
  activeInput = null;
});
$('validation').onclick = () =>
  message(
    state.board.issues[0]?.text || 'The flow passed local checks. Your host checks its own capabilities.',
  );
$('open').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > limit) throw Error('Choose a file up to 2 MB.');
    const opened = openFlow(
      parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())),
    );
    if (!opened.copy) return offer(opened.doc);
    show(
      'Edit as a flow?',
      ({ button }) =>
        '<p>This example predates the canvas. Open an editable copy with the same ID? The original file stays on your device.</p>' +
        button('Open as cards', () => offer(opened.doc, opened.demo), 'solid') +
        button('Cancel', () => modal.close(), 'outline'),
    );
  } catch (error) {
    message('Could not open file. ' + error.message, true);
  }
};
$('export').onclick = () => {
  try {
    const next = parse(pretty(doc));
    saveFile(next);
    original = JSON.stringify(doc);
    message('Download requested. Test dialogue stays in this tab.');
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
{
  const initial = startFlow(new URLSearchParams(location.search).get('example'));
  load(initial.doc, initial.demo);
}
