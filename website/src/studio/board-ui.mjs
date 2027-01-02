// SPDX-License-Identifier: Apache-2.0
import { $, escape as h, widgets } from './ui.mjs';
import {
  arrange,
  boardProblems,
  byId,
  compatible,
  endpoint,
  extension,
  fresh,
  guardBoard,
  guardTurns,
  blankBoard,
  mixedFlow,
  resolve,
  lucienBoard,
  lostTurns,
  node,
  nodeHeight,
  nodeWidth,
  optionsOf,
  ports,
  rehearse,
  removeLinks,
  trackers,
  types,
  wire,
} from './board.mjs';
import { paint, interact, fit, zoomAt, icon, category, centerOn } from './board-canvas.mjs';
import { isRecords, recordTypes } from './board-records.mjs';
import { thresholds } from './board-state.mjs';
import { isJournal, journalTypes } from './board-journal.mjs';
import { journalEditor, journalResult, journalSettings } from './board-journal-ui.mjs';
import { promiseTurns } from './board-promises.mjs';
import { branches } from './board-compose.mjs';
import { check } from './validate.mjs';

const emptyTurn = () => ({ user: '', reply: '', answers: {} });
function sampleTurns() {
  return [
    { ...emptyTurn(), reply: 'Ранг: C\nИдрис: 14\nКейлит: 32\nВаркос: 40\nСорен: 8' },
    { ...emptyTurn(), reply: 'Ранг: C → C+\nИдрис: 14 → 17 (доверие)' },
    { ...emptyTurn(), user: 'Система: Ранг: B; Идрис +5', reply: 'Люсьен молча кивает.' },
  ];
}

