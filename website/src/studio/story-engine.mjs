// SPDX-License-Identifier: Apache-2.0
// Output is a projection of the selected records. Only authored field bindings
// become paths. Text and labels are constants, even when they start with "$".
const one = (body) => ({ params: ['ctx'], body });
const eq = (a, b) => ['=', a, b];
const iff = (c, y, n) => ['if', c, y, n];
const call = (name, ...args) => ['@' + name, ...args];
const constant = (i, k) => ['get', ['at', '$data.studio.narrator.parts', i], k];
export const modes = { always: 'Every reply', relevant: 'When relevant', off: 'Off' };
export const recallControl = () => ({
  key: 'recall',
  label: 'Narrator output',
  default: 'always',
  options: { ...modes },
});
export const publicFields = (fields) =>
  Object.fromEntries(
    Object.entries(fields)
      .filter(([k, f]) => k === 'reminder' || ['both', 'add', 'update'].includes(f.write) || f.share === true)
      .map(([k, f]) => [k, f.label]),
  );
export const part = (field, prefix = '', suffix = '') => ({ field, prefix, suffix });
export const narratorDefaults = (source) => ({
  scope: 'all',
  limit: 3,
  heading: '',
  parts: [part(source.free ? 'title' : 'task', '- ')],
});
export function checkStory(source, fields) {
  const n = source.narrator;
  if (n === undefined) return '';
  const text = (x, max) => typeof x === 'string' && x.length <= max;
  const choices = publicFields(fields);
  if (
    !n ||
    !['all', ...source.collections.map((c) => c.id)].includes(n.scope) ||
    !Number.isInteger(n.limit) ||
    n.limit < 1 ||
    n.limit > 12 ||
    !text(n.heading, 1000) ||
    !Array.isArray(n.parts) ||
    !n.parts.length ||
    n.parts.length > 16 ||
    n.parts.some(
      (p) =>
        !p ||
        typeof p.field !== 'string' ||
        !Object.hasOwn(choices, p.field) ||
        !text(p.prefix, 250) ||
        !text(p.suffix, 250),
    )
  )
    return 'Choose valid narrator fields and a collection.';
  return '';
}
function displayed(p, fields) {
  const field = fields[p.field];
  const value = '$r.' + p.field;
  return field.options
    ? ['get', '$data.studioLabels.' + p.field, value]
    : field.type === 'list'
      ? ['join', value, ', ']
      : field.type === 'object'
        ? ['join', ['filter', ['values', value], 'v', ['fold', '$v']], ', ']
        : field.type === 'boolean'
          ? iff(value, 'Yes', 'No')
          : ['cat', value];
}
function linePart(p, i, fields) {
  const pre = constant(i, 'prefix'),
    post = constant(i, 'suffix');
  return ['let', 'v', displayed(p, fields), iff(['fold', '$v'], ['cat', pre, '$v', post], '')];
}
export function compileNarrator(source, fields, functions) {
  const n = source.narrator;
  if (!n) {
    if (source.free) functions.render = one({ text: '' });
    return {};
  }
  const labels = Object.fromEntries(
    Object.entries(fields)
      .filter(([, f]) => f.options)
      .map(([k, f]) => [k, f.options]),
  );
  const scope = n.scope === 'all' ? '$ctx.rows' : call(n.scope, '$ctx');
  const terms = ['terms', ['join', ['map', '$ctx.recent', 'm', '$m.text'], ' ']];
  const visible = [
    'and',
    ['fold', '$line.text'],
    ['or', eq('$mode', 'always'), ['>', ['overlap', '$terms', ['terms', '$line.match']], 0]],
  ];
  functions.studioLine = { params: ['r'], body: ['cat', ...n.parts.map((p, i) => linePart(p, i, fields))] };
  // Relevance uses only the chosen values, never headings or private fields.
  const match = ['cat', ...n.parts.flatMap((p) => [' ', displayed(p, fields)])];
  functions.studioSelection = one([
    'let',
    'mode',
    ['or', '$ctx.host.options.recall', 'always'],
    'terms',
    terms,
    'pool',
    scope,
    'lines',
    iff(
      eq('$mode', 'off'),
      ['list'],
      ['map', '$pool', 'r', { id: '$r.id', text: call('studioLine', '$r'), match }],
    ),
    'shown',
    ['slice', ['filter', '$lines', 'line', visible], 0, n.limit],
    {
      ids: ['map', '$shown', 'line', '$line.id'],
      total: ['size', '$pool'],
      text: iff(
        ['size', '$shown'],
        [
          'cat',
          iff('$data.studio.narrator.heading', ['cat', '$data.studio.narrator.heading', '\n'], ''),
          ['join', ['map', '$shown', 'line', '$line.text'], '\n'],
        ],
        '',
      ),
    },
  ]);
  functions.render = one({ text: ['get', call('studioSelection', '$ctx'), 'text'] });
  return { studioLabels: labels };
}
