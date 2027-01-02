// SPDX-License-Identifier: Apache-2.0
import {
  computed,
  calculationOrder,
  calculatedValue,
  scanning,
  historical,
  triggers,
  eventKinds,
} from './calculations.mjs';
import { conditionsFor } from './data.mjs';
import { compileNarrator } from './story-engine.mjs';
import { allowed, automatic, modelFields, contractText, actionsFor, literal } from './data.mjs';
const fn = (params, body) => ({ params, body });
const unary = (body) => fn(['ctx'], body);
const dict = (items, map) => Object.fromEntries(Object.entries(items).map(([k, f]) => [k, map(k, f)]));
const all = (...xs) => (xs.length ? ['and', ...xs] : true);
const either = (...xs) => (xs.length ? ['or', ...xs] : false);
const call = (name, ...args) => ['@' + name, ...args];
const has = (x, key) => ['has', x, key];
const get = (x, key) => ['get', x, key];
const equal = (a, b) => ['=', a, b];
const iff = (c, y, n) => ['if', c, y, n];
const requireValue = (x, error = 'invalid') => ['require', x, error];
const words = (x) => ['fold', x];
const safeText = (x, max) => all(['string', x], ['<=', ['chars', x], max]);
const blank = (x) => equal(words(x), '');
const active = (r) => ['contains', ['list', 'open', 'overdue'], r + '.status'];
const plain = (f, x) => (f.type === 'text' || f.type === 'date' ? ['line', x] : x);
const nonempty = (f, x) =>
  f.type === 'object'
    ? either(...f.properties.map((p) => ['not', blank(get(x, p))]))
    : f.type === 'list'
      ? ['>', ['size', x], 0]
      : ['text', 'date'].includes(f.type)
        ? ['not', blank(x)]
        : true;
function valid(k, f, x) {
  if (f.options) return ['contains', '$data.choices.' + k, x];
  if (f.type === 'boolean') return either(equal(x, true), equal(x, false));
  if (f.type === 'number') return ['integer', x];
  if (f.type === 'object')
    return all(
      ['object', x],
      equal(['size', ['keys', x]], f.properties.length),
      ...f.properties.map((p) => safeText(get(x, p), f.max)),
    );
  if (f.type === 'list')
    return all(
      ['array', x],
      ['<=', ['size', x], f.count],
      [
        'not',
        [
          'some',
          x,
          'item',
          [
            'not',
            all(
              safeText('$item', f.max),
              ['not', ['contains', '$item', '\n']],
              ['not', ['contains', '$item', '\r']],
              ['not', blank('$item')],
            ),
          ],
        ],
      ],
    );
  return safeText(x, f.max);
}
function scene(key) {
  if (key === 'turn') return ['coalesce', '$ctx.host.turn', 0];
  if (key === 'player_name')
    return [
      'coalesce',
      get(['last', ['slice', '$ctx.recent', -2], 'm', equal('$m.role', 'user')], 'name'),
      '',
    ];
  if (key === 'player_line')
    return get(['last', ['slice', '$ctx.recent', -2], 'm', equal('$m.role', 'user')], 'text');
  if (key === 'speaker') return get(['at', '$ctx.recent', -1], 'name');
  if (key === 'exchange') return get(['at', '$ctx.recent', -1], 'text');
  const value = '$ctx.host.scene.' + key;
  return ['place', 'scene_clock'].includes(key)
    ? either(value, '$ctx.host.scene.uzvar_' + key, '')
    : ['coalesce', value, ''];
}
function predicate(fields, c, ref) {
  const f = fields[c.field],
    x = f ? '$r.' + c.field : scene(c.field),
    v = c.other ? (fields[c.other] ? '$r.' + c.other : scene(c.other)) : get(ref, 'value');
  if (historical(c))
    return all('$ctx.original.id', [
      c.op === 'changed' ? '!=' : '=',
      ['json', x],
      ['json', '$ctx.original.' + c.field],
    ]);
  if (c.op === 'empty') return f?.type === 'list' ? equal(['size', x], 0) : blank(x);
  if (['before', 'after'].includes(c.op)) {
    const a = ['minutes', x],
      b = ['minutes', v];
    return all(['integer', a], ['integer', b], [c.op === 'before' ? '<' : '>', a, b]);
  }
  const cmp = { is: '=', not: '!=', lt: '<', gt: '>', contains: 'contains' }[c.op];
  if (c.other) {
    if (f?.type === 'number' || f?.type === 'boolean') return [cmp, x, v];
    const hit =
      f?.type === 'list' ? ['some', x, 'item', equal(words('$item'), words(v))] : [cmp, words(x), words(v)];
    return all(words(v), ...(f?.type === 'list' ? [] : [words(x)]), hit);
  }
  if (f?.type === 'number') return [cmp, x, ['+', v]];
  if (f?.type === 'boolean') return [cmp, x, equal(v, 'true')];
  if (f?.type === 'list') return ['some', x, 'item', equal(words('$item'), words(v))];
  return [cmp, words(x), words(v)];
}
function match(fields, g, ref) {
  return [
    g.mode === 'all' ? 'and' : 'or',
    ...g.conditions.map((c, i) => predicate(fields, c, ['at', get(ref, 'conditions'), i])),
    ...(g.groups ?? []).map((child, i) => match(fields, child, ['at', get(ref, 'groups'), i])),
  ];
}
const refField = (key, f) =>
  f.type === 'number' ? ['+', key] : f.type === 'boolean' ? equal(key, 'true') : key;