export function initBoard(doc, demo) {
  const g = doc.extensions[extension],
    first =
      g.nodes.find((n) => n.type === 'transitions') ||
      (demo === 'lost' && byId(g, 'locate')) ||
      (demo === 'alert' && byId(g, 'threshold')) ||
      g.nodes.find((n) => n.type === 'ask') ||
      g.nodes.find((n) => trackers.includes(n.type));
  return {
    tab: ['lost', 'promisesFlow'].includes(demo) ? 'Try' : first ? 'Card' : 'Agent',
    selected: first?.id,
    issues: [],
    turns:
      demo === 'promisesFlow'
        ? promiseTurns()
        : demo === 'lost'
          ? lostTurns()
          : demo === 'alert'
            ? [...sampleTurns(), { ...emptyTurn(), reply: 'Идрис: 22 → 35' }]
            : demo === 'lucien'
              ? sampleTurns()
              : demo === 'guard'
                ? guardTurns()
                : [emptyTurn()],
    turn: ['lost', 'promisesFlow'].includes(demo)
      ? 3
      : demo === 'guard' || demo === 'alert'
        ? 2
        : demo === 'lucien'
          ? 1
          : 0,
  };
}
export function boardIssues(doc) {
  const problems = boardProblems(doc);
  return problems.length ? problems : check(doc).map((text) => ({ text }));
}
export function refreshBoard(doc, s) {
  const g = doc.extensions[extension];
  s.issues = boardIssues(doc);
  const count = s.issues.length,
    err = s.issues[0]?.text;
  $('board-status').textContent = count
    ? err
    : doc.memories
      ? 'All cards connected · ' +
        doc.memories.length +
        ' private list' +
        (doc.memories.length === 1 ? '' : 's') +
        (doc.state ? ' + chat State' : '')
      : isRecords(g) || isJournal(g)
        ? 'All cards connected · Private records'
        : mixedFlow(g)
          ? 'All cards connected · Chat State'
          : 'All cards connected';
  $('board-status').classList.toggle('needs', !!count);
  $('board-status').title =
    err ||
    (mixedFlow(g)
      ? 'Tracked values use ordinary chat State. See Agent for details.'
      : 'Ready for a local test');
  $('board-title').textContent = doc.name;
  const calls = g.nodes.filter((n) => ['events', 'ask', 'yesno', 'choice'].includes(n.type)).length;
  $('call-count').textContent =
    (isRecords(g) && calls ? 'Up to ' : '') +
    calls +
    ' call' +
    (calls === 1 ? '' : 's') +
    ' · ' +
    ((doc.trigger.every || 1) === 1 ? 'Every reply' : 'Every ' + doc.trigger.every + ' replies');
  s.results = undefined;
  if (s.tab === 'Try') runPreview(doc, s);
  paint(g, s);
}
// The card count bounds the canvas. Compatibility belongs to each wire.
export function palette({ show, g, s, select, add }) {
  const groups = {
    source: 'Inputs',
    track: 'Track values',
    model: 'Interpret',
    check: 'Check',
    store: 'Memory',
    output: 'Outputs',
  };
  const full = g.nodes.length >= 48;
  const available = full ? [] : Object.keys(types);
  const existing = full ? g.nodes : [];
  const rules = g.nodes.find((n) => n.type === 'transitions');
  function guidance() {
    if (full) return 'This flow has reached the 48-card limit. Edit a card or remove one to make room.';
    return 'Add any card again to start another branch. Drag from an output to see compatible inputs. Each list keeps its own records.';
  }
  show(available.length ? 'Add a card' : 'Cards in this flow', (ui) => {
    function option(t, card) {
      const [type, description, group] = types[t];
      const name = card?.label.trim() || type;
      const title = card ? 'Edit ' + name : type;
      const caption = card ? (name === type ? groups[group] : type) : description;
      return ui
        .button(
          '',
          () => {
            $('studio-modal').close();
            if (!card) return add(t);
            select(card);
            centerOn(s, card);
            $('flow-inspector').scrollIntoView({ block: 'nearest' });
          },
          'pick-card cat-' + group,
          title,
        )
        .replace(
          '</button>',
          () =>
            icon(group) +
            '<span><b>' +
            h(name) +
            '</b>' +
            h(caption) +
            '</span>' +
            (card ? '<em>Edit</em>' : '') +
            '</button>',
        );
    }
    const next = Object.entries(groups)
      .map(([group, label]) => {
        const cards = available.filter((t) => category(t) === group);
        return cards.length ? '<small>' + label + '</small>' + cards.map((t) => option(t)).join('') : '';
      })
      .join('');
    const edit = existing.length
      ? '<small>On the canvas</small>' + existing.map((n) => option(n.type, n)).join('')
      : '';
    const hint =
      rules && rules.rules.length < 12
        ? ' To handle another event, open <b>' +
          h(rules.label.trim() || types.transitions[0]) +
          '</b> and choose <b>+ Rule</b>.'
        : '';
    return (
      '<div class="card-menu"><p>' +
      guidance() +
      hint +
      '</p><input type="search" aria-label="Find a card" placeholder="Find a card…" autocomplete="off">' +
      next +
      edit +
      '<p hidden role="status">No matching cards. Try another word.</p></div>'
    );
  });
}
function inputs(ctx) {
  const { ui, edit } = ctx;
  const field = (obj, k, title, opts = {}) =>
    ui.label(
      title,
      ui.input(
        title,
        obj[k],
        (v) =>
          edit(() => {
            if (k === 'agent_version' && !v) delete obj[k];
            else obj[k] = v;
          }, true),
        opts,
      ),
    );
  const integer = (n, key, title) => field(n, key, title, { number: true });
  const choice = (n, key, title, options) =>
    ui.label(
      title,
      ui.select(title, options, n[key], (v) =>
        edit(() => {
          n[key] = v;
        }),
      ),
    );
  const toggle = (n, key, title) =>
    ui.toggle(title, n[key], (v) =>
      edit(() => {
        n[key] = v;
      }),
    );
  return { field, integer, choice, toggle };
}
function graphSettings(ctx) {
  const { doc } = ctx,
    { field, integer } = inputs(ctx);
  return (
    '<h3>Agent settings</h3>' +
    (branches(ctx.g).mixed
      ? '<div class="flow-help"><b>One agent · separate lists</b><p>Lists keep their own private records. Trackers use ordinary chat State. Notes and buttons can use connected public values. A shared question runs once. In Try, switch between outputs and lists to inspect the same reply.</p></div>'
      : isJournal(ctx.g)
        ? '<div class="flow-help"><b>Private status list</b><p>Read events extracts facts. Event rules decide what changes. Connect a Grouped table for editing. Try replays test replies without a model.</p></div>'
        : isRecords(ctx.g)
          ? '<div class="flow-help"><b>Private record list</b><p>Each name and group identify one record. Only dialogue goes to the model. The list, edits and scene values stay in Memory. A matching cue skips the model, even on a tie.</p></div>'
          : mixedFlow(ctx.g)
            ? '<div class="flow-help"><b>Saved in chat State</b><p>Checks, messages and panels share ordinary chat variables. Private records from an earlier version stay separate. To keep both agents, assign a new ID and storage key before export.</p>' +
              ctx.ui.button(
                'Assign new ID and key',
                () =>
                  ctx.edit(() => {
                    const next = blankBoard();
                    doc.id = next.id;
                    doc.key = next.key;
                  }),
                'outline',
              ) +
              '</div>'
            : '') +
    field(doc, 'name', 'Name', { max: 120 }) +
    field(doc, 'description', 'What it does', { rows: 3, max: 400 }) +
    integer(doc.trigger, 'every', 'Run every N replies') +
    '<p>Runs after the reply. Set this to 1 to run every time.</p><details class="graph-details"><summary>Identity &amp; version</summary><div class="stack">' +
    field(doc, 'id', 'Agent ID') +
    field(doc, 'key', 'Storage key') +
    field(doc, 'agent_version', 'Version', { placeholder: '1.0.0' }) +
    '<p>Keep the ID and key when updating an existing agent. Use a unique pair for a new one.</p></div></details>' +
    '<div class="flow-help"><b>Connecting cards</b><p>Hover over a dot to trace its wires. Drag to a highlighted socket, or click both dots in turn. You can also pick connections from the Card tab. Right-click a connected input to disconnect it.</p><p>Drag empty space to pan. Scroll to zoom. Fit brings every card back into view.</p></div>'
  );
}
function connectionFields(ctx, n) {
  const { g, ui, edit } = ctx;
  return ports(n, g)
    .ins.map((p) => {
      const choices = { '': p.optional ? 'Not connected' : 'Choose a connection' };
      for (const v of g.nodes)
        for (const o of ports(v).outs) {
          const path = endpoint(v.id, o.key);
          if (compatible(g, path, n, p.key)) choices[path] = v.label + ' · ' + o.title;
        }
      return ui.label(
        p.title + (p.optional ? ' · optional' : ''),
        ui.select('Connect ' + p.title, choices, n.links[p.key] || '', (value) =>
          edit(() => wire(g, value, n.id, p.key)),
        ),
      );
    })
    .join('');
}
function cardSettings(ctx, n) {
  const { g, ui, edit, remove, duplicate } = ctx,
    { button } = ui,
    { field, integer, choice, toggle } = inputs(ctx);
  const t = n.type,
    source = { assistant: 'Narrator', user: 'Player' };
  let html =
    '<div class="inspector-kind cat-' +
    category(t) +
    '">' +
    icon(category(t)) +
    '<b>' +
    types[t][0] +
    '</b></div><p>' +
    types[t][1] +
    '</p>' +
    field(n, 'label', trackers.includes(t) ? 'Field label' : 'Card title');
  html += journalSettings(n, ctx, inputs(ctx));
  if (t === 'events') {
    const targets = branches(g).lists.filter((b) => b.reader === n);
    if (targets.length > 1)
      html +=
        '<p>One request for ' +
        targets.length +
        ' lists. The request uses active subjects from <b>' +
        h(targets[0].list.label) +
        '</b>. Each list applies its own rules to the answer.</p>';
  }
  if (t === 'history') {
    html += integer(n, 'last', 'Recent messages');
    html +=
      choice(n, 'role', 'Read from', { all: 'All speakers', ...source }) +
      integer(n, 'tokens', 'Token budget');
    html +=
      field(n, 'prefix', 'Player command prefix') +
      '<p>For trackers, use this prefix before a manual correction. Leave empty to turn corrections off.</p>';
  }
  if (t === 'lore') html += integer(n, 'count', 'Maximum entries') + integer(n, 'tokens', 'Token budget');
  if (t === 'scene')
    html +=
      '<p>Connect Place to Match one to use the current setting. Clock can timestamp changes in Record list. Try lets you supply both when testing.</p>';
  if (t === 'match')
    html +=
      field(n, 'cues', 'Player line must include', { rows: 3, placeholder: 'One phrase per line' }) +
      '<p>All phrases must appear in the same line, in any order. When they do, this rule takes priority over extraction, even if the match is ambiguous.</p>' +
      toggle(n, 'byPlayer', 'Match group to player name') +
      integer(n, 'min', 'Minimum matching words') +
      (n.links.set ? '' : field(n, 'fixed', 'Fixed value', { placeholder: 'Or connect Set value below' })) +
      '<p>Names compete by shared words. Only a single highest score can update a record. Ties and protected records leave memory untouched.</p>';
  if (t === 'records')
    html +=
      '<p>Connect text or tracked values to Name, Group and Value. The same name and group identify one entry. For manual entries with a matching rule, connect only Update.</p>' +
      '<small>Field labels</small>' +
      field(n, 'titleName', 'Name label') +
      field(n, 'groupName', 'Group label') +
      field(n, 'valueName', 'Value label') +
      field(n, 'priorName', 'Previous value label') +
      field(n, 'timeName', 'Timestamp label') +
      integer(n, 'capacity', 'Maximum records') +
      '<p>Only changes to Value replace the previous value and time. Connect the scene clock to Timestamp to save it.</p>';
  if (t === 'table')
    html +=
      choice(n, 'place', 'Show in', {
        top: 'Top bar',
        side: 'Sidebar',
        float: 'Floating',
        message: 'Message',
      }) +
      toggle(n, 'showPrevious', 'Show previous value') +
      toggle(n, 'showTime', 'Show timestamp when available') +
      '<p>Open any row for details. Players can add, edit and protect records in the host.</p>';
  if (t === 'number')
    html +=
      integer(n, 'initial', 'Starting value') +
      '<div class="graph-pair">' +
      integer(n, 'min', 'Minimum') +
      integer(n, 'max', 'Maximum') +
      '</div><p>Reads a labelled value or a change like “Trust: 14 → 17”.</p>';
  if (t === 'text' || t === 'choice')
    html +=
      field(n, 'initial', 'Starting value') +
      field(n, 'options', t === 'text' ? 'Allowed values · optional' : 'Choices', {
        placeholder: 'Separate with commas',
      });
  if (t === 'yesno' || t === 'choice')
    html +=
      choice(n, 'from', 'Read one message from', source) + field(n, 'question', 'Question', { rows: 3 });
  if (trackers.includes(t) && n.links.condition)
    html += field(n, 'equals', 'Run when the connected value equals');
  if (t === 'panel')
    html +=
      choice(n, 'place', 'Show in', {
        top: 'Top bar',
        side: 'Sidebar',
        float: 'Floating',
        message: 'Message',
      }) + '<p>Numbers appear as meters. Other values appear as text.</p>';
  if (t === 'narrator') html += integer(n, 'budget', 'Token budget');
  if (t === 'ask') {
    html +=
      field(n, 'instruction', 'What should the model decide?', { rows: 5 }) +
      '<details class="graph-details"><summary>System message &amp; reply limit</summary><div class="stack">' +
      field(n, 'system', 'System message', { rows: 3 }) +
      integer(n, 'limit', 'Maximum reply tokens') +
      '</div></details>' +
      '<small>Answers</small><p>Each answer gets an output dot. Connect it to one or more cards. Studio includes only the connected sources.</p>';
    for (const [i, f] of n.fields.entries()) {
      html +=
        '<div class="answer-box stack">' +
        field(f, 'name', 'Answer ' + (i + 1)) +
        field(f, 'options', 'Suggested choices', { placeholder: 'Optional, separated by commas' }) +
        '<div class="between">' +
        toggle(f, 'optional', 'Optional') +
        (n.fields.length > 1
          ? button(
              'Remove',
              () =>
                edit(() => {
                  removeLinks(g, n.id, f.id);
                  n.fields.splice(i, 1);
                }),
              'tiny',
              'Remove answer ' + (i + 1),
            )
          : '') +
        '</div></div>';
    }
    if (n.fields.length < 8)
      html += button(
        '+ Answer',
        () =>
          edit(() => {
            const i = Math.max(...n.fields.map((f) => Number(f.id.slice(1)))) + 1;
            n.fields.push({ id: 'f' + i, name: 'Answer ' + i, options: '', optional: true });
          }),
        'outline',
      );
  }
  if (t === 'test')
    html +=
      choice(n, 'op', 'Compare', {
        is: 'Is',
        isnt: 'Is not',
        contains: 'Contains',
        ...(resolve(g, n.links.value)?.node.type === 'number' || Object.hasOwn(thresholds, n.op)
          ? thresholds
          : {}),
      }) +
      (n.links.other ? '' : field(n, 'value', 'Compare with')) +
      (['rising', 'falling'].includes(n.op)
        ? '<p>Yes fires once when the value crosses the threshold. It can fire again after the value crosses back.</p>'
        : '') +
      '<p>Connect Yes or No to the When input on another card.</p>';
  if (t === 'find')
    html +=
      '<div class="graph-pair">' +
      integer(n, 'min', 'Min characters') +
      integer(n, 'max', 'Max characters') +
      '</div>' +
      toggle(n, 'narration', 'Ignore quoted speech in messages') +
      '<p>Requires an exact match within one source entry. Sends nothing if no match is found.</p>';
  if (t === 'once')
    html +=
      integer(n, 'capacity', 'Values to remember') +
      toggle(n, 'fold', 'Ignore letter case') +
      '<p>New values pass once per branch. When full, the oldest value drops out.</p>';
  if (['note', 'suggest'].includes(t)) {
    html +=
      '<small>Compose message</small><p>Connect text to insert it between the lines you write here.</p>';
    for (const [i] of n.parts.entries())
      html +=
        field(n.parts, i, 'Before insert ' + (i + 1), { rows: 2, placeholder: 'Your text' }) +
        '<div class="slot">Insert ' +
        (i + 1) +
        ' · ' +
        h(n.links['v' + (i + 1)] ? byId(g, n.links['v' + (i + 1)].split('.')[0]).label : 'empty') +
        '</div>';
    html +=
      field(n, 'tail', 'After last insert', { rows: 2 }) +
      '<div class="between">' +
      (n.parts.length < 8 ? button('+ Insert', () => edit(() => n.parts.push('')), 'outline') : '') +
      (n.parts.length > 1
        ? button(
            'Remove last',
            () =>
              edit(() => {
                delete n.links['v' + n.parts.length];
                n.tail = n.parts.pop() + n.tail;
              }),
            'tiny',
          )
        : '') +
      '</div>';
  }
  if (trackers.includes(t))
    html +=
      '<p>Value feeds panels and messages. Connect Changed to When for an alert on each change, or use a Condition to choose when to notify.</p>';
  const wires = connectionFields(ctx, n);
  if (wires) html += '<small>Connections</small>' + wires;
  return (
    html +
    '<div class="between flow-actions">' +
    button('Duplicate', () => duplicate(n), 'outline') +
    button('Delete card', () => remove(n), 'bad') +
    '</div>'
  );
}
// The dialogue is shared. Each question keeps its own simulated answer,
// and a manual edit targets exactly one list, even when two rows are R1.
function sampleEditor(ctx) {
  const { s, g, ui } = ctx,
    split = branches(g);
  if (!split.mixed || s.issues.length) {
    delete s.preview;
    return samples(ctx);
  }
  const firstReader = split.lists.find((b) => b.reader)?.reader;
  const views = new Map();
  if (split.main.nodes.some((n) => n.type !== 'history'))
    views.set('public', { label: 'Checks & outputs', g: split.main });
  for (const branch of split.lists) {
    for (const table of branch.tables.length ? branch.tables : [null]) {
      const key = 'list_' + branch.list.id + '.' + (table?.id ?? '');
      const graph = { nodes: branch.g.nodes.map((n) => (n.type === table?.type ? table : n)) };
      views.set(key, {
        ...branch,
        g: graph,
        scope: branch.list.id,
        label: branch.list.label + (branch.tables.length > 1 ? ' · ' + table.label : ''),
      });
    }
  }
  const turn = s.turns[s.turn];
  if (turn.edit) {
    turn.scope ??= split.lists[0].list.id;
    if (views.get(s.view)?.scope !== turn.scope)
      s.view = [...views].find(([, v]) => v.scope === turn.scope)?.[0];
  }
  if (!views.has(s.view)) s.view = views.keys().next().value;
  const view = (s.preview = views.get(s.view));
  if (view.reader) {
    if (view.reader === firstReader) turn.events ??= [];
    else (turn.observations ??= {})[view.reader.id] ??= [];
  }
  const options = Object.fromEntries([...views].map(([key, v]) => [key, v.label]));
  const chooser = ui.label(
    'Preview branch',
    ui.select('Preview branch', options, s.view, (k) => {
      if (turn.edit && views.get(k).scope !== turn.scope) {
        const other = s.turns.findLastIndex((t) => !t.edit);
        if (other < 0) return ctx.draw();
        s.turn = other;
      }
      s.view = k;
      s.scroll = 0;
      ctx.draw();
    }),
  );
  return (
    chooser +
    samples({
      ...ctx,
      g: view.g,
      board: g,
      scope: view.scope,
      reminderCards: view.reminders,
      readerKey: view.reader !== firstReader ? view.reader?.id : undefined,
    })
  );
}

