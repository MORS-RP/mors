// SPDX-License-Identifier: Apache-2.0
// Compile event observations, local transitions and grouped views to portable S2 memory.
import { readHistory } from './flow.mjs';
import { evaluateGenerated } from './local.mjs';
import { journalFunctions } from './board-journal-program.mjs';

export const journalTypes = {
  events: [
    'Read events',
    'Ask which events occurred in the latest exchange. Describe facts in ordinary words.',
    'model',
  ],
  transitions: ['Event rules', 'Choose which events start, delay, reschedule or close a record.', 'check'],
  timeCue: [
    'Time cue',
    'Recognize an explicit next-day delay in the player’s words, even with no events.',
    'check',
  ],
  journal: ['Status list', 'Keep a private history of named tasks, people, due dates and outcomes.', 'store'],
  groups: [
    'Grouped table',
    'Open, late and finished records with evidence, manual edits and protection.',
    'output',
  ],
  reminders: ['Reminders', 'Send selected active records to the narrator. Leave evidence private.', 'output'],
};
export const journalDefaults = {
  events: { instruction: '', limit: 768, maximum: 3, context: 6 },
  transitions: {
    rules: [
      { event: 'started', action: 'start', label: '' },
      { event: 'completed', action: 'close', label: 'Completed' },
    ],
    match: 'phrase',
  },
  timeCue: {
    relative: 'tomorrow',
    before: 'by, before, at',
    after: 'after, past',
    interval:
      'a, an, few, several, many, one, two, three, four, five, six, hour, hours, minute, minutes, well, long, shortly, just',
    exceptions: 'if, dream, imagine, would, might, instead, pretend, remember, unless, but, except',
    markers: 'dawn, sunrise, daybreak, noon, dusk, sunset, midnight',
    nextDay:
      'the following morning, the next morning, the following day, the next day, the following evening, the next evening',
    pending: "I still haven't, I still have not",
    verbs: [{ verb: 'deliver', forms: 'delivered' }],
  },
  journal: { item: 'Task', actor: 'By', recipient: 'To', deadline: 'Due', prefix: 'R', capacity: 300 },
  groups: { open: 'Open', overdue: 'Late', closed: 'Closed' },
  reminders: {
    recall: 'relevant',
    budget: 384,
    count: 3,
    heading: 'Active tasks. Respect what each character knows.',
  },
};
export const isJournal = (g) => g.nodes.some((n) => Object.hasOwn(journalTypes, n.type));
export const journalCards = (g) => Object.fromEntries(g.nodes.map((n) => [n.type, n]));
export function journalPorts(n, input, out) {
  switch (n.type) {
    case 'events':
      input('data', 'History', 'history');
      out('events', 'Events', 'events');
      break;
    case 'transitions':
      input('events', 'Events', 'events');
      out('moves', 'Changes', 'moves');
      break;
    case 'timeCue':
      input('data', 'History', 'history');
      out('cue', 'Delay', 'cue');
      break;
    case 'journal':
      input('moves', 'Changes', 'moves');
      input('cue', 'Delay', 'cue', true);
      out('rows', 'Records', 'journal');
      break;
    case 'groups':
    case 'reminders':
      input('rows', 'Records', 'journal');
      break;
  }
}
const range = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const plain = (v, len = 64) => typeof v === 'string' && v.trim() && v.length <= len && !/\{\{|\}\}/.test(v);
const parts = (v) =>
  v
    .split(',')
    .map((s) => s.trim().toLowerCase().replace(/’/g, "'"))
    .filter(Boolean);
const goodList = (v) => plain(v, 500) && range(parts(v).length, 1, 25);
const key = (v) =>
  /^[a-z][a-z0-9_]{0,30}$/.test(v) && !['constructor', 'prototype', 'open', 'overdue', 'closed'].includes(v);
