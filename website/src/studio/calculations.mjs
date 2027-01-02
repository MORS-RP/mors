// SPDX-License-Identifier: Apache-2.0
// Field references only. User text stays in Memory data, never in an expression.
export const computed = (f) => f?.write === 'calculated';
export const contextFields = {
  scene_date: { label: 'Scene date', type: 'date' },
  scene_clock: { label: 'Scene clock', type: 'date' },
  place: { label: 'Scene location', type: 'text' },
  turn: { label: 'Story turn (from 0)', type: 'number' },
};
export const triggers = {
  manualAdd: 'Created by hand',
  manualEdit: 'Edited by hand',
  manual: 'Any manual save',
  created: 'Created · model or manual',
  edited: 'Updated · model or manual',
  saved: 'Any model or manual save',
  scan: 'Every reply · untouched records',
};
export const eventKinds = {
  change: ['add', 'update'],
  created: ['add', 'manualAdd'],
  edited: ['update', 'manualEdit'],
  saved: ['add', 'update', 'manualAdd', 'manualEdit'],
  manual: ['manualAdd', 'manualEdit'],
};
export const matchesEvent = (when, event) => (eventKinds[when] ?? [when]).includes(event);
export const scanning = (r) => r.when === 'idle' || r.when === 'scan';
export const historical = (c) => ['changed', 'unchanged'].includes(c.op);
export const noRight = (c) => c.op === 'empty' || historical(c);
export const searches = {
  player_line: 'Player message',
  exchange: 'Latest message',
  both_lines: 'Both messages',
};
export const searchable = (fields) =>
  Object.fromEntries(
    Object.entries(fields)
      .filter(([, f]) => ['text', 'date', 'list'].includes(f.type))
      .map(([k, f]) => [k, f.label]),
  );
export function validSearch(r, fields) {
  const x = r.pick;
  if (x === undefined) return true;
  if (!scanning(r) || !x || typeof x !== 'object' || Array.isArray(x)) return false;
  if (x.mode === 'only') return true;
  const options = searchable(fields);
  return (
    x.mode === 'best' &&
    typeof x.text === 'string' &&
    Object.hasOwn(searches, x.text) &&
    Number.isInteger(x.min) &&
    x.min >= 1 &&
    x.min <= 20 &&
    Array.isArray(x.fields) &&
    x.fields.length >= 1 &&
    x.fields.length <= 12 &&
    new Set(x.fields).size === x.fields.length &&
    x.fields.every((k) => typeof k === 'string' && Object.hasOwn(options, k))
  );
}
const formats = {
  copy: ['Copy value'],
  join: ['Join text', 'scalar', 'scalar'],
  sum: ['Add', 'number', 'number'],
  difference: ['Subtract', 'number', 'number'],
  product: ['Multiply', 'number', 'number'],
  min: ['Smaller of', 'number', 'number'],
  max: ['Larger of', 'number', 'number'],
  count: ['Count items', 'list'],
  length: ['Count characters', 'text'],
  less: ['Less than', 'number', 'number'],
  more: ['Greater than', 'number', 'number'],
  same: ['Same text', 'text', 'text'],
  filled: ['Has text', 'text'],
  both: ['Both are true', 'boolean', 'boolean'],
  either: ['Either is true', 'boolean', 'boolean'],
  invert: ['Reverse yes or no', 'boolean'],
};
const byType = {
  number: ['copy', 'sum', 'difference', 'product', 'min', 'max', 'count', 'length'],
  boolean: ['copy', 'filled', 'less', 'more', 'same', 'both', 'either', 'invert'],
  text: ['copy', 'join'],
  date: ['copy', 'join'],
};
export const canCompute = (type) => Object.hasOwn(byType, type);
export function formulas(fields, key, type) {
  const result = {};
  const choices = (kind) =>
    Object.fromEntries(
      Object.entries({ ...fields, ...contextFields })
        .filter(
          ([k, f]) =>
            k !== key &&
            (kind === 'scalar'
              ? !['list', 'object'].includes(f.type)
              : kind === 'text'
                ? ['date', 'text', 'choice', 'flag'].includes(f.type)
                : f.type === kind),
        )
        .map(([k, f]) => [k, f.label]),
    );
  for (const op of byType[type] ?? []) {
    const [label, a, b] = formats[op];
    const left = choices(a ?? (type === 'date' ? 'text' : type)),
      right = b ? choices(b) : null;
    if (Object.keys(left).length && (!b || Object.keys(right).length)) result[op] = { label, left, right };
  }
  return result;
}
export function refreshOptions(fields, key) {
  return {
    '': 'On each save',
    create: 'Only on creation',
    ...Object.fromEntries(
      Object.entries(fields)
        .filter(([k, f]) => k !== key && !computed(f))
        .map(([k, f]) => [k, 'On creation or when ' + f.label + ' changes']),
    ),
  };
}
export function calculationOrder(fields) {
  const ordered = [],
    seen = new Set(),
    pending = new Set();
  const visit = (k) => {
    const f = fields[k];
    if (!computed(f) || seen.has(k)) return;
    if (pending.has(k))
      throw Error('Circular calculation involving ' + f.label + '. Choose a different input.');
    pending.add(k);
    const x = f.formula;
    const opts = formulas(fields, k, f.type);
    const def = x && typeof x.op === 'string' && Object.hasOwn(opts, x.op) && opts[x.op];
    if (
      !def ||
      !/^field[1-9]\d?$/.test(k) ||
      typeof x.a !== 'string' ||
      !Object.hasOwn(def.left, x.a) ||
      (def.right ? typeof x.b !== 'string' || !Object.hasOwn(def.right, x.b) : x.b !== undefined) ||
      (x.op === 'join' && (typeof x.separator !== 'string' || x.separator.length > 64)) ||
      typeof x.refresh !== 'string' ||
      !Object.hasOwn(refreshOptions(fields, k), x.refresh)
    )
      throw Error('Check the calculation for ' + f.label + '.');
    for (const name of [x.a, x.b]) if (name && Object.hasOwn(fields, name)) visit(name);
    pending.delete(k);
    seen.add(k);
    ordered.push(k);
  };
  for (const [k, f] of Object.entries(fields)) {
    if (!computed(f) && f.formula !== undefined) throw Error('Unexpected calculation for ' + f.label + '.');
    visit(k);
  }
  return ordered;
}
export function calculatedValue(f, k, read) {
  const x = f.formula,
    a = read(x.a),
    b = x.b && read(x.b);
  const op = {
    sum: '+',
    difference: '-',
    product: '*',
    min: 'min',
    max: 'max',
    less: '<',
    more: '>',
    both: 'and',
    either: 'or',
  }[x.op];
  if (op) return [op, a, b];
  switch (x.op) {
    case 'copy':
      return a;
    case 'join':
      return ['cat', a, '$data.studio.extra.' + k + '.formula.separator', b];
    case 'count':
      return ['size', a];
    case 'length':
      return ['chars', a];
    case 'same':
      return ['=', ['fold', a], ['fold', b]];
    case 'filled':
      return ['bool', ['fold', a]];
    case 'invert':
      return ['not', a];
  }
}
