// SPDX-License-Identifier: Apache-2.0
// The visual compiler emits ordinary Memory expressions. Only static paths
// appear in these expressions. All authored text and vocabulary live in data.
const fn = (params, body) => ({ params: params.split(' '), body });
const one = (body) => fn('ctx', body);
const call = (name, ...args) => ['@' + name, ...args];
const matches = (a, b) => ['=', ['fold', a], ['fold', b]];
const active = (r) => call('active', r);
const fields = (src) =>
  Object.fromEntries(
    Object.entries({ who: 90, to: 90, task: 320, due: 140 }).map(([k, len]) => [
      k,
      ['cut', ['line', src + '.' + k], 0, len],
    ]),
  );
const once = (condition, value) => ['if', condition, value, {}];
const anchor = (old, due) => call('anchor', '$ctx', old, due);
function storage() {
  return {
    project: fn('versions', [
      'map',
      ['filter', '$versions', 'v', ['at', '$v.values', 0]],
      'v',
      ['merge', ['at', '$v.values', 0], { id: '$v.id' }],
    ]),
    active: fn('r', ['contains', ['list', 'open', 'overdue'], '$r.status']),
    lookup: one([
      'let',
      'r',
      ['find', '$ctx.rows', 'r', ['=', '$r.id', '$ctx.id']],
      'ok',
      ['require', '$r', 'missing'],
      '$r',
    ]),
    label: fn('r', ['merge', '$r', { state: ['get', '$data.statuses', '$r.status'] }]),
    overview: one([
      'let',
      'rows',
      ['map', '$ctx.rows', 'r', ['@label', '$r']],
      {
        open: ['filter', '$rows', 'r', ['=', '$r.status', 'open']],
        overdue: ['filter', '$rows', 'r', ['=', '$r.status', 'overdue']],
        closed: ['filter', '$rows', 'r', ['not', active('$r')]],
      },
    ]),
    inspect: one([
      'let',
      'r',
      ['@lookup', '$ctx'],
      [
        'merge',
        ['@label', '$r'],
        {
          protection: ['if', '$r.pin', 'Protected', 'Allowed'],
          canReveal: ['bool', ['or', '$r.source', '$r.change']],
        },
      ],
    ]),
    sources: one(['let', 'r', ['@lookup', '$ctx'], { source: '$r.source', change: '$r.change' }]),
    editform: one([
      'if',
      '$ctx.id',
      ['@lookup', '$ctx'],
      { task: '', who: '', to: '', due: '', status: 'open', pin: false },
    ]),
    next: fn('ids', [
      'cat',
      '$data.prefix',
      ['+', 1, ['reduce', '$ids', 0, 'n', 'id', ['max', '$n', ['sequence', '$id', '$data.prefix']]]],
    ]),
    duplicate: fn('r rows', [
      'some',
      '$rows',
      's',
      [
        'and',
        active('$s'),
        // Fresh observations in the same patch have no IDs yet.
        ['or', ['not', '$r.id'], ['!=', '$r.id', '$s.id']],
        ...['who', 'task', 'to'].map((k) => matches('$r.' + k, '$s.' + k)),
      ],
    ]),
    anchor: fn('ctx old due', [
      'if',
      ['=', '$old.due', '$due'],
      '$old.anchor',
      [
        'if',
        '$due',
        {
          turn: '$ctx.host.turn',
          day: '$ctx.host.scene.scene_day',
          date: '$ctx.host.scene.scene_date',
          clock: ['or', '$ctx.host.scene.scene_clock', '$ctx.host.scene.uzvar_scene_clock'],
        },
        null,
      ],
    ]),
    saveform: one([
      'let',
      'old',
      ['if', '$ctx.id', ['@lookup', '$ctx'], {}],
      'r',
      ['merge', '$old', fields('$ctx.draft'), { pin: '$ctx.draft.pin', status: '$ctx.draft.status' }],
      'ok',
      ['require', ['and', '$r.who', '$r.task', ['has', '$data.statuses', '$r.status']], 'invalid'],
      'space',
      ['require', ['or', '$ctx.id', ['<', ['size', '$ctx.rows'], '$data.limit']], 'full'],
      'unique',
      ['require', ['not', ['and', active('$r'), ['@duplicate', '$r', '$ctx.rows']]], 'duplicate'],
      {
        id: ['or', '$ctx.id', ['@next', '$ctx.ids']],
        value: ['merge', ['omit', '$r', 'id'], { anchor: anchor('$old', '$r.due') }],
      },
    ]),
  };
}
function context(reminders, cueHistory) {
  const terms = (rows) => ['terms', ['join', ['map', rows, 'm', '$m.text'], ' ']];
  const people = ['terms', ['cat', '$r.who', ' ', '$r.to', ' ', '$r.due']];
  const brief = { ...fields('$r'), deadlineSetAt: '$r.anchor' };
  return {
    rank: fn('rows terms', [
      'sortDesc',
      '$rows',
      'r',
      [
        '+',
        ['*', 3, ['overlap', '$terms', ['terms', '$r.task']]],
        ['overlap', '$terms', people],
        ['if', ['=', '$r.status', 'overdue'], 1, 0],
      ],
    ]),
    prepare: one([
      'let',
      'recent',
      [
        'map',
        ['slice', '$ctx.recent', ['-', 0, ['+', 2, ['ceil', ['*', '$data.history', '$ctx.scale']]]]],
        'm',
        {
          role: '$m.role',
          name: '$m.name',
          text: ['cut', '$m.text', ['-', 0, ['+', 360, ['ceil', ['*', 1200, '$ctx.scale']]]]],
        },
      ],
      'exchange',
      ['slice', '$recent', -2],
      'eligible',
      ['filter', '$ctx.rows', 'r', ['and', active('$r'), ['not', '$r.pin']]],
      'rows',
      [
        'slice',
        ['@rank', '$eligible', terms('$exchange')],
        0,
        ['ceil', ['*', '$data.context', '$ctx.scale']],
      ],
      {
        prompt: [
          'cat',
          '\nScene time: ',
          ['json', '$ctx.host.scene'],
          '\nTurn: ',
          ['json', '$ctx.host.turn'],
          [
            'if',
            ['size', '$rows'],
            ['cat', '\nActive subjects: ', ['json', ['map', '$rows', 'r', brief]]],
            '',
          ],
          [
            'if',
            ['>', ['size', '$recent'], 2],
            ['cat', '\nBackground: ', ['json', ['slice', '$recent', 0, -2]]],
            '',
          ],
          '\nLatest exchange: ',
          ['json', '$exchange'],
        ],
        audit: { exchange: '$exchange', ...(cueHistory && { timing: ['slice', '$ctx.input.timing', -2] }) },
      },
    ]),
    render: one(
      reminders
        ? [
            'let',
            'mode',
            ['or', '$ctx.host.options.recall', '$data.recall'],
            'terms',
            terms('$ctx.recent'),
            'items',
            [
              'filter',
              '$ctx.rows',
              'r',
              [
                'and',
                active('$r'),
                [
                  'or',
                  ['=', '$mode', 'always'],
                  ['=', '$r.status', 'overdue'],
                  ['overlap', '$terms', people],
                  ['overlap', '$terms', ['terms', '$r.task']],
                ],
              ],
            ],
            'lines',
            [
              'map',
              ['slice', ['@rank', '$items', '$terms'], 0, '$data.count'],
              'r',
              [
                'cat',
                '- ',
                '$r.who',
                ['if', '$r.to', ['cat', ' to ', '$r.to'], ''],
                ': ',
                '$r.task',
                ['if', '$r.due', ['cat', ' (as originally stated: ', '$r.due', ')'], ''],
                ['if', ['=', '$r.status', 'overdue'], ['cat', ' · ', ['fold', '$data.statuses.overdue']], ''],
              ],
            ],
            {
              text: [
                'if',
                ['and', ['!=', '$mode', 'off'], ['size', '$lines']],
                ['cat', '$data.heading', '\n', ['join', '$lines', '\n']],
                '',
              ],
            },
          ]
        : { text: '' },
    ),
  };
}
// Prefer the exact wording. A shorter subject must identify exactly one
// active row, including protected rows in the tie check.
function observations(timeCue) {
  const full = (s) => ['cat', ' ', ['join', ['words', ['fold', s]], ' '], ' '];
  return {
    evidence: fn('q exchange', [
      'let',
      'text',
      ['quotes', '$q'],
      [
        'and',
        '$text',
        ['<=', ['chars', '$q'], 400],
        [
          'some',
          '$exchange',
          'm',
          [
            'or',
            ['=', ['quotes', '$m.text'], '$text'],
            ['and', ['>=', ['size', ['words', '$text']], 3], ['contains', ['quotes', '$m.text'], '$text']],
          ],
        ],
      ],
    ]),
    match: fn('r rows', [
      'let',
      'people',
      [
        'filter',
        '$rows',
        's',
        [
          'and',
          active('$s'),
          ...['who', 'to'].map((k) => ['or', ['not', '$r.' + k], matches('$r.' + k, '$s.' + k)]),
        ],
      ],
      'exact',
      ['filter', '$people', 's', matches('$r.task', '$s.task')],
      'matches',
      [
        'if',
        ['or', ['size', '$exact'], ['not', '$data.phrase']],
        '$exact',
        [
          'filter',
          '$people',
          's',
          ['and', ['size', ['words', '$r.task']], ['contains', full('$s.task'), full('$r.task')]],
        ],
      ],
      ['if', ['=', ['size', '$matches'], 1], ['at', '$matches', 0], null],
    ]),
    move: fn('ctx old status due q', [
      'pair',
      '$old.id',
      [
        'merge',
        ['omit', '$old', 'id'],
        { status: '$status', due: '$due', anchor: anchor('$old', '$due'), change: '$q' },
      ],
    ]),
    observe: fn('ctx patch e', [
      'let',
      'r',
      fields('$e'),
      'q',
      ['trim', '$e.quote'],
      'a',
      ['get', '$data.actions', '$e.event'],
      [
        'if',
        [
          'and',
          '$a',
          '$r.task',
          ['@evidence', '$q', '$ctx.audit.exchange'],
          ...['task', 'who', 'to', 'due', 'quote', 'event'].map((k) => [
            'or',
            ['not', ['has', '$e', k]],
            ['string', '$e.' + k],
          ]),
          ...['task', 'who', 'to', 'due'].map((k) => [
            'or',
            ['not', '$e.' + k],
            ['=', '$r.' + k, ['line', '$e.' + k]],
          ]),
        ],
        [
          'if',
          ['=', '$a', 'start'],
          once(
            [
              'and',
              '$r.who',
              ['not', ['@duplicate', '$r', ['concat', '$ctx.rows', ['values', '$patch']]]],
              [
                'require',
                [
                  '<',
                  [
                    '+',
                    ['size', '$ctx.rows'],
                    ['size', ['filter', ['keys', '$patch'], 'k', ['not', ['contains', '$ctx.ids', '$k']]]],
                  ],
                  '$data.limit',
                ],
                'full',
              ],
            ],
            [
              'pair',
              ['@next', ['concat', '$ctx.ids', ['keys', '$patch']]],
              ['merge', '$r', { status: 'open', pin: false, anchor: anchor({}, '$r.due'), source: '$q' }],
            ],
          ),
          [
            'let',
            'old',
            ['@match', '$r', '$ctx.rows'],
            once(
              [
                'and',
                '$old',
                ['not', '$old.pin'],
                ['not', ['has', '$patch', '$old.id']],
                [
                  'or',
                  ['=', '$a', 'close'],
                  ['and', ['=', '$a', 'delay'], '$old.due', ['=', '$old.status', 'open']],
                  ['and', ['=', '$a', 'reschedule'], '$r.due', ['!=', '$r.due', '$old.due']],
                ],
              ],
              [
                '@move',
                '$ctx',
                '$old',
                ['if', ['=', '$a', 'close'], '$e.event', ['if', ['=', '$a', 'delay'], 'overdue', 'open']],
                ['if', ['=', '$a', 'reschedule'], '$r.due', '$old.due'],
                '$q',
              ],
            ),
          ],
        ],
        {},
      ],
    ]),
    reduce: one(['get', ['@decide', '$ctx'], 'patch']),
    decide: one([
      'let',
      'v',
      ['parse', '$ctx.answer'],
      'ok',
      [
        'require',
        [
          'and',
          ['not', '$ctx.limited'],
          ['array', '$v.events'],
          ['<=', ['size', '$v.events'], '$data.maximum'],
        ],
        'unreadable',
      ],
      'patch',
      ['reduce', '$v.events', {}, 'patch', 'e', ['merge', '$patch', ['@observe', '$ctx', '$patch', '$e']]],
      timeCue ? ['@resolve', '$ctx', '$patch', ['size', '$v.events']] : { patch: '$patch' },
    ]),
  };
}
// Relative story time only. A matching milestone alone is insufficient.
// Require a same-speaker admission about the same object in the same line.
function timing(cueHistory) {
  const exchange = cueHistory ? '$ctx.audit.timing' : '$ctx.audit.exchange';
  const recent = cueHistory ? exchange : '$ctx.recent';
  return {
    milestone: fn('due', [
      'let',
      'w',
      ['words', ['fold', '$due']],
      'parts',
      [
        'if',
        ['=', ['at', '$w', 0], '$data.relative'],
        ['slice', '$w', 1],
        ['if', ['=', ['at', '$w', -1], '$data.relative'], ['slice', '$w', 0, -1], ['list']],
      ],
      [
        'and',
        ['=', ['size', '$parts'], 2],
        ['contains', '$data.before', ['at', '$parts', 0]],
        ['contains', '$data.markers', ['at', '$parts', 1]],
        ['at', '$parts', 1],
      ],
    ]),
    passed: fn('text marker', [
      'let',
      'first',
      ['words', ['at', ['split', '$text', '.'], 0]],
      'after',
      ['index', '$first', 'w', ['contains', '$data.after', '$w']],
      [
        'some',
        '$data.nextDay',
        'phrase',
        [
          'let',
          'n',
          ['size', ['words', '$phrase']],
          [
            'and',
            [
              'or',
              ['=', ['cut', '$text', 0, 1], '*'],
              ['=', ['cut', '$text', 0, 1], ['cut', '$phrase', 0, 1]],
            ],
            ['=', ['join', ['slice', '$first', 0, '$n'], ' '], '$phrase'],
            ['>=', '$after', '$n'],
            ['<=', '$after', ['+', '$n', 3]],
            ['=', ['at', '$first', ['+', 1, '$after']], '$marker'],
            [
              'not',
              [
                'some',
                ['slice', '$first', '$n', '$after'],
                'v',
                ['not', ['contains', '$data.interval', '$v']],
              ],
            ],
          ],
        ],
      ],
    ]),
    pending: fn('text task', [
      'let',
      'v',
      ['find', '$data.verbs', 'v', ['=', '$v.verb', ['at', '$task', 0]]],
      'object',
      ['at', '$task', -1],
      [
        'and',
        '$v',
        ['>=', ['chars', '$object'], 3],
        ['not', ['some', ['words', '$text'], 'w', ['contains', '$data.exceptions', '$w']]],
        [
          'some',
          ['split', '$text', '.'],
          'sentence',
          [
            'some',
            '$data.pending',
            'cue',
            [
              'let',
              'tail',
              ['at', ['split', '$sentence', ['cat', '$cue', ' ']], 1],
              'words',
              ['words', '$tail'],
              [
                'and',
                ['contains', '$v.forms', ['at', '$words', 0]],
                ['=', ['at', '$words', -1], '$object'],
                ['<=', ['size', '$words'], 6],
              ],
            ],
          ],
        ],
      ],
    ]),
    missed: fn('r m', [
      'let',
      'marker',
      ['@milestone', '$r.due'],
      'text',
      ['quotes', '$m.text'],
      [
        'and',
        '$marker',
        matches('$r.who', '$m.name'),
        ['@passed', '$text', '$marker'],
        ['@pending', '$text', ['words', ['fold', '$r.task']]],
      ],
    ]),
    // A user-selected outcome can yield to verified local timing evidence.
    // Both branches must identify the same record. Never touch another event.
    resolve: fn('ctx patch count', [
      'if',
      ['not', '$count'],
      { patch: ['@fallback', '$ctx'] },
      [
        'if',
        ['some', ['values', '$patch'], 'v', ['contains', '$data.preferDelay', '$v.status']],
        [
          'let',
          'late',
          ['@fallback', '$ctx'],
          'id',
          ['at', ['keys', '$late'], 0],
          'entry',
          ['get', '$patch', '$id'],
          [
            'if',
            ['and', '$entry', ['contains', '$data.preferDelay', '$entry.status']],
            { patch: ['merge', '$patch', '$late'], local: true },
            { patch: '$patch' },
          ],
        ],
        { patch: '$patch' },
      ],
    ]),
    fallback: one([
      'let',
      'm',
      ['at', exchange, 0],
      once(
        [
          'and',
          ['=', ['size', exchange], 2],
          ['=', '$m.role', 'user'],
          ['<=', ['chars', '$m.text'], 400],
          ['=', '$m.text', ['get', ['at', recent, -2], 'text']],
        ],
        [
          'let',
          'matched',
          ['filter', '$ctx.rows', 'r', ['and', active('$r'), '$r.due', ['@missed', '$r', '$m']]],
          'r',
          ['at', '$matched', 0],
          once(
            ['and', ['=', ['size', '$matched'], 1], ['not', '$r.pin'], ['=', '$r.status', 'open']],
            ['@move', '$ctx', '$r', 'overdue', '$r.due', '$m.text'],
          ),
        ],
      ),
    ]),
  };
}
export function journalFunctions(timeCue, reminders, cueHistory) {
  const functions = {
    ...storage(),
    ...context(reminders, cueHistory),
    ...observations(timeCue),
    ...(timeCue ? timing(cueHistory) : {}),
  };
  return functions;
}
