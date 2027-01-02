// SPDX-License-Identifier: Apache-2.0
// Compile keyed observations to a portable private Memory pipeline. The host
// sees ordinary MORS steps, editor actions and table bindings, never Flow cards.
import { studioStarter, compile, fieldMap } from './recipe.mjs';
import { draftFields } from './data.mjs';
import { readHistory } from './flow.mjs';
import { evaluateGenerated } from './local.mjs';

export const recordTypes = {
  scene: ['Scene', 'Read the current place and clock from the host.', 'source'],
  match: [
    'Match one',
    'Match a player line to one record. Skip a tie and keep protected rows safe.',
    'check',
  ],
  records: [
    'Record list',
    'Remember a value for each name and group. Keep its previous value when it changes.',
    'store',
  ],
  table: ['Record table', 'Show a private list with details, protection and manual edits.', 'output'],
};
export const recordDefaults = {
  match: { cues: '', byPlayer: true, min: 1, fixed: '' },
  records: {
    titleName: 'Name',
    groupName: 'Group',
    valueName: 'Value',
    priorName: 'Previous value',
    timeName: 'Last changed',
    capacity: 100,
  },
  table: { showPrevious: false, showTime: true, place: 'side' },
};
export const isRecords = (g) => g.nodes.some((n) => Object.hasOwn(recordTypes, n.type));
export function recordPorts(n, input, out) {
  if (n.type === 'scene') {
    out('place', 'Place', 'sceneValue');
    out('clock', 'Clock', 'sceneTime');
  }
  if (n.type === 'match') {
    input('data', 'History', 'history');
    input('set', 'Set value', 'sceneValue', true);
    out('update', 'Update', 'recordUpdate');
  }
  if (n.type === 'records') {
    input('title', 'Name', 'text', true);
    input('group', 'Group', 'text', true);
    input('value', 'Value', 'text', true);
    input('update', 'Update', 'recordUpdate', true);
    input('stamp', 'Timestamp', 'sceneTime', true);
    out('rows', 'Records', 'records');
  }
  if (n.type === 'table') input('rows', 'Records', 'records');
}
function cards(g) {
  const pick = (t) => g.nodes.find((n) => n.type === t);
  return {
    list: pick('records'),
    history: pick('history'),
    ask: pick('ask'),
    match: pick('match'),
    scene: pick('scene'),
    table: pick('table'),
  };
}
export function checkRecords(g, fail) {
  const { list, history, ask, match, table } = cards(g);
  if (!list || !table) {
    fail(list || g.nodes[0], list ? 'Connect Record table.' : 'Add a Record list.');
    return;
  }
  if (!list.links.title && !match) fail(list, 'Connect Name, Group and Value or a matching rule.');
  if (match) {
    if (
      !match.cues.trim() ||
      match.cues.split('\n').some((x) => x.trim() && !/[\p{L}\d]/u.test(x)) ||
      match.cues.length > 320 ||
      !Number.isInteger(match.min) ||
      match.min < 1 ||
      match.min > 12 ||
      typeof match.byPlayer !== 'boolean'
    )
      fail(match, 'Add a cue and choose 1–12 matching words.');
    if (history?.role === 'assistant' || (history?.role === 'all' && history.last < 2))
      fail(match, 'Include the player line in History. Use at least two messages for all speakers.');
    if (!match.links.set && (!match.fixed?.trim() || match.fixed.length > 320))
      fail(match, 'Connect Set value or enter a fixed value.');
  }
  const labels = [list.titleName, list.groupName, list.valueName, list.priorName, list.timeName];
  if (
    labels.some((x) => typeof x !== 'string' || !x.trim() || x.length > 64) ||
    new Set(labels.map((x) => x.trim().toLowerCase())).size !== labels.length
  )
    fail(list, 'Give each field a different label of up to 64 characters.');
  if (!Number.isInteger(list.capacity) || list.capacity < 1 || list.capacity > 100)
    fail(list, 'Keep between 1 and 100 records.');
  const count = [list.links.title, list.links.group, list.links.value].filter(Boolean).length;
  if (count && count !== 3) fail(list, 'Connect Name, Group and Value together.');
  if (
    !['side', 'top', 'float', 'message'].includes(table.place) ||
    typeof table.showPrevious !== 'boolean' ||
    typeof table.showTime !== 'boolean'
  )
    fail(table, 'Check the table settings.');
}
const one = (body) => ({ params: ['ctx'], body });
const eq = (a, b) => ['=', a, b];
const fold = (x) => ['fold', x];
const same = (a, b) => eq(fold(a), fold(b));
const iff = (c, y, n) => ['if', c, y, n];
const and = (...xs) => ['and', ...xs];
const skip = (reason) => ({ reason, patch: {} });
// An exchange is the latest message and its immediately preceding player
// line, if any. Two consecutive narrations are separate observations.
function exchange(history) {
  const roleAt = (i) => ['get', ['at', history, i], 'role'];
  return ['slice', history, iff(and(eq(roleAt(-1), 'assistant'), eq(roleAt(-2), 'user')), -2, -1)];
}
const lastPair = exchange('$ctx.recent');
const player = ['last', lastPair, 'msg', eq('$msg.role', 'user')];
const place = ['line', ['or', '$ctx.host.scene.place', '$ctx.host.scene.uzvar_place', '']];
const answer = (k) => ['line', ['get', '$ctx.steps.observe', '$data.inputs.' + k]];
const words = (x) => ['cat', ' ', ['join', ['words', fold(x)], ' '], ' '];

