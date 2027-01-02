// SPDX-License-Identifier: Apache-2.0
// Local preview of the Studio compiler's fixed vocabulary. Only regenerate from
// checked visual settings. Never take a function table from an imported file.
import { generate, problems } from './recipe.mjs';
import { terms } from './terms.mjs';
const text = (x) => (typeof x === 'string' ? x : '');
const fold = (x) => text(x).toLowerCase().trim().replace(/\s+/gu, ' ');
const own = (x, k) => x != null && typeof x === 'object' && typeof k === 'string' && Object.hasOwn(x, k);
const read = (x, k) => (own(x, k) ? x[k] : undefined);
const list = (x) => (Array.isArray(x) ? x : []);
const operations = {
  not: (x) => !x,
  bool: Boolean,
  '=': (a, b) => a === b,
  '!=': (a, b) => a !== b,
  '<': (a, b) => a < b,
  '>': (a, b) => a > b,
  '<=': (a, b) => a <= b,
  '>=': (a, b) => a >= b,
  '+': (...a) => a.reduce((n, x) => n + Number(x), 0),
  '*': (a, b) => a * b,
  '-': (a, b) => a - b,
  min: Math.min,
  max: Math.max,
  ceil: Math.ceil,
  integer: Number.isSafeInteger,
  array: Array.isArray,
  string: (x) => typeof x === 'string',
  object: (x) => x !== null && typeof x === 'object' && !Array.isArray(x),
  has: own,
  get: read,
  keys: (o) => Object.keys(o ?? {}),
  values: (o) => Object.values(o ?? {}),
  at: (a, n) => list(a).at(n),
  slice: (a, i, j) => list(a).slice(i, j),
  size: (v) => (typeof v === 'string' || Array.isArray(v) ? v.length : 0),
  chars: (s) => Array.from(text(s)).length,
  cut: (s, i, j) => Array.from(text(s)).slice(i, j).join(''),
  line: (s) =>
    text(s)
      .trim()
      .replace(/[\r\n]+/g, ' '),
  trim: (s) => text(s).trim(),
  fold,
  quotes: (s) => fold(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"'),
  words: (s) => text(s).match(/[\p{L}\d]+/gu) ?? [],
  terms,
  overlap: (a, b) => new Set(list(a).filter((x) => list(b).includes(x))).size,
  minutes: (s) => {
    const m = text(s).match(/(?:^|[T\s])([01]?\d|2[0-3]):([0-5]\d)(?!\d)/);
    return m ? +m[1] * 60 + +m[2] : null;
  },
  contains: (x, y) => (typeof x === 'string' ? typeof y === 'string' && x.includes(y) : list(x).includes(y)),
  list: (...a) => a,
  cat: (...a) => a.join(''),
  concat: (...a) => a.flatMap(list),
  join: (a, d) => list(a).join(d),
  split: (s, d) => text(s).split(d),
  json: (x) => JSON.stringify(x) ?? '',
  parse: (s) => {
    try {
      return JSON.parse(
        text(s)
          .trim()
          .replace(/^\x60{3}(?:json)?\s*/i, '')
          .replace(/\s*\x60{3}$/, ''),
      );
    } catch {
      return null;
    }
  },
  merge: (...a) => Object.assign({}, ...a),
  omit: (o, ...k) => Object.fromEntries(Object.entries(o ?? {}).filter(([key]) => !k.includes(key))),
  pair: (k, v) => ({ [k]: v }),
  sequence: (s, p) =>
    s.startsWith(p) && /^[1-9]\d{0,8}$/.test(s.slice(p.length)) ? Number(s.slice(p.length)) : 0,
};
class Rejected extends Error {}
const messages = {
  invalid: 'Enter the subject and the responsible person.',
  unreadable: 'Check the number of events and the model response.',
  shape: 'Check model action, field types, required values and the change limit.',
  quote: 'Use a matching quote from the latest two messages. Check your evidence policy.',
  missing: 'Choose a visible, unprotected record once per reply.',
  fields: 'Check required fields and size limits.',
  full: 'The record limit has been reached.',
  duplicate: 'An active record already has these values.',
};
export function simulator(source) {
  if (source.version !== 2 || problems(source).some((p) => !p.startsWith('Complete')))
    throw Error('Check visual settings.');
  const { functions, ...data } = generate(source);
  data.studio = source;
  return evaluateGenerated(functions, data);
}
// Only pass compiler-produced expressions. Never evaluate arbitrary imported code.
export function evaluateGenerated(functions, data) {
  return (entry, ctx, onRule) => {
    let budget = 1200000;
    function call(name, args) {
      const { params, body } = functions[name];
      const scope = { data, ...Object.fromEntries(params.map((k, i) => [k, args[i]])) };
      const value = run(body, scope);
      if (/^studioRule\d+$/.test(name)) onRule?.(Number(name.slice(10)), scope, value);
      if (/^studioPick\d+$/.test(name)) onRule?.(Number(name.slice(10)), scope, value, 'selection');
      return value;
    }
    function run(expr, env) {
      if (--budget < 0) throw Error('Preview work limit reached.');
      if (typeof expr === 'string' && expr.startsWith('$')) return expr.slice(1).split('.').reduce(read, env);
      if (!expr || typeof expr !== 'object') return expr;
      const ev = (x) => run(x, env);
      if (!Array.isArray(expr))
        return Object.fromEntries(
          Object.entries(expr)
            .map(([k, v]) => [k, ev(v)])
            .filter(([, v]) => v !== undefined),
        );
      const [op, ...a] = expr;
      if (op === 'if') return ev(a[ev(a[0]) ? 1 : 2]);
      if (op === 'require') {
        if (!ev(a[0])) throw new Rejected(messages[a[1]] || 'Invalid record.');
        return true;
      }
      if (op === 'try') {
        try {
          return ev(a[0]);
        } catch (e) {
          if (e instanceof Rejected) return ev(a[1]);
          throw e;
        }
      }
      if (op === 'let') {
        const local = { ...env };
        for (let i = 0; i < a.length - 1; i += 2) local[a[i]] = run(a[i + 1], local);
        return run(a.at(-1), local);
      }
      if (['and', 'or', 'coalesce'].includes(op)) {
        let v;
        for (const x of a) {
          v = ev(x);
          if (op === 'and' ? !v : op === 'or' ? v : v != null) break;
        }
        return v;
      }
      if (op === 'reduce')
        return list(ev(a[0])).reduce(
          (acc, x, index) => run(a[4], { ...env, [a[2]]: acc, [a[3]]: x, index }),
          ev(a[1]),
        );
      if (['map', 'some', 'filter', 'find', 'last', 'index', 'sortDesc'].includes(op)) {
        const rows = list(ev(a[0])),
          visit = (v, index) => run(a[2], { ...env, [a[1]]: v, index });
        if (op === 'sortDesc')
          return rows
            .map((r, i) => [r, visit(r, i)])
            .sort((a, b) => b[1] - a[1])
            .map(([r]) => r);
        if (op === 'index') return rows.findIndex(visit);
        return op === 'last' ? rows.findLast(visit) : rows[op](visit);
      }
      if (op.startsWith('@')) return call(op.slice(1), a.map(ev));
      if (!Object.hasOwn(operations, op)) throw Error('Unsupported preview operation.');
      return operations[op](...a.map(ev));
    }
    return call(entry, [ctx]);
  };
}