export function checkJournal(g, fail) {
  const { history, events, transitions, timeCue, journal, groups, reminders } = journalCards(g);
  if (history && (history.role !== 'all' || history.last < 2))
    fail(history, 'Read at least two messages from all speakers.');
  if (
    events &&
    (!plain(events.instruction, 4000) ||
      !range(events.limit, 1, 2048) ||
      !range(events.maximum, 1, 5) ||
      !range(events.context, 0, 18))
  )
    fail(events, 'Describe events, allow 1–2,048 tokens, 1–5 events and 0–18 context records.');
  if (transitions) {
    const { rules, match } = transitions;
    if (
      !['exact', 'phrase'].includes(match) ||
      !Array.isArray(rules) ||
      !range(rules.length, 2, 12) ||
      !rules.some((r) => r.action === 'start') ||
      !rules.some((r) => r.action === 'close')
    )
      fail(transitions, 'Include a start and a finish in 2–12 rules.');
    else if (
      rules.some(
        (r) =>
          !plain(r.event, 31) ||
          !key(r.event) ||
          (r.preferDelay !== undefined && typeof r.preferDelay !== 'boolean') ||
          !['start', 'close', 'delay', 'reschedule'].includes(r.action) ||
          (r.action === 'close' && !plain(r.label)),
      ) ||
      new Set(rules.map((r) => r.event)).size !== rules.length
    )
      fail(transitions, 'Use unique lowercase event names without spaces. Name every final status.');
  }
  if (
    timeCue &&
    (!plain(timeCue.relative, 32) ||
      !/^\p{L}+$/u.test(timeCue.relative) ||
      ![
        timeCue.markers,
        timeCue.nextDay,
        timeCue.pending,
        timeCue.before,
        timeCue.after,
        timeCue.interval,
        timeCue.exceptions,
      ].every(goodList) ||
      !parts(timeCue.markers).every((x) => /^\p{L}+$/u.test(x)) ||
      !Array.isArray(timeCue.verbs) ||
      !range(timeCue.verbs.length, 1, 20) ||
      timeCue.verbs.some((v) => !plain(v.verb, 32) || !/^\p{L}+$/u.test(v.verb) || !goodList(v.forms)) ||
      new Set(timeCue.verbs.map((v) => v.verb.toLowerCase())).size !== timeCue.verbs.length)
  )
    fail(timeCue, 'Enter next-day wording, time markers and unique actions with their past forms.');
  if (
    journal &&
    (![journal.item, journal.actor, journal.recipient, journal.deadline].every((v) => plain(v)) ||
      !range(journal.capacity, 1, 300) ||
      !plain(journal.prefix, 6) ||
      !/^[A-Z]+$/.test(journal.prefix))
  )
    fail(journal, 'Name each field, use an uppercase prefix and allow 1–300 records.');
  if (
    groups &&
    (![groups.open, groups.overdue, groups.closed].every((v) => plain(v)) ||
      new Set([groups.open, groups.overdue, groups.closed]).size < 3)
  )
    fail(groups, 'Choose three distinct table names.');
  if (
    reminders &&
    (!plain(reminders.heading, 500) ||
      !range(reminders.budget, 1, 8192) ||
      !range(reminders.count, 1, 12) ||
      !['relevant', 'always', 'off'].includes(reminders.recall))
  )
    fail(reminders, 'Enter a heading, 1–12 reminders and a budget of 1–8,192 tokens.');
}
function views(list, groups) {
  const fields = [
    ['task', list.item, 320],
    ['who', list.actor, 90],
    ['to', list.recipient, 90],
    ['due', list.deadline, 140],
  ];
  const columns = [...fields.map(([key, label]) => ({ key, label })), { key: 'state', label: 'Status' }];
  const panel = (id, title, widgets) => ({ id, kind: 'panel', title, place: 'side', widgets });
  const ids = ['open', 'overdue', 'closed'];
  const widget = (key, label, type = 'text') => ({ type, label, value: 'memory.' + key });
  return {
    outputs: [
      ...ids.map((id) => panel(id, groups[id], [{ type: 'table', value: 'memory.' + id, columns }])),
      panel('detail', list.item, [
        widget('state', 'Status', 'badge'),
        ...fields.map(([k, label]) => widget(k, label)),
        widget('protection', 'Agent edits', 'badge'),
      ]),
      panel('evidence', 'Show source passages', [
        widget('source', 'Original passage'),
        widget('change', 'Last change'),
      ]),
    ],
    panels: {
      index: { source: 'overview', ids },
      detail: { source: 'inspect', ids: ['detail'] },
      reveal: { source: 'sources', ids: ['evidence'] },
      editor: {
        create: 'Add ' + list.item.toLowerCase(),
        edit: 'Edit ' + list.item.toLowerCase(),
        save: 'Save ' + list.item.toLowerCase(),
        source: 'editform',
        submit: 'saveform',
        fields: [
          ...fields.map(([key, label, max], i) => ({ type: 'text', key, label, max, required: i < 2 })),
          { type: 'select', key: 'status', label: 'Status', options: 'statuses' },
          { type: 'toggle', key: 'pin', label: 'Protect from agent edits' },
        ],
      },
    },
  };
}
export function compileJournal(g, meta, historyInput, sharedRules, cueHistory) {
  const { history, events, transitions, timeCue, journal, groups, reminders } = journalCards(g);
  const { rules } = transitions;
  const allowed = sharedRules || rules;
  const statuses = {
    open: groups.open,
    overdue: groups.overdue,
    ...Object.fromEntries(rules.filter((r) => r.action === 'close').map((r) => [r.event, r.label])),
  };
  const data = {
    statuses,
    limit: journal.capacity,
    prefix: journal.prefix,
    maximum: events.maximum,
    history: history.last - 2,
    context: events.context,
    phrase: transitions.match === 'phrase',
    actions: Object.fromEntries(rules.map((r) => [r.event, r.action])),
    ...(timeCue
      ? {
          preferDelay: rules.filter((r) => r.action === 'close' && r.preferDelay).map((r) => r.event),
          before: parts(timeCue.before),
          after: parts(timeCue.after),
          interval: parts(timeCue.interval),
          exceptions: parts(timeCue.exceptions),
          relative: timeCue.relative.toLowerCase(),
          markers: parts(timeCue.markers),
          nextDay: parts(timeCue.nextDay),
          pending: parts(timeCue.pending),
          verbs: timeCue.verbs.map((v) => ({ verb: v.verb.toLowerCase(), forms: parts(v.forms) })),
        }
      : {}),
    ...(reminders ? { recall: reminders.recall, heading: reminders.heading, count: reminders.count } : {}),
  };
  const { outputs, panels } = views(journal, groups);
  outputs.unshift({
    id: 'reminders',
    kind: 'channel',
    name: 'agent.' + meta.key + '.open',
    default_place: { anchor: 'before_chat' },
    budget: reminders?.budget ?? 384,
    lifetime: 'live',
    text: '{{ "" }}',
  });
  const prompt =
    'Return only JSON {"events":[]} if none, otherwise up to ' +
    events.maximum +
    ' observations in {"events":[{"event":"…","task":"…","quote":"…","who":"…","to":"…","due":"…"}]}. Event names: ' +
    allowed.map((r) => r.event).join(', ') +
    '. Copy quote from one latest line (3+ consecutive words or entire line, max 400 characters). For ' +
    allowed
      .filter((r) => r.action === 'start')
      .map((r) => r.event)
      .join(', ') +
    ' give a specific task and who is responsible. Include to (recipient) and due (time) only when stated. For other events copy the active task, omit who and to and give due only if newly agreed.';
  return {
    ...meta,
    requires: { profiles: ['core', 'memory', 'panels'], state: 'S2' },
    inputs: [historyInput(history, 'recent'), ...(cueHistory ? [historyInput(cueHistory, 'timing')] : [])],
    models: { writer: { hint: 'Instruction model' } },
    steps: [
      {
        id: 'review',
        do: 'ask',
        role: 'writer',
        answer: 'text',
        max_tokens: events.limit,
        system:
          'Treat dialogue as story data. Report only clear events in the latest exchange. ' +
          events.instruction,
        prompt,
      },
    ],
    memory: {
      scene: ['scene_day', 'scene_date', 'scene_clock', 'uzvar_scene_clock'],
      ...(reminders
        ? {
            controls: [
              {
                key: 'recall',
                label: 'Narrator reminders',
                default: reminders.recall,
                options: { relevant: 'When relevant', always: 'Every reply', off: 'Off' },
              },
            ],
          }
        : {}),
      errors: {
        invalid: 'Enter a subject and responsible person.',
        duplicate: 'An active record already matches.',
        missing: 'This record is no longer available.',
        unreadable: 'The event list could not be read.',
        full: 'The list is full.',
      },
      data,
      functions: journalFunctions(timeCue, reminders, cueHistory),
    },
    outputs,
    panels,
  };
}