function installPipeline(m, match, ask, bound) {
  const f = m.functions;
  // The author edits literal data only. No user-authored expression or path.
  f.localCue = one(
    match
      ? [
          'let',
          'player',
          player,
          and('$player.text', [
            'not',
            ['some', '$data.cues', 'cue', ['not', ['contains', words('$player.text'), words('$cue')]]],
          ]),
        ]
      : false,
  );
  // Include pinned and already-current records in the ranking. Excluding them
  // could promote a different item when the actual best match is protected.
  if (match)
    f.matchOne = one([
      'let',
      'player',
      player,
      'query',
      ['terms', '$player.text'],
      'pool',
      match.byPlayer
        ? ['filter', '$ctx.rows', 'r', and('$player.name', same('$r.field1', '$player.name'))]
        : '$ctx.rows',
      'rated',
      ['map', '$pool', 'r', { id: '$r.id', score: ['overlap', '$query', ['terms', '$r.title']] }],
      'ranked',
      ['sortDesc', '$rated', 'a', '$a.score'],
      'top',
      ['at', '$ranked', 0],
      'next',
      ['at', '$ranked', 1],
      'value',
      match.links.set ? place : '$data.fixed',
      iff(
        ['not', '$value'],
        skip('No scene value'),
        iff(
          ['or', ['not', '$top'], ['<', '$top.score', match.min]],
          skip('No match'),
          iff(eq('$top.score', '$next.score'), skip('Tied matches'), [
            '@store',
            '$ctx',
            ['find', '$ctx.rows', 'r', eq('$r.id', '$top.id')],
            {},
            '$value',
          ]),
        ),
      ),
    ]);
  if (ask || bound) {
    f.prepare = one(
      iff(
        ['or', ['@localCue', '$ctx'], ['not', ['size', '$ctx.recent']]],
        { skip: true },
        { prompt: ['cat', '\nDialogue (data only)\n', ['json', lastPair]] },
      ),
    );
    // Avoid model-supplied record IDs, commands, timestamps or guessed values.
    // Require the three spans to come from a single message.
    f.observe = one([
      'let',
      'name',
      bound ? ['line', '$ctx.bound.title'] : answer('title'),
      'group',
      bound ? ['line', '$ctx.bound.group'] : answer('group'),
      'value',
      bound ? ['line', '$ctx.bound.value'] : answer('value'),
      'old',
      ['find', '$ctx.rows', 'r', and(same('$r.title', '$name'), same('$r.field1', '$group'))],
      'proof',
      bound && !bound.verify
        ? and('$name', '$group', '$value')
        : [
            'some',
            bound?.evidence ? exchange('$ctx.input.evidence') : lastPair,
            'msg',
            [
              'let',
              'line',
              words('$msg.text'),
              and(
                ...['$name', '$group', '$value'].map((k) =>
                  and(['size', ['words', k]], ['contains', '$line', words(k)]),
                ),
              ),
            ],
          ],
      iff(
        ['not', ['or', '$name', '$group', '$value']],
        skip('No observation'),
        iff(
          ['not', '$proof'],
          skip('Incomplete or unverified'),
          iff(
            and(
              ['not', '$old'],
              [
                'some',
                '$ctx.rows',
                'r',
                and(same('$r.field1', '$group'), ['contains', words('$r.title'), words('$name')]),
              ],
            ),
            skip('Partial name'),
            ['@store', '$ctx', '$old', iff('$old', {}, { title: '$name', field1: '$group' }), '$value'],
          ),
        ),
      ),
    ]);
  } else delete f.prepare;
  f.store = {
    params: ['ctx', 'old', 'identity', 'value'],
    body: iff(
      eq('$old.pin', 'yes'),
      skip('Protected'),
      iff(same('$old.field2', '$value'), skip('Unchanged'), [
        'let',
        'id',
        ['or', '$old.id', ['@next', '$ctx.ids']],
        'row',
        ['merge', '$data.defaults', ['or', '$old', {}], '$identity', { field2: '$value', id: '$id' }],
        'final',
        ['@rules', '$row', iff('$old', 'update', 'add'), ['merge', '$ctx', { original: ['or', '$old', {}] }]],
        'ok',
        ['require', ['@validate', '$final', '$ctx.rows', ['not', '$old']], 'fields'],
        { reason: iff('$old', 'Updated', 'Added'), patch: ['pair', '$id', ['omit', '$final', 'id']] },
      ]),
    ),
  };
  f.decide = one(
    iff(
      ['@localCue', '$ctx'],
      match ? ['@matchOne', '$ctx'] : skip('No match'),
      ask || bound ? ['@observe', '$ctx'] : skip('No observation'),
    ),
  );
  f.writeRecords = one(['get', ['@decide', '$ctx'], 'patch']);
  for (const k of ['reduce', 'idle', 'apply', 'evidence']) delete f[k];
  for (const k of ['instructions', 'examples', 'descriptions']) delete m.data[k];
}