function samples(ctx) {
  const { ui, s, g, doc } = ctx,
    { button, input, label, select } = ui,
    turn = s.turns[s.turn];
  function update() {
    runPreview(doc, s);
    paint(ctx.board ?? g, s);
  }
  if (isJournal(g)) return journalEditor(ctx, update);
  function sample(name, k, rows = 2) {
    return label(
      name,
      input(
        name,
        turn[k] || '',
        (v) => {
          turn[k] = v;
          update();
        },
        { rows },
      ),
    );
  }
  const go = (i) => {
    s.turn = i;
    s.scroll = 0;
    ctx.draw();
  };
  const has = (t) => g.nodes.some((n) => n.type === t);
  const records = isRecords(g);
  const list = g.nodes.find((n) => n.type === 'records');
  let html =
    '<div class="between"><b>' +
    (records ? 'Step ' : 'Reply ') +
    (s.turn + 1) +
    ' of ' +
    s.turns.length +
    '</b>' +
    button(
      '+ Reply',
      () => {
        s.turns.push({
          ...emptyTurn(),
          card: turn.card,
          lore: turn.lore,
          player: turn.player,
          place: turn.place,
          clock: turn.clock,
        });
        go(s.turns.length - 1);
      },
      'outline',
    ) +
    (records && list
      ? button(
          '+ Record',
          () => {
            s.turns.push({
              ...emptyTurn(),
              edit: 'new',
              scope: ctx.scope,
              clock: turn.clock,
              place: turn.place,
              player: turn.player,
            });
            go(s.turns.length - 1);
          },
          'outline',
        )
      : '') +
    '</div><div class="turns">' +
    s.turns
      .map((_, i) =>
        button(String(i + 1), () => go(i), s.turn === i ? 'solid' : 'outline', 'Reply ' + (i + 1)),
      )
      .join('') +
    '</div>' +
    (records
      ? '<p>Local replay · Test data stays out of the export.</p>'
      : '<p>Local replay from reply 1. No model calls. Test text is left out of the export.</p>') +
    (has('card') ? sample('Character description', 'card') : '') +
    (has('lore') ? sample('Active lore · one entry per line', 'lore') : '') +
    (records
      ? '<div class="graph-pair">' +
        (has('scene') ? sample('Place', 'place', 0) + sample('Clock', 'clock', 0) : '') +
        '</div>'
      : '') +
    (records && turn.edit
      ? (turn.edit === 'new'
          ? '<small>Add a test record</small>' +
            sample(list?.titleName || 'Name', 'newName', 0) +
            sample(list?.groupName || 'Group', 'newGroup', 0)
          : '<small>Manual edit · ' + h(turn.edit) + '</small>') +
        sample(list?.valueName || 'Value', 'newValue', 0) +
        ui.toggle('Protect this record', turn.pin, (v) => {
          turn.pin = v;
          update();
        })
      : (records ? sample('Player name', 'player', 0) : '') +
        sample('Player', 'user', records ? 1 : 2) +
        sample('Narration', 'reply', records ? 1 : 3)) +
    '<div id="board-answers" class="stack">';
  for (const n of g.nodes.filter((v) => ['ask', 'choice', 'yesno'].includes(v.type))) {
    html += '<small>Simulate · ' + h(n.label) + '</small>';
    const answers = (turn.answers ??= {});
    const fields =
      n.type === 'ask'
        ? n.fields
        : [{ id: 'one', name: 'Answer', options: n.type === 'yesno' ? 'yes, no' : n.options }];
    for (const f of fields) {
      const key = n.id,
        name = f.name || 'Answer',
        multi = n.type === 'ask',
        value = multi ? answers[key]?.[f.id] : answers[key],
        possible = optionsOf(f);
      const put = (v) => {
        if (multi) {
          if (!answers[key] || typeof answers[key] !== 'object') answers[key] = {};
          answers[key][f.id] = v;
        } else answers[key] = v;
        update();
      };
      html += label(
        name,
        possible.length
          ? select(
              name,
              { '': 'Choose…', ...Object.fromEntries(possible.map((x) => [x, x])) },
              value || '',
              put,
            )
          : input(name, value || '', put),
      );
    }
  }
  return (
    html +
    '</div>' +
    '<div id="board-preview" aria-live="polite"></div>' +
    (s.turns.length > 1
      ? button(
          turn.edit ? 'Remove edit' : 'Remove this reply',
          () => {
            s.turns.splice(s.turn, 1);
            go(Math.max(s.turn - 1, 0));
          },
          'tiny',
        )
      : '')
  );
}
function recordResult(g, res) {
  const list = g.nodes.find((n) => n.type === 'records'),
    table = g.nodes.find((n) => n.type === 'table');
  const label = Object.keys(res.requests).length
    ? 'Simulated answer'
    : res.bound
      ? 'From connected cards'
      : 'Local · 0 calls';
  const changed = res.rows.find((r) => Object.hasOwn(res.patch, r.id));
  const before = changed && res.previous.find((r) => r.id === changed.id);
  const summary = changed
    ? changed.title +
      ' · ' +
      (before && before.field2 !== changed.field2 ? before.field2 + ' → ' : '') +
      changed.field2
    : '';
  const hints = {
    'Tied matches': 'More than one record matched equally well. Nothing changed.',
    'Partial name': 'A more specific name already exists for this group. No duplicate was created.',
    'No match': 'No eligible name matched the player’s line.',
    'No scene value': 'Supply the current place to run this update.',
    'Incomplete or unverified': 'Copy all three facts from one message.',
    'No observation': 'No new facts to remember.',
    Protected: 'This record is protected from automatic changes.',
  };
  const item = (k, v) => '<div class="between"><span>' + h(k) + '</span><b>' + h(v || '—') + '</b></div>';
  return (
    '<div class="try-box flow-outcome"><small>' +
    label +
    '</small><b>' +
    h(res.reason) +
    '</b>' +
    (summary ? '<span>' + h(summary) + '</span>' : '') +
    (hints[res.reason] ? '<p>' + h(hints[res.reason]) + '</p>' : '') +
    '</div>' +
    '<small>' +
    h(table.label) +
    ' · ' +
    res.rows.length +
    '</small>' +
    res.rows
      .map((row) => {
        const changed = Object.hasOwn(res.patch, row.id);
        return (
          '<div class="try-box record-sample' +
          (changed ? ' just-saved' : '') +
          '">' +
          '<div class="between"><b>' +
          h(row.field5) +
          '</b><button type="button" class="tiny" data-edit-row="' +
          h(row.id) +
          '" aria-label="Edit ' +
          h(row.field5) +
          '">Edit</button></div>' +
          (row.pin === 'yes' ? '<small>Protected</small>' : '') +
          item(list.valueName, row.field2) +
          (table.showPrevious ? item(list.priorName, row.field4) : '') +
          (table.showTime && list.links.stamp ? item(list.timeName, row.field3) : '') +
          '</div>'
        );
      })
      .join('')
  );
}
function runPreview(doc, s) {
  const g = s.preview?.g ?? doc.extensions[extension],
    root = $('board-preview');
  try {
    if (s.issues.length) throw Error(s.issues[0].text);
    const all = rehearse(doc, s.turns.slice(0, s.turn + 1)).at(-1);
    s.results = all;
    let res = s.preview?.scope ? all.scopes[s.preview.scope] : all;
    if (!res) throw Error('Add a reply before editing this list.');
    if (all.scopes && !s.preview?.scope)
      res = {
        ...all,
        requests: Object.fromEntries(Object.entries(all.requests).filter(([id]) => byId(g, id))),
      };
    if (isJournal(g)) return journalResult(root, g, s, res);
    const box = (label, text) => '<div class="try-box"><small>' + h(label) + '</small>' + h(text) + '</div>';
    let html = '<h3>Result</h3>';
    $('board-answers').hidden = !!res.rows && !Object.keys(res.requests).length;
    if (res.rows) html += recordResult(g, res);
    if (res.outputs && g.nodes.some((n) => ['note', 'suggest'].includes(n.type))) {
      html +=
        res.outputs.map((o) => box(byId(g, o.id).label, o.text)).join('') ||
        box(
          'No player message',
          res.scheduled ? 'Check the card results on the canvas.' : 'Waiting for the next scheduled reply.',
        );
    }
    if (res.values) {
      for (const n of g.nodes.filter((v) => v.type === 'panel')) {
        html +=
          '<div class="try-box"><small>' +
          h(n.label) +
          '</small>' +
          ports(n)
            .ins.filter((p) => n.links[p.key])
            .map((p) => {
              const reading = resolve(g, n.links[p.key]).node,
                key = reading.id,
                v = res.values[key];
              return (
                '<div class="between"><b>' +
                h(reading.label) +
                '</b><span>' +
                h(res.before[key] === v ? '' : res.before[key] + ' → ') +
                h(v) +
                '</span></div>' +
                (reading.type === 'number'
                  ? '<meter min="' + reading.min + '" max="' + reading.max + '" value="' + v + '"></meter>'
                  : '')
              );
            })
            .join('') +
          '</div>';
      }
      for (const n of g.nodes.filter((v) => v.type === 'narrator')) {
        const lines = ports(n)
          .ins.filter((p) => n.links[p.key])
          .map((p) => resolve(g, n.links[p.key]).node)
          .map((v) => v.label + ': ' + res.values[v.id]);
        html += box(n.label, lines.join('\n'));
      }
      res.traces ??= Object.fromEntries(Object.entries(res.values).map(([k, v]) => [k, String(v)]));
    }
    if (res.memory) {
      for (const [k, list] of Object.entries(res.memory))
        html += box(byId(g, k).label + ' · remembered', list.join('\n'));
    }
    for (const [id, prompt] of Object.entries(res.requests))
      html +=
        '<details class="graph-details"><summary>Preview request · ' +
        h(byId(g, id).label) +
        '</summary>' +
        box('Prompt', prompt) +
        '</details>';
    root.innerHTML = html;
    if (res.rows)
      for (const button of root.querySelectorAll('[data-edit-row]')) {
        button.onclick = () => {
          const row = res.rows.find((r) => r.id === button.dataset.editRow),
            current = s.turns[s.turn];
          s.turns.splice(++s.turn, 0, {
            ...emptyTurn(),
            player: current.player,
            place: current.place,
            clock: current.clock,
            edit: row.id,
            scope: s.preview?.scope,
            newValue: row.field2,
            pin: row.pin === 'yes',
          });
          s.scroll = 0;
          s.draw();
        };
      }
  } catch (e) {
    s.results = undefined;
    $('board-answers').hidden = !isJournal(g) && !!s.turns[s.turn]?.edit;
    root.innerHTML = '<p class="bad">' + h(e.message) + '</p>';
  }
}