// Match against one snapshot per reply. A tied score never falls back to memory order.
function selectionProgram(rule, i, fields) {
  const x = rule.pick;
  const eligible = [
    'filter',
    '$pool',
    'r',
    all(
      ...(rule.scope ? [['contains', get('$ctx.audit.scopes', rule.scope), '$r.id']] : []),
      rule.always ? true : match(fields, rule, '$rule'),
    ),
  ];
  const query =
    x.text === 'both_lines' ? ['cat', scene('player_line'), ' ', scene('exchange')] : scene(x.text);
  const score =
    x.mode === 'only'
      ? 1
      : [
          'overlap',
          '$query',
          [
            'terms',
            [
              'cat',
              ...x.fields.flatMap((k) => [
                ' ',
                fields[k].type === 'list' ? ['join', '$r.' + k, ' '] : '$r.' + k,
              ]),
            ],
          ],
        ];
  return fn(
    ['ctx', 'pool'],
    [
      'let',
      'rule',
      ['at', '$data.studio.rules', i],
      'query',
      x.mode === 'only' ? ['list'] : ['terms', query],
      'rated',
      ['map', eligible, 'r', { id: '$r.id', score }],
      'ranked',
      ['sortDesc', '$rated', 'a', '$a.score'],
      'top',
      ['at', '$ranked', 0],
      'runner',
      ['at', '$ranked', 1],
      'enough',
      ['>=', '$top.score', x.mode === 'only' ? 1 : x.min],
      'tied',
      all('$runner', equal('$runner.score', '$top.score')),
      {
        id: iff(all('$enough', ['not', '$tied']), '$top.id', ''),
        count: ['size', '$rated'],
        score: ['coalesce', '$top.score', 0],
        tie: ['bool', all('$enough', '$tied')],
      },
    ],
  );
}
function buildCalculations(fields, functions) {
  const chain = [];
  const order = calculationOrder(fields);
  let row = '$input';
  for (const k of order) {
    const f = fields[k],
      watch = f.formula.refresh;
    const value = calculatedValue(f, k, (key) => (Object.hasOwn(fields, key) ? row + '.' + key : scene(key)));
    const refresh =
      watch === 'create'
        ? false
        : watch
          ? ['!=', ['json', row + '.' + watch], ['json', '$ctx.original.' + watch]]
          : true;
    const result = watch
      ? iff(either(['not', '$ctx.original.id'], refresh), value, '$ctx.original.' + k)
      : value;
    chain.push(k, ['merge', row, { [k]: result }]);
    row = '$' + k;
  }
  if (chain.length) functions.studioCompute = fn(['input', 'ctx'], ['let', ...chain, row]);
}
function staged(source, fields) {
  return (
    Object.values(fields).some(computed) ||
    source.rules.some(
      (r) =>
        Object.hasOwn(triggers, r.when) ||
        r.pick ||
        conditionsFor(r).some(historical) ||
        actionsFor(r).some((a) => a.from?.startsWith('prior_')),
    )
  );
}
function selectedEvent(when) {
  if (when === 'idle') return all(equal('$event', 'scan'), '$ctx.empty');
  return eventKinds[when]
    ? either(...eventKinds[when].map((e) => equal('$event', e)))
    : equal('$event', when);
}
function scans(source, functions) {
  const picks = {};
  source.rules.forEach((r, i) => {
    if (!r.pick || !r.enabled) return;
    const lookup = call('studioPick' + i, '$ctx', '$pool');
    picks['pick' + i] = r.when === 'idle' ? iff('$empty', lookup, {}) : lookup;
  });
  functions.studioScan = fn(
    ['ctx', 'initial', 'empty'],
    [
      'let',
      'pool',
      ['filter', '$ctx.rows', 'row', all(['!=', '$row.pin', 'yes'], ['not', has('$initial', '$row.id')])],
      'picks',
      picks,
      // Apply each validated update exactly once, including rows changed by the model.
      'base',
      ['merge', '$ctx', { empty: '$empty', picks: '$picks' }],
      [
        'reduce',
        '$pool',
        '$initial',
        'patch',
        'row',
        [
          'let',
          'out',
          call('rules', '$row', 'scan', ['merge', '$base', { original: '$row' }]),
          iff(equal(['json', '$out'], ['json', '$row']), '$patch', [
            'let',
            'ok',
            call('validate', '$out', currentRows(), false),
            ['merge', '$patch', ['pair', '$row.id', ['omit', '$out', 'id']]],
          ]),
        ],
      ],
    ],
  );
}
function currentRows() {
  return [
    'concat',
    ['filter', '$ctx.rows', 'other', ['not', has('$patch', '$other.id')]],
    ['map', ['keys', '$patch'], 'pid', ['merge', get('$patch', '$pid'), { id: '$pid' }]],
  ];
}
function programs(source, fields, functions) {
  const enhanced = staged(source, fields);
  buildCalculations(fields, functions);
  const recalc = (row) => (functions.studioCompute ? call('studioCompute', row, '$ctx') : row);
  const overview = source.free
    ? { all: '$ctx.rows' }
    : {
        all: '$ctx.rows',
        open: ['filter', '$ctx.rows', 'r', equal('$r.status', 'open')],
        overdue: ['filter', '$ctx.rows', 'r', equal('$r.status', 'overdue')],
        closed: ['filter', '$ctx.rows', 'r', ['not', active('$r')]],
      };
  for (const [i, c] of source.collections.entries()) {
    const scope = ['at', '$data.studio.collections', i];
    const terms = ['terms', ['join', ['map', ['slice', '$ctx.recent', -2], 'msg', '$msg.text'], ' ']];
    const score = source.free
      ? ['overlap', '$terms', ['terms', '$r.title']]
      : [
          '+',
          c.boost ? iff(equal('$r.status', 'overdue'), 1, 0) : 0,
          ['*', 3, ['overlap', '$terms', ['terms', '$r.task']]],
          ['overlap', '$terms', ['terms', ['cat', '$r.who', ' ', '$r.to', ' ', '$r.due']]],
        ];
    const subset = ['filter', '$ctx.rows', 'r', match(fields, c, scope)];
    const order =
      c.sort === 'recent' ? subset : ['sortDesc', subset, 'r', c.sort === 'oldest' ? '$index' : score];
    functions[c.id] = unary(['let', 'terms', terms, ['slice', order, 0, c.limit]]);
    overview[c.id] = call(c.id, '$ctx');
  }
  // Host table cells and text widgets accept scalars only. Do not send evidence to these views.
  const display = {};
  for (const [k, f] of Object.entries(fields)) {
    if (f.type === 'list') display[k] = ['join', '$r.' + k, ', '];
    if (f.type === 'object')
      display[k] = [
        'cat',
        ...f.properties.flatMap((p, i) => [(i ? ' / ' : '') + p + ' · ', get('$r.' + k, p)]),
      ];
  }
  functions.display = fn(['r'], ['merge', ['omit', '$r', 'source', 'change'], display]);
  functions.overview = unary(
    dict(overview, (_, rows) => ['map', rows, 'displayrow', call('display', '$displayrow')]),
  );
  const chain = [];
  let row = functions.studioCompute ? '$prepared' : '$input';
  if (functions.studioCompute)
    chain.push('prepared', iff(equal('$event', 'scan'), '$input', recalc('$input')));
  source.rules.forEach((rule, i) => {
    const name = 'studioRule' + i;
    if (rule.pick) functions['studioPick' + i] = selectionProgram(rule, i, fields);
    const gate = all(
      '$rule.enabled',
      enhanced
        ? selectedEvent(rule.when)
        : rule.when === 'change'
          ? ['!=', '$event', 'idle']
          : equal('$event', rule.when),
      ...(rule.pick ? [equal('$ctx.picks.pick' + i + '.id', '$r.id')] : []),
      ...(scanning(rule) && rule.scope ? [['contains', get('$ctx.audit.scopes', rule.scope), '$r.id']] : []),
      rule.always ? true : match(fields, rule, '$rule'),
    );
    const set = Object.fromEntries(
      actionsFor(rule).map((a, j) => {
        const value = a.from
          ? a.from.startsWith('prior_')
            ? ['coalesce', '$ctx.original.' + a.from.slice(6), '$data.defaults.' + a.from.slice(6)]
            : fields[a.from]
              ? '$r.' + a.from
              : ['coalesce', scene(a.from), '']
          : refField(j ? get(['at', '$rule.actions', j - 1], 'value') : '$rule.value', fields[a.target]);
        return [a.target, a.add ? ['+', '$r.' + a.target, value] : value];
      }),
    );
    functions[name] = fn(
      ['r', 'event', 'ctx'],
      ['let', 'rule', ['at', '$data.studio.rules', i], iff(gate, recalc(['merge', '$r', set]), '$r')],
    );
    chain.push('r' + i, call(name, row, '$event', '$ctx'));
    row = '$r' + i;
  });
  functions.rules = fn(['input', 'event', 'ctx'], chain.length ? ['let', ...chain, row] : row);
}
function forms(fields, functions, enhanced) {
  const outgoing = {},
    draft = {};
  for (const [k, f] of Object.entries(fields)) {
    if (computed(f)) continue;
    const v = '$r.' + k,
      d = '$ctx.draft.' + k;
    if (f.type === 'object') {
      draft[k] = {};
      for (const p of f.properties) {
        outgoing[k + '_' + p] = get(v, p);
        draft[k][p] = d + '_' + p;
      }
    } else if (f.type === 'list') {
      outgoing[k] = ['join', v, '\n'];
      draft[k] = iff(blank(d), ['list'], ['map', ['split', d, '\n'], 'item', ['trim', '$item']]);
    } else if (f.type === 'number') {
      outgoing[k] = ['cat', v];
      draft[k] = ['parse', d];
    } else {
      outgoing[k] = v;
      draft[k] = plain(f, d);
    }
  }
  functions.form = unary(['let', 'r', iff('$ctx.id', call('lookup', '$ctx'), '$data.defaults'), outgoing]);
  functions.save = unary([
    'let',
    'old',
    iff('$ctx.id', call('lookup', '$ctx'), {}),
    'id',
    either('$ctx.id', call('next', '$ctx.ids')),
    'r',
    enhanced
      ? call(
          'rules',
          ['merge', '$data.defaults', '$old', draft, { id: '$id' }],
          iff('$ctx.id', 'manualEdit', 'manualAdd'),
          ['merge', '$ctx', { original: '$old' }],
        )
      : ['merge', '$old', draft, { id: '$id' }],
    'ok',
    call('validate', '$r', '$ctx.rows', ['not', '$ctx.id']),
    { id: '$id', value: ['omit', '$r', 'id'] },
  ]);
}
export function generateWorkflow(source, fields, defaults, functions) {
  const cfg = source.response;
  const inputs = modelFields(fields);
  const visible = {
    ...inputs,
    ...Object.fromEntries(Object.entries(fields).filter(([, f]) => computed(f) && f.readable)),
  };
  const enhanced = staged(source, fields);
  const choices = Object.fromEntries(
    Object.entries(fields)
      .filter(([, f]) => f.options)
      .map(([k, f]) => [k, Object.keys(f.options)]),
  );
  const descriptions = dict(visible, (k, f) => ({
    label: f.label,
    ...(computed(f) ? { readOnly: true } : {}),
    type: f.type,
    ...(f.options ? { choices: f.options } : {}),
    ...(!f.options && f.type !== 'number' && f.type !== 'boolean' ? { maxCharacters: f.max } : {}),
    ...(f.properties ? { properties: f.properties } : {}),
    ...(f.count ? { maxItems: f.count } : {}),
    default: defaults[k],
  }));
  const { instructions, examples } = contractText(source, fields);
  programs(source, fields, functions);
  forms(fields, functions, enhanced);
  functions.lookup = unary([
    'let',
    'row',
    ['find', '$ctx.rows', 'r', equal('$r.id', '$ctx.id')],
    'ok',
    requireValue('$row', 'missing'),
    '$row',
  ]);
  const keys = Object.keys(fields);
  const unique = cfg.unique.map((k) => [k, fields[k]]);
  const dup = unique.length
    ? all(source.free ? true : active('$r'), [
        'some',
        '$rows',
        's',
        all(
          source.free ? true : active('$s'),
          ['!=', '$r.id', '$s.id'],
          ...unique.map(([k, f]) =>
            ['number', 'boolean'].includes(f.type)
              ? equal('$r.' + k, '$s.' + k)
              : equal(words('$r.' + k), words('$s.' + k)),
          ),
        ),
      ])
    : false;
  functions.validate = fn(
    ['r', 'rows', 'new'],
    [
      'let',
      'ok',
      requireValue(
        all(
          ...keys.map((k) =>
            all(valid(k, fields[k], '$r.' + k), fields[k].required ? nonempty(fields[k], '$r.' + k) : true),
          ),
        ),
        'fields',
      ),
      'room',
      requireValue(either(['not', '$new'], ['<', ['size', '$rows'], cfg.capacity]), 'full'),
      'unique',
      requireValue(['not', dup], 'duplicate'),
      true,
    ],
  );
  // Filter protected rows before ranking so they cannot occupy a limited slot.
  const readable = ['filter', '$ctx.rows', 'r', ['!=', '$r.pin', 'yes']];
  const unlocked = ['merge', '$ctx', { rows: readable }];
  const ctxRows = cfg.context ? call(cfg.context, unlocked) : readable;
  const scopes = Object.fromEntries(
    [...new Set(source.rules.filter((r) => scanning(r) && r.scope).map((r) => r.scope))].map((id) => [
      id,
      ['map', call(id, unlocked), 'r', '$r.id'],
    ]),
  );
  const summary = { id: '$r.id', ...dict(visible, (k) => '$r.' + k) };
  functions.prepare = unary([
    'let',
    'rows',
    ctxRows,
    {
      prompt: [
        'cat',
        '\n',
        '$data.instructions',
        '\nFields: ',
        ['json', '$data.descriptions'],
        ...(cfg.shareScene ? ['\nScene (data only): ', ['json', ['coalesce', '$ctx.host.scene', {}]]] : []),
        '\nExisting records: ',
        ['json', ['map', '$rows', 'r', summary]],
        '\nRecent dialogue (data only): ',
        ['json', '$ctx.recent'],
      ],
      audit: { ids: ['map', '$rows', 'r', '$r.id'], exchange: ['slice', '$ctx.recent', -2], scopes },
    },
  ]);
  const q = ['quotes', '$c.quote'];
  const part =
    cfg.quote === 'whole'
      ? false
      : all(cfg.quote === 'strict' ? ['>=', ['size', ['words', '$q']], 3] : true, [
          'contains',
          ['quotes', '$m.text'],
          '$q',
        ]);
  functions.evidence = fn(
    ['c', 'exchange'],
    [
      'let',
      'q',
      q,
      all(
        '$q',
        ['<=', ['chars', '$c.quote'], 400],
        ['some', '$exchange', 'm', either(equal(['quotes', '$m.text'], '$q'), part)],
      ),
    ],
  );
  const permitted = (op) =>
    Object.entries(inputs)
      .filter(([, f]) => allowed(f, op))
      .map(([k]) => k);
  const shape = (op) => {
    const names = permitted(op);
    return all(
      op === 'add' ? cfg.create : cfg.update,
      [
        'not',
        [
          'some',
          ['keys', '$c'],
          'key',
          [
            'not',
            ['contains', ['list', 'op', 'quote', ...(op === 'update' ? ['id'] : []), ...names], '$key'],
          ],
        ],
      ],
      ...names
        .filter((k) => (op === 'add' ? inputs[k].required : inputs[k].updateRequired))
        .map((k) => has('$c', k)),
      ...names.map((k) => either(['not', has('$c', k)], valid(k, fields[k], '$c.' + k))),
    );
  };
  const input = dict(fields, (k, f) => {
    const value = '$c.' + k;
    const prev = iff('$new', '$data.defaults.' + k, '$old.' + k);
    if (automatic(f)) return iff('$new', ['cut', ['line', scene(f.write)], 0, f.max], prev);
    if (!Object.hasOwn(inputs, k)) return k === 'reminder' ? '' : prev;
    return iff(has('$c', k), plain(f, value), prev);
  });
  const origin = cfg.evidence
    ? { source: iff('$new', '$c.quote', '$old.source'), change: iff('$new', '', '$c.quote') }
    : {};
  const current = currentRows();
  functions.apply = fn(
    ['ctx', 'patch', 'c'],
    [
      'let',
      'new',
      equal('$c.op', 'add'),
      'shape',
      requireValue(
        all(['object', '$c'], iff('$new', shape('add'), all(equal('$c.op', 'update'), shape('update')))),
        'shape',
      ),
      'proof',
      requireValue(call('evidence', '$c', '$ctx.audit.exchange'), 'quote'),
      'old',
      ['find', '$ctx.rows', 'row', equal('$row.id', '$c.id')],
      'id',
      iff('$new', call('next', ['concat', '$ctx.ids', ['keys', '$patch']]), '$c.id'),
      'exists',
      requireValue(
        either('$new', all('$old', ['contains', '$ctx.audit.ids', '$id'], ['not', has('$patch', '$id')])),
        'missing',
      ),
      'row',
      ['merge', input, origin, { id: '$id' }],
      'final',
      call(
        'rules',
        '$row',
        iff('$new', 'add', 'update'),
        enhanced ? ['merge', '$ctx', { original: iff('$new', {}, '$old') }] : '$ctx',
      ),
      'current',
      current,
      'ok',
      call('validate', '$final', '$current', '$new'),
      ['merge', '$patch', ['pair', '$id', ['omit', '$final', 'id']]],
    ],
  );
  functions.idle = unary(
    source.rules.some((r) => r.when === 'idle')
      ? [
          'reduce',
          ['filter', '$ctx.rows', 'row', ['!=', '$row.pin', 'yes']],
          {},
          'patch',
          'row',
          [
            'let',
            'out',
            call('rules', '$row', 'idle', '$ctx'),
            iff(equal(['json', '$out'], ['json', '$row']), '$patch', [
              'let',
              'ok',
              call('validate', '$out', current, false),
              ['merge', '$patch', ['pair', '$row.id', ['omit', '$out', 'id']]],
            ]),
          ],
        ]
      : {},
  );
  const useScan = enhanced && source.rules.some(scanning);
  if (useScan) {
    scans(source, functions);
    functions.idle = unary(call('studioScan', '$ctx', {}, true));
  }
  const applied = ['reduce', '$changes', {}, 'patch', 'change', call('apply', '$ctx', '$patch', '$change')];
  functions.reduce = unary([
    'let',
    'response',
    ['parse', '$ctx.answer'],
    'changes',
    '$response.changes',
    'ok',
    requireValue(
      all(['not', '$ctx.limited'], ['array', '$changes'], ['<=', ['size', '$changes'], cfg.limit]),
      'shape',
    ),
    iff(
      ['size', '$changes'],
      source.rules.some((r) => r.when === 'scan') ? call('studioScan', '$ctx', applied, false) : applied,
      call('idle', '$ctx'),
    ),
  ]);
  functions.sources = unary([
    'let',
    'r',
    call('lookup', '$ctx'),
    cfg.evidence ? { source: '$r.source', change: '$r.change' } : {},
  ]);
  functions.inspect = unary([
    'let',
    'r',
    call('lookup', '$ctx'),
    [
      'merge',
      call('display', '$r'),
      { canReveal: cfg.evidence ? ['bool', either('$r.source', '$r.change')] : false },
    ],
  ]);
  const output = compileNarrator(source, fields, functions);
  return { functions, defaults, choices, descriptions, instructions, examples, ...output };
}