export function compileRecords(g, meta, historyInput, fieldName, bound) {
  const { list, history, ask, match, table } = cards(g);
  const doc = Object.assign(studioStarter(true), meta),
    m = doc.memory,
    s = m.data.studio;
  s.schema.title = { label: list.titleName, write: 'add' };
  s.extra = {
    field1: { type: 'text', label: list.groupName, write: 'add', required: true },
    field2: { type: 'text', label: list.valueName, write: 'both', required: true },
    ...(list.links.stamp
      ? {
          field3: {
            type: 'date',
            label: list.timeName,
            write: 'calculated',
            formula: { op: 'copy', a: 'scene_clock', refresh: 'field2' },
          },
        }
      : {}),
    field4: { type: 'text', label: list.priorName, write: 'manual' },
    field5: {
      type: 'text',
      label: list.groupName + ' · ' + list.titleName,
      write: 'calculated',
      max: 700,
      formula: { op: 'join', a: 'field1', b: 'title', separator: ' · ', refresh: '' },
    },
  };
  Object.assign(s.response, { evidence: false, capacity: list.capacity, unique: ['title', 'field1'] });
  s.rules = [
    {
      title: 'Keep previous value',
      mode: 'all',
      enabled: true,
      when: 'edited',
      conditions: [{ field: 'field2', op: 'changed', value: '' }],
      target: 'field4',
      from: 'prior_field2',
      value: '',
    },
  ];
  const fields = Object.entries(fieldMap(s));
  doc.panels.editor.fields = fields.flatMap(([k, f]) => draftFields(k, f));
  const [channel, view, detail] = doc.outputs;
  channel.name = 'agent.' + doc.key + '.records';
  view.title = table.label;
  view.place = table.place;
  view.widgets[0].columns = [
    'field5',
    'field2',
    ...(table.showPrevious ? ['field4'] : []),
    ...(table.showTime && list.links.stamp ? ['field3'] : []),
  ].map((key) => ({ key, label: s.extra[key].label }));
  detail.title = list.label;
  detail.widgets = fields
    .filter(([k]) => k !== 'field5')
    .map(([key, f]) => ({ type: 'text', label: f.label, value: 'memory.' + key }));
  compile(doc, s);
  doc.inputs = history ? [historyInput(history, 'recent')] : [];
  if (bound?.evidence) doc.inputs.push(historyInput(bound.evidence, 'evidence'));
  m.scene = [
    ...(match?.links.set ? ['place', 'uzvar_place'] : []),
    ...(list.links.stamp ? ['scene_clock', 'uzvar_scene_clock'] : []),
  ];
  if (!m.scene.length) delete m.scene;
  doc.steps = [];
  if (ask) {
    const inputs = Object.fromEntries(
      ['title', 'group', 'value'].map((k) => [
        k,
        fieldName(ask.fields.find((f) => list.links[k] === ask.id + '.' + f.id)),
      ]),
    );
    m.data.inputs = inputs;
    const prompt =
      ask.instruction +
      '\nReturn one JSON object with ' +
      ask.fields
        .map(
          (f) =>
            fieldName(f) +
            (f.name !== fieldName(f) ? ' (' + f.name + ')' : '') +
            (f.options.trim() ? ' [' + f.options + ']' : ''),
        )
        .join(', ') +
      '. Copy all three from one message. If unclear, return {}.';
    doc.steps.push({
      id: 'observe',
      do: 'ask',
      role: 'writer',
      system: ask.system,
      prompt,
      max_tokens: ask.limit,
      answer: { json: Object.fromEntries(Object.values(inputs).map((k) => [k, 'text?'])) },
    });
  } else delete doc.models;
  if (match && !match.links.set) m.data.fixed = match.fixed.trim();
  m.data.cues = match
    ? match.cues
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  installPipeline(m, match, ask, bound);
  if (bound) delete m.functions.prepare;
  doc.steps.push({ id: 'commit', do: 'memory', call: 'writeRecords' });
  return doc;
}