export function boardView(context) {
  const { doc, state, edit, draw, offer } = context,
    g = doc.extensions[extension],
    s = state.board;
  s.draw = draw;
  const ui = widgets(),
    { button } = ui,
    n = byId(g, s.selected);
  const old = $('flow-inspector'),
    scroll = s.scroll ?? old?.scrollTop ?? 0;
  delete s.scroll;
  s.pin = null;
  if (!n && s.tab === 'Card') s.tab = 'Agent';
  function select(n) {
    s.selected = n?.id;
    s.tab = n ? 'Card' : 'Agent';
    s.scroll = 0;
    draw();
  }
  function remove(n) {
    if (!n) return;
    edit(() => {
      removeLinks(g, n.id);
      g.nodes.splice(g.nodes.indexOf(n), 1);
      s.selected = null;
      s.tab = 'Agent';
      s.scroll = 0;
    });
  }
  function add(type, copy) {
    if (g.nodes.length >= 48) {
      $('board-status').textContent = 'Use up to 48 cards.';
      return;
    }
    const view = $('flow-view'),
      id = fresh(g),
      source = byId(g, s.selected);
    const item = node(
      type,
      id,
      0,
      0,
      copy ? { ...structuredClone(copy), id, label: copy.label + ' copy' } : {},
    );
    if (copy) item.links = { ...copy.links };
    const base = item.label;
    for (let i = 2; g.nodes.some((n) => n.label === item.label); i++) item.label = base + ' ' + i;
    const parent = copy || source;
    item.x = parent
      ? parent.x + (copy ? 0 : nodeWidth + 70)
      : Math.round((view.clientWidth / 2 - s.x) / s.zoom - nodeWidth / 2);
    item.y = parent ? parent.y : Math.round((view.clientHeight / 2 - s.y) / s.zoom - nodeHeight(item) / 2);
    while (
      g.nodes.some(
        (n) =>
          Math.abs(n.x - item.x) < nodeWidth + 14 &&
          item.y < n.y + nodeHeight(n) + 18 &&
          n.y < item.y + nodeHeight(item) + 18,
      )
    )
      item.y += nodeHeight(item) + 22;
    edit(() => {
      g.nodes.push(item);
      g.next = Number(id.slice(1)) + 1;
      // Link only a single unambiguous required input of the selected card.
      if (source && !copy)
        for (const p of ports(item, g).ins.filter((p) => !p.optional)) {
          const options = ports(source)
            .outs.map((o) => endpoint(source.id, o.key))
            .filter((from) => compatible(g, from, item, p.key));
          if (options.length === 1) {
            wire(g, options[0], id, p.key);
            break;
          }
        }
      s.tab = 'Card';
      s.selected = id;
      s.scroll = 0;
      if (g.nodes.length === 1) s.zoom = null;
    });
    if (
      item.x * s.zoom + s.x < 0 ||
      (item.x + nodeWidth) * s.zoom + s.x > $('flow-view').clientWidth ||
      item.y * s.zoom + s.y < 0 ||
      (item.y + nodeHeight(item)) * s.zoom + s.y > $('flow-view').clientHeight
    )
      fit(g, s);
  }
  const ctx = { ...context, ui, g, s, select, remove, add, duplicate: (n) => add(n.type, n) };
  const open = () => {
    palette(ctx);
    const menu = $('studio-modal').querySelector('.card-menu'),
      search = menu.querySelector('input');
    const cards = [...menu.querySelectorAll('.pick-card')];
    search.oninput = () => {
      const q = search.value.trim().toLowerCase();
      for (const card of cards) card.hidden = !card.textContent.toLowerCase().includes(q);
      for (const header of menu.querySelectorAll('small')) {
        let card = header.nextElementSibling;
        while (card?.matches('.pick-card') && card.hidden) card = card.nextElementSibling;
        header.hidden = !card?.matches('.pick-card');
      }
      menu.querySelector('[role=status]').hidden = cards.some((card) => !card.hidden);
    };
    if (window.matchMedia('(pointer: fine)').matches) search.focus();
  };
  function expand() {
    const active = $('agent-studio').classList.toggle('board-focus');
    $('flow-expand').textContent = active ? 'Exit focus' : 'Focus';
    fit(g, s);
  }
  const tools =
    button('+ Add card', open, 'solid') +
    button(
      'Arrange',
      () =>
        edit(() => {
          arrange(g);
          s.zoom = null;
        }),
      'arrange',
    ).replace('>Arrange<', '>' + icon('layout') + 'Arrange<') +
    '<button id="flow-expand">' +
    ($('agent-studio').classList.contains('board-focus') ? 'Exit focus' : 'Focus') +
    '</button>';
  const zoom =
    button('−', () => zoomAt(s, 1 / 1.2), '', 'Zoom out') +
    '<span id="flow-scale"></span>' +
    button('+', () => zoomAt(s, 1.2), '', 'Zoom in') +
    button('Fit', () => fit(g, s), '', 'Fit all cards').replace('>Fit<', '>' + icon('fit') + '<');
  const scene = g.nodes.length
    ? ''
    : '<div class="board-welcome">' +
      icon('flow') +
      '<h2>Start your flow</h2><p>Connect scene data to a check, a memory or a message. Add a model only when you need one.</p>' +
      button('+ Add first card', open, 'solid') +
      '<small>Explore a working flow</small><div>' +
      button('Lucien’s System', () => offer(lucienBoard(), 'lucien'), 'outline') +
      button('Canon Guard', () => offer(guardBoard(), 'guard'), 'outline') +
      '</div></div>';
  const tabs = ['Card', 'Agent', 'Try']
    .map((t) =>
      button(
        t,
        () => {
          if (t === 'Card' && !n) {
            if (!g.nodes.length) {
              open();
              return;
            }
            s.selected = g.nodes[0].id;
          }
          s.tab = t;
          s.scroll = 0;
          draw();
        },
        s.tab === t ? 'is-active' : '',
      ),
    )
    .join('');
  const panel =
    s.tab === 'Agent' ? graphSettings(ctx) : s.tab === 'Try' ? sampleEditor(ctx) : cardSettings(ctx, n);
  ui.render(
    $('editor'),
    '<div class="flow-shell"><section class="canvas-pane" aria-label="Flow board"><header class="graph-bar"><div>' +
      icon('flow') +
      '<b>Flow</b><span id="board-title"></span></div>' +
      tools +
      '</header>' +
      '<div id="flow-view" tabindex="0" role="region" aria-label="Flow canvas"><div id="flow-world"></div>' +
      scene +
      '<div class="view-tools">' +
      zoom +
      '</div><div id="flow-hint">Drag cards or connect matching dots</div></div>' +
      '<div class="flow-footer"><button id="board-status"></button><span id="call-count"></span></div></section>' +
      '<aside class="card-side"><nav class="card-tabs">' +
      tabs +
      '</nav><div id="flow-inspector"><div class="stack">' +
      panel +
      '</div></div></aside></div>',
  );
  $('flow-expand').onclick = expand;
  s.fit = () => fit(g, s);
  $('board-status').onclick = () => {
    const first = s.issues[0];
    if (!first) return;
    if (first.id) {
      const target = byId(g, first.id);
      select(target);
      centerOn(s, target);
    } else select(null);
  };
  refreshBoard(doc, s);
  interact({ ...ctx, add: open });
  $('flow-inspector').scrollTop = scroll;
}