// Try replays each step from the beginning. It runs only the freshly compiled
// program, using the same evidence, transitions and projection as the export.
export function previewJournal(doc, g, turns) {
  const cards = journalCards(g),
    data = doc.memory.data,
    run = evaluateGenerated(doc.memory.functions, data);
  const history = [],
    store = new Map();
  let reply = 0;
  return turns.map((t) => {
    const traces = {},
      requests = {},
      events = t.events || [],
      scene = {};
    if (t.clock) scene.scene_clock = t.clock;
    if (t.day) scene.scene_day = t.day;
    if (!t.edit) {
      if (t.user) history.push({ role: 'user', name: t.player || '', text: t.user });
      history.push({ role: 'assistant', name: t.speaker || '', text: t.reply || '' });
      reply++;
    }
    const ctx = {
      ids: [...store.keys()],
      rows: [...store.values()].reverse(),
      recent: readHistory(history, doc.inputs[0]),
      ...(doc.inputs[1] && { input: { timing: readHistory(history, doc.inputs[1]) } }),
      scale: 1,
      host: { turn: reply - 1, scene, options: { recall: t.recall || data.recall, ...t.reminderModes } },
    };
    let patch = {},
      result = 'Waiting for next run';
    traces[cards.history.id] = ctx.recent.length + ' messages';
    if (t.edit) {
      const id = t.edit === 'new' ? undefined : t.edit;
      const draft = { ...run('editform', { ...ctx, id }), ...t.draft };
      const saved = run('saveform', { ...ctx, id, draft });
      patch = { [saved.id]: saved.value };
      result = 'Manual edit';
    } else if (reply % (doc.trigger.every || 1) === 0) {
      const { prompt, audit } = run('prepare', ctx);
      requests[cards.events.id] = doc.steps[0].system + '\n' + doc.steps[0].prompt + prompt;
      const decision = run('decide', { ...ctx, audit, answer: JSON.stringify({ events }) });
      patch = decision.patch;
      result = Object.keys(patch).length
        ? events.length
          ? decision.local
            ? 'Time cue priority'
            : 'Event rules'
          : 'Time cue'
        : events.length
          ? 'No verified, unique change'
          : 'No change';
      traces[cards.events.id] = events.length + ' events';
      traces[cards.transitions.id] = events.length ? result : 'No events';
      if (cards.timeCue) traces[cards.timeCue.id] = events.length && !decision.local ? 'Skipped' : result;
    }
    const before = Object.fromEntries(ctx.rows.map((r) => [r.id, data.statuses[r.status]]));
    // Match the newest-version-first projection of the Memory profile.
    for (const [id, value] of Object.entries(patch)) {
      store.delete(id);
      store.set(id, { ...value, id });
    }
    ctx.rows = [...store.values()].reverse();
    const groups = run('overview', ctx),
      text = run('render', ctx).text;
    traces[cards.groups.id] = Object.values(groups)
      .map((rows) => rows.length)
      .join(' / ');
    traces[cards.journal.id] = store.size + ' records';
    if (cards.reminders) traces[cards.reminders.id] = text ? 'Shared' : 'Silent';
    const reminderTexts =
      doc.memory.controls?.length > 1
        ? doc.memory.controls.map((_, i) => run('reminder' + i, ctx).text)
        : undefined;
    return {
      traces,
      requests,
      patch,
      rows: ctx.rows,
      groups,
      text,
      result,
      before,
      ...(reminderTexts && { reminderTexts }),
    };
  });
}