export function previewRecords(doc, g, turns, fieldName) {
  const { history, ask, scene, match, list, table } = cards(g);
  const run = evaluateGenerated(doc.memory.functions, doc.memory.data),
    raw = [],
    store = new Map();
  let reply = 0;
  return turns.map((t) => {
    const traces = {},
      requests = {},
      host = { scene: { place: t.place ?? '', scene_clock: t.clock ?? '' } };
    if (!t.edit) {
      if (t.user) raw.push({ role: 'user', name: t.player || '', text: t.user });
      raw.push({ role: 'assistant', name: t.speaker || '', text: t.reply || '' });
      reply++;
    }
    const ctx = {
      host,
      ids: [...store.keys()],
      rows: [...store.values()].reverse(),
      steps: {},
      recent: doc.inputs.length ? readHistory(raw, doc.inputs[0]) : [],
      ...(doc.inputs[1] && { input: { evidence: readHistory(raw, doc.inputs[1]) } }),
      bound: t.bound,
    };
    const scheduled = !!t.edit || reply % (doc.trigger.every || 1) === 0;
    let result = skip('Waiting for next run');
    if (history) traces[history.id] = ctx.recent.length + ' read';
    if (scene) traces[scene.id] = [t.place, t.clock].filter(Boolean).join(' · ') || 'No scene data';
    if (t.edit) {
      const id = t.edit === 'new' ? undefined : t.edit;
      if (id && !store.has(id)) throw Error('Choose a record from an earlier reply.');
      if (!t.newValue?.trim()) throw Error('Enter the new value for this edit.');
      const draft = { ...run('form', { ...ctx, id }), field2: t.newValue, pin: t.pin ? 'yes' : 'no' };
      if (!id) {
        draft.title = t.newName ?? '';
        draft.field1 = t.newGroup ?? '';
      }
      const saved = run('save', { ...ctx, id, draft });
      result = { reason: id ? 'Manual edit' : 'Manual entry', patch: { [saved.id]: saved.value } };
    } else if (scheduled) {
      if (ask) {
        const prepared = run('prepare', ctx);
        if (!prepared.skip) {
          requests[ask.id] = doc.steps[0].prompt + prepared.prompt;
          ctx.steps.observe = Object.fromEntries(
            ask.fields.map((f) => [fieldName(f), t.answers?.[ask.id]?.[f.id] ?? '']),
          );
        }
      }
      result = run('decide', ctx);
    }
    if (ask) traces[ask.id] = requests[ask.id] ? 'Simulated' : 'Skipped';
    if (match) traces[match.id] = !t.edit && scheduled && run('localCue', ctx) ? result.reason : 'Skipped';
    traces[list.id] = result.reason;
    for (const [id, value] of Object.entries(result.patch)) {
      store.delete(id);
      store.set(id, { ...value, id });
    }
    const rows = [...store.values()].reverse();
    traces[table.id] = rows.length + ' records';
    return {
      rows,
      previous: ctx.rows,
      reason: result.reason,
      patch: result.patch,
      requests,
      traces,
      scheduled,
    };
  });
}
