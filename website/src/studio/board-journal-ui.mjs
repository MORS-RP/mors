// SPDX-License-Identifier: Apache-2.0
import { escape as h } from './ui.mjs';
import { journalCards, journalDefaults } from './board-journal.mjs';
const modes = { relevant: 'When relevant', always: 'Every reply', off: 'Off' };
export function journalSettings(n, { ui, edit }, { field, integer, choice, toggle }) {
  const repeat = (items, label, limit, item, make) =>
    items
      .map(
        (o, i) =>
          '<div class="try-box stack"><div class="between"><b>' +
          label +
          ' ' +
          (i + 1) +
          '</b>' +
          ui.button(
            'Remove',
            () => edit(() => items.splice(i, 1)),
            'tiny',
            'Remove ' + label + ' ' + (i + 1),
          ) +
          '</div>' +
          make(o, i + 1) +
          '</div>',
      )
      .join('') +
    (items.length < limit
      ? ui.button('+ ' + label, () => edit(() => items.push({ ...item })), 'outline')
      : '');
  switch (n.type) {
    case 'events':
      return (
        field(n, 'instruction', 'What happened in the story?', {
          rows: 7,
          placeholder: 'Describe when each event happens. Use the names from Event rules.',
        }) +
        '<p>Each observation includes a subject and an exact passage. The model can also identify the people involved and an agreed time. Flow handles IDs and changes.</p>' +
        integer(n, 'maximum', 'Events per reply') +
        integer(n, 'context', 'Active subjects shown to model') +
        '<p>Set this to zero to share dialogue and scene time only. Pinned records and stored quotes stay private.</p>' +
        integer(n, 'limit', 'Maximum reply tokens')
      );
    case 'transitions':
      return (
        choice(n, 'match', 'Match the subject by', {
          phrase: 'Exact name or unique phrase',
          exact: 'Exact name only',
        }) +
        '<p>Give each event a short name using lowercase letters. Only one active record can match a change. Protected records count in ties. With Time cue connected you can give verified delays priority over specific outcomes.</p>' +
        repeat(
          n.rules,
          'Rule',
          12,
          { event: '', action: 'close', label: '' },
          (r, i) =>
            field(r, 'event', 'Event ' + i) +
            choice(r, 'action', 'Action ' + i, {
              start: 'Start a record',
              delay: 'Mark late',
              reschedule: 'Move deadline and reopen',
              close: 'Finish the record',
            }) +
            (r.action === 'close'
              ? field(r, 'label', 'Outcome ' + i) +
                toggle(r, 'preferDelay', 'Prefer a matching delay over this outcome')
              : ''),
        )
      );
    case 'timeCue':
      return (
        '<p>Check for a next-day time jump and an admission from the same person. Runs on empty reviews and outcomes selected in Event rules. Use the same time marker in the deadline and the passage. Enter alternatives separated by commas.</p>' +
        field(n, 'relative', 'Next-day word') +
        field(n, 'markers', 'Time markers', { rows: 2 }) +
        field(n, 'nextDay', 'Starts the passage', { rows: 3 }) +
        field(n, 'pending', 'Unfinished action starts with', { rows: 2 }) +
        '<details class="graph-details"><summary>Time and uncertainty words</summary><div class="stack">' +
        field(n, 'before', 'Before the time marker') +
        field(n, 'after', 'Time has passed') +
        field(n, 'interval', 'Allowed interval words', { rows: 3 }) +
        field(n, 'exceptions', 'Skip if any word appears', { rows: 3 }) +
        '</div></details>' +
        '<p>Match the first verb and the last object word of the task. For “deliver the letter”, “I still haven’t delivered the letter” qualifies.</p>' +
        repeat(
          n.verbs,
          'Verb',
          20,
          { verb: '', forms: '' },
          (v, i) => field(v, 'verb', 'Task verb ' + i) + field(v, 'forms', 'Accepted past forms ' + i),
        )
      );
    case 'journal':
      return (
        field(n, 'item', 'Subject label') +
        field(n, 'actor', 'Responsible person') +
        field(n, 'recipient', 'Recipient label') +
        field(n, 'deadline', 'Time label') +
        field(n, 'prefix', 'Record prefix') +
        integer(n, 'capacity', 'Maximum records') +
        '<p>Active records are unique by person, recipient and subject. Only a change of deadline resets its time reference.</p>'
      );
    case 'groups':
      return (
        field(n, 'open', 'Active tab') +
        field(n, 'overdue', 'Late tab') +
        field(n, 'closed', 'Finished tab') +
        '<p>Open a record to edit or protect it. Original and latest passages are revealed on request.</p>'
      );
    case 'reminders':
      return (
        choice(n, 'recall', 'Share with narrator', modes) +
        field(n, 'heading', 'Narrator instruction', { rows: 4 }) +
        integer(n, 'count', 'Maximum reminders') +
        integer(n, 'budget', 'Token budget') +
        '<p>Relevant mode includes late records. Completed records and source passages stay out of reminders.</p>'
      );
    default:
      return '';
  }
}
function statuses(g) {
  const { groups, transitions } = journalCards(g);
  return {
    open: groups?.open || 'Open',
    overdue: groups?.overdue || 'Late',
    ...Object.fromEntries(
      (transitions?.rules || []).filter((r) => r.action === 'close').map((r) => [r.event, r.label]),
    ),
  };
}
export function journalEditor(ctx, update) {
  const { s, ui, g } = ctx,
    { button, label, input, select } = ui,
    t = s.turns[s.turn];
  const { events, transitions, journal = journalDefaults.journal, reminders } = journalCards(g);
  const go = (i) => {
    s.turn = i;
    s.scroll = 0;
    ctx.draw();
  };
  const add = (values) => {
    s.turns.splice(s.turn + 1, 0, {
      player: t.player || 'Lea',
      speaker: t.speaker || 'Ada',
      day: t.day,
      clock: t.clock,
      events: [],
      ...(values.edit && { scope: ctx.scope }),
      ...values,
    });
    go(s.turn + 1);
  };
  const write = (o, k, title, rows = 0) =>
    label(
      title,
      input(
        title,
        o[k] || '',
        (v) => {
          o[k] = v;
          update();
        },
        { rows },
      ),
    );
  const choice = (o, k, title, opts, redraw = false) =>
    label(
      title,
      select(title, opts, o[k], (v) => {
        o[k] = v;
        redraw ? ctx.draw() : update();
      }),
    );
  let html =
    '<div class="between"><b>Step ' +
    (s.turn + 1) +
    ' of ' +
    s.turns.length +
    '</b>' +
    button('+ Reply', () => add({}), 'outline') +
    button('+ Record', () => add({ edit: 'new', draft: { status: 'open', pin: false } }), 'outline') +
    '</div><div class="turns">' +
    s.turns
      .map((v, i) =>
        button(String(i + 1), () => go(i), s.turn === i ? 'solid' : 'outline', 'Reply ' + (i + 1)),
      )
      .join('') +
    '</div>' +
    '<p>Local replay · No model calls. Test data stays out of the export.</p><div id="board-preview" aria-live="polite"></div><div id="board-answers" class="stack">';
  if (t.edit) {
    const draft = (t.draft ??= { status: 'open', pin: false });
    html +=
      '<b>' +
      (t.edit === 'new' ? 'Add a test record' : 'Edit ' + h(t.edit)) +
      '</b>' +
      write(draft, 'task', journal.item) +
      write(draft, 'who', journal.actor) +
      write(draft, 'to', journal.recipient) +
      write(draft, 'due', journal.deadline) +
      choice(draft, 'status', 'Status', statuses(g)) +
      ui.toggle('Protect from agent edits', draft.pin, (v) => {
        draft.pin = v;
        update();
      });
  } else {
    html +=
      '<small>Story</small><div class="graph-pair">' +
      write(t, 'player', 'Player name') +
      write(t, 'speaker', 'Character name') +
      '</div>' +
      write(t, 'user', 'Player', 3) +
      write(t, 'reply', 'Narration', 2);
    const choices = Object.fromEntries((transitions?.rules || []).map((r) => [r.event, r.event]));
    const observed = ctx.readerKey ? t.observations[ctx.readerKey] : (t.events ??= []);
    html +=
      '<div class="between"><b>Simulated events</b>' +
      (observed.length < (events?.maximum || 0)
        ? button(
            '+ Event',
            () => {
              observed.push({ event: Object.keys(choices)[0] });
              ctx.draw();
            },
            'outline',
          )
        : '') +
      '</div>';
    if (!observed.length) html += '<p>No events from the model. Any connected time rule still runs.</p>';
    for (const [i, e] of observed.entries()) {
      const rule = transitions?.rules.find((r) => r.event === e.event);
      html +=
        '<div class="try-box stack">' +
        choice(
          e,
          'event',
          'Event ' + (i + 1),
          { ...(!rule ? { '': 'Choose an event' } : {}), ...choices },
          true,
        ) +
        write(e, 'task', journal.item) +
        '<div class="graph-pair">' +
        write(e, 'who', journal.actor) +
        write(e, 'to', journal.recipient) +
        '</div>' +
        (['start', 'reschedule'].includes(rule?.action) ? write(e, 'due', journal.deadline) : '') +
        write(e, 'quote', 'Exact passage', 2) +
        button(
          'Remove event',
          () => {
            observed.splice(i, 1);
            ctx.draw();
          },
          'tiny',
        ) +
        '</div>';
    }
  }
  html +=
    '<div class="graph-pair">' + write(t, 'day', 'Scene day') + write(t, 'clock', 'Scene clock') + '</div>';
  if (reminders) {
    const cards = ctx.reminderCards ?? [reminders];
    const selections = ctx.scope ? ((t.recalls ??= {})[ctx.scope] ??= {}) : t;
    for (const [i, n] of cards.entries()) {
      html += choice(
        selections,
        cards.length === 1 ? 'recall' : 'recall' + i,
        cards.length === 1 ? 'Narrator reminders' : n.label,
        {
          '': 'Default · ' + modes[n.recall],
          ...modes,
        },
      );
    }
  }
  return (
    html +
    '</div>' +
    (s.turns.length > 1
      ? button(
          'Remove step',
          () => {
            s.turns.splice(s.turn, 1);
            go(Math.max(s.turn - 1, 0));
          },
          'tiny',
        )
      : '')
  );
}
export function journalResult(root, g, s, res) {
  const { groups } = journalCards(g),
    t = s.turns[s.turn];
  const entries = Object.entries(res.groups);
  let html =
    '<div class="between"><b>' +
    h(res.result) +
    '</b><small>' +
    Object.keys(res.patch).length +
    ' changed</small></div>' +
    (res.result === 'Time cue priority'
      ? '<p>Local evidence of a delay took priority over a proposed outcome for the same record.</p>'
      : res.result === 'Time cue'
        ? '<p>No events reported. The speaker, missed time and unfinished action match one record.</p>'
        : res.result === 'No verified, unique change'
          ? '<p>Check the exact passage and the subject. A duplicate, a protected row or more than one match will keep the list unchanged.</p>'
          : '') +
    '<div class="journal-counts">' +
    entries.map(([key, rows]) => '<b>' + h(groups[key]) + ' · ' + rows.length + '</b>').join('') +
    '</div>';
  for (const [, rows] of entries)
    for (const r of rows) {
      const changed = Object.hasOwn(res.patch, r.id);
      html +=
        '<div class="try-box record-sample' +
        (changed ? ' just-saved' : '') +
        '"><div class="between"><small>' +
        h(r.id) +
        ' · ' +
        (res.before[r.id] && res.before[r.id] !== r.state ? h(res.before[r.id]) + ' → ' : '') +
        h(r.state) +
        (r.pin ? ' · Protected' : '') +
        '</small><button type="button" class="tiny" data-journal="' +
        h(r.id) +
        '" aria-label="Edit ' +
        h(r.id) +
        '">Edit</button></div><b>' +
        h(r.task) +
        '</b><div>' +
        h(r.who) +
        (r.to ? ' → ' + h(r.to) : '') +
        (r.due ? ' · ' + h(r.due) : '') +
        '</div>' +
        (r.source || r.change
          ? '<details><summary>Source passages</summary>' +
            [
              ['Original', r.source],
              ['Latest change', r.change],
            ]
              .filter(([, v]) => v)
              .map(([k, q]) => '<p><b>' + k + '</b> · ' + h(q) + '</p>')
              .join('') +
            '</details>'
          : '') +
        '</div>';
    }
  if (g.nodes.some((n) => n.type === 'reminders'))
    html +=
      '<details class="graph-details"><summary>Narrator reminders</summary><div class="try-box">' +
      h(res.text || 'Silent') +
      '</div></details>';
  for (const v of Object.values(res.requests))
    html +=
      '<details class="graph-details"><summary>Model request</summary><div class="try-box">' +
      h(v) +
      '</div></details>';
  root.innerHTML = html;
  for (const b of root.querySelectorAll('[data-journal]'))
    b.onclick = () => {
      const { id, task, who, to, due, status, pin } = res.rows.find((row) => row.id === b.dataset.journal);
      s.turns.splice(++s.turn, 0, {
        player: t.player,
        speaker: t.speaker,
        day: t.day,
        clock: t.clock,
        edit: id,
        scope: s.preview?.scope,
        draft: { task, who, to, due, status, pin },
      });
      s.scroll = 0;
      s.draw();
    };
}
