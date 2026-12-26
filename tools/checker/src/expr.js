// SPDX-License-Identifier: Apache-2.0
// MORS Logic expressions (MORS Logic §3–§6): a parser and an evaluator for conditions.
// Values the evaluator can't know without a chat (chat state, history, random draws) are UNKNOWN, and UNKNOWN
// spreads through operators, so a caller can tell "false" from "depends on the chat".

export const UNKNOWN = Symbol('unknown');

// --- lexer ------------------------------------------------------------------------------------------------------
const PUNCT = ['==', '!=', '<=', '>=', '<', '>', '(', ')', '[', ']', ',', '.', '?', ':', '+', '-', '*', '/', '%', '~'];
const WORDS = new Set(['and', 'or', 'not', 'in', 'true', 'false', 'null']);

/** A syntax error with the 0-based offset it points at (MORS Logic §10 positions). */
const syntaxError = (msg, at) => Object.assign(new SyntaxError(msg), { at });

function lex(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "'" || c === '"') {
      let s = '';
      let j = i + 1;
      for (; j < src.length && src[j] !== c; j++) {
        if (src[j] === '\\') {
          const e = src[++j];
          if (e === 'n') s += '\n';
          else if (e === 't') s += '\t';
          else if (e === 'u') { const m = src.slice(j).match(/^u\{([0-9a-fA-F]{1,6})\}/); if (!m) throw syntaxError('bad escape', j - 1); s += String.fromCodePoint(parseInt(m[1], 16)); j += m[0].length - 1; }
          else if (e === '\\' || e === "'" || e === '"') s += e;
          else throw syntaxError('bad escape', j - 1);
        } else s += src[j];
      }
      if (j >= src.length) throw syntaxError('unterminated string', i);
      out.push({ t: 'str', v: s, at: i });
      i = j + 1;
      continue;
    }
    const num = src.slice(i).match(/^\d+(\.\d+)?/);
    // `1.` is an unfinished number: a digit must follow the dot (MORS Logic §3)
    // (`1.x` is a member on a literal instead: the dot itself is rejected by the parser)
    if (num && !num[1] && src[i + num[0].length] === '.' && !/[\dA-Za-z_]/.test(src[i + num[0].length + 1] ?? '')) {
      throw syntaxError('a number cannot end with "."', i + num[0].length + 1);
    }
    if (num) { out.push({ t: 'num', v: Number(num[0]), at: i }); i += num[0].length; continue; }
    const name = src.slice(i).match(/^[A-Za-z][A-Za-z0-9_]*/);
    if (name) { out.push(WORDS.has(name[0]) ? { t: name[0], at: i } : { t: 'name', v: name[0], at: i }); i += name[0].length; continue; }
    const p = PUNCT.find((x) => src.startsWith(x, i));
    if (!p) throw syntaxError(`unexpected "${c}"`, i);
    out.push({ t: p, at: i });
    i += p.length;
  }
  // an error at the end of an expression points just after its last character that is not whitespace
  out.push({ t: 'end', at: src.replace(/\s+$/, '').length });
  return out;
}

// --- parser -----------------------------------------------------------------------------------------------------
/**
 * Parse an expression into a tree. With `positions`, name, call and literal nodes also carry `at` (the 0-based offset
 * of their first character) and calls `close` (the offset of their ")"), for checks that point at a token; without
 * it the tree holds no offsets, so trees of the same expression written with other spacing are equal.
 */
export function parseExpr(src, { positions = false } = {}) {
  const toks = lex(src);
  const pos = (node, extra) => (positions ? Object.assign(node, extra) : node);
  let k = 0;
  const peek = () => toks[k];
  const eat = (t) => { if (toks[k].t !== t) throw syntaxError(`expected ${t}`, toks[k].at); return toks[k++]; };
  const expr = () => ternary();
  const ternary = () => {
    const c = or();
    if (peek().t !== '?') return c;
    k++;
    const a = expr();
    eat(':');
    return { op: '?:', c, a, b: expr() };
  };
  const or = () => { let l = and(); while (peek().t === 'or') { k++; l = { op: 'or', l, r: and() }; } return l; };
  const and = () => { let l = not(); while (peek().t === 'and') { k++; l = { op: 'and', l, r: not() }; } return l; };
  const not = () => { if (peek().t === 'not') { k++; return { op: 'not', x: not() }; } return cmp(); };
  const cmp = () => {
    const l = concat();
    const t = peek().t;
    if (['==', '!=', '<', '<=', '>', '>=', 'in'].includes(t)) { k++; return { op: t, l, r: concat() }; }
    if (t === 'not' && toks[k + 1].t === 'in') { k += 2; return { op: 'not in', l, r: concat() }; }
    return l;
  };
  const concat = () => { let l = sum(); while (peek().t === '~') { k++; l = { op: '~', l, r: sum() }; } return l; };
  const sum = () => { let l = product(); while (['+', '-'].includes(peek().t)) { const op = toks[k++].t; l = { op, l, r: product() }; } return l; };
  const product = () => { let l = unary(); while (['*', '/', '%'].includes(peek().t)) { const op = toks[k++].t; l = { op, l, r: unary() }; } return l; };
  const unary = () => (peek().t === '-' ? (k++, { op: 'neg', x: unary() }) : postfix());
  const postfix = () => {
    const t = peek();
    let node;
    if (t.t === 'str' || t.t === 'num') { k++; return pos({ op: 'lit', v: t.v }, { at: t.at }); }
    if (t.t === 'true' || t.t === 'false' || t.t === 'null') { k++; return pos({ op: 'lit', v: t.t === 'null' ? null : t.t === 'true' }, { at: t.at }); }
    if (t.t === 'name') {
      k++;
      if (peek().t === '(') {
        k++;
        const args = [];
        if (peek().t !== ')') { args.push(expr()); while (peek().t === ',') { k++; args.push(expr()); } }
        const close = eat(')');
        node = pos({ op: 'call', f: t.v, args }, { at: t.at, close: close.at });
      } else node = pos({ op: 'name', v: t.v }, { at: t.at });
    } else if (t.t === '[') {
      k++;
      const items = [];
      if (peek().t !== ']') { items.push(expr()); while (peek().t === ',') { k++; items.push(expr()); } }
      eat(']');
      node = { op: 'list', items };
    } else if (t.t === '(') { k++; node = expr(); eat(')'); } else throw syntaxError('unexpected token', toks[k].at);
    for (;;) {
      if (peek().t === '.') {
        k++;
        const n = toks[k++];
        const key = n.t === 'name' ? n.v : WORDS.has(n.t) ? n.t : null;
        if (key === null) throw syntaxError('expected a name after "."', n.at);
        node = { op: 'get', x: node, key: { op: 'lit', v: key } };
      } else if (peek().t === '[') { k++; const key = expr(); eat(']'); node = { op: 'get', x: node, key }; } else break;
    }
    return node;
  };
  const tree = expr();
  if (peek().t !== 'end') throw syntaxError('unexpected text after the expression', peek().at);
  return tree;
}

// --- values (Logic §5) ----------------------------------------------------------------------------------------------
const NUMERIC = /^[+-]?[0-9]+(\.[0-9]+)?$/;
const isNumeric = (v) => typeof v === 'number' || (typeof v === 'string' && NUMERIC.test(v));
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function truthy(v) {
  if (v === UNKNOWN) return UNKNOWN;
  if (v === null || v === false || v === 0 || v === '') return false;
  if (typeof v === 'string' && (v === '0' || v.toLowerCase() === 'false')) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (isMap(v)) return Object.keys(v).length > 0;
  return true;
}

export function equal(a, b) {
  if (isNumeric(a) && isNumeric(b)) return Number(a) === Number(b);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => equal(x, b[i]));
  if (isMap(a) && isMap(b)) {
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => k in b && equal(a[k], b[k]));
  }
  return a === b;
}

export function text(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return Object.is(v, -0) ? '0' : String(v);
  if (typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(text).join(', ');
  return JSON.stringify(v);
}

const FUNCS = {
  len: (x) => (x === null ? 0 : typeof x === 'string' ? [...x].length : Array.isArray(x) ? x.length : isMap(x) ? Object.keys(x).length : null),
  has: (x) => truthy(x),
  lower: (s) => (typeof s === 'string' ? s.toLowerCase() : null),
  upper: (s) => (typeof s === 'string' ? s.toUpperCase() : null),
  trim: (s) => (typeof s === 'string' ? s.trim() : null),
  contains: (s, t) => (typeof s === 'string' && typeof t === 'string' ? s.includes(t) : null),
  starts_with: (s, t) => (typeof s === 'string' && typeof t === 'string' ? s.startsWith(t) : null),
  ends_with: (s, t) => (typeof s === 'string' && typeof t === 'string' ? s.endsWith(t) : null),
  number: (x) => (isNumeric(x) ? Number(x) : null),
  text: (x) => text(x),
  join: (l, sep) => (Array.isArray(l) ? l.map(text).join(typeof sep === 'string' ? sep : '') : null),
  push: (l, x) => (Array.isArray(l) ? [...l, x] : null),
  remove: (l, x) => (Array.isArray(l) ? l.filter((y) => !equal(y, x)) : null),
  keys: (m) => (isMap(m) ? Object.keys(m).sort() : null),
  abs: (n) => (isNumeric(n) ? Math.abs(Number(n)) : null),
  slice: (l, start, end) => {
    if (!Array.isArray(l) || !isNumeric(start)) return null;
    const n = l.length;
    const norm = (i) => { let x = Math.trunc(Number(i)); if (x < 0) x += n; return Math.min(Math.max(x, 0), n); };
    return l.slice(norm(start), end === undefined ? n : norm(end));
  },
  split: (s, sep) => (typeof s === 'string' && typeof sep === 'string' ? (sep === '' ? [...s] : s.split(sep)) : null),
  replace: (s, a, b) => (typeof s === 'string' && typeof a === 'string' && typeof b === 'string' ? (a === '' ? s : s.split(a).join(b)) : null),
  round: (n, d = 0) => {
    if (!isNumeric(n) || !isNumeric(d)) return null;
    const f = 10 ** Number(d);
    const x = Number(n) * f;
    return (Math.sign(x) * Math.round(Math.abs(x))) / f;
  },
  min: (...a) => { const l = a.length === 1 && Array.isArray(a[0]) ? a[0] : a; return l.length && l.every(isNumeric) ? Math.min(...l.map(Number)) : null; },
  max: (...a) => { const l = a.length === 1 && Array.isArray(a[0]) ? a[0] : a; return l.length && l.every(isNumeric) ? Math.max(...l.map(Number)) : null; },
  get: (m, k, d = null) => (isMap(m) ? (Object.hasOwn(m, k) ? m[k] : d) : null),
  matches: (s, p) => { if (typeof s !== 'string' || typeof p !== 'string') return null; try { return new RegExp(p, 'u').test(s); } catch { return false; } },
};

/**
 * Evaluate an expression. `roots` maps root names to values; a root that is UNKNOWN (or missing) makes the result
 * UNKNOWN wherever it matters.
 */
export function evaluate(src, roots, extra = {}) {
  const tree = typeof src === 'string' ? parseExpr(src) : src;
  const ev = (n) => {
    switch (n.op) {
      case 'lit': return n.v;
      case 'name': return n.v in roots ? roots[n.v] : UNKNOWN;
      case 'list': { const items = n.items.map(ev); return items.includes(UNKNOWN) ? UNKNOWN : items; }
      case 'get': {
        const x = ev(n.x);
        const key = ev(n.key);
        if (x === UNKNOWN || key === UNKNOWN) return UNKNOWN;
        if (x === null) return null;
        if (Array.isArray(x)) { const i = Number(key); if (!Number.isInteger(i)) return null; const j = i < 0 ? x.length + i : i; return j >= 0 && j < x.length ? x[j] : null; }
        if (isMap(x)) return Object.hasOwn(x, key) ? x[key] : null;
        return null;
      }
      case 'call': {
        if (n.f === 'default') { const x = ev(n.args[0]); if (x === UNKNOWN) return UNKNOWN; return x === null || x === '' ? ev(n.args[1]) : x; }
        const f = extra[n.f] ?? FUNCS[n.f];
        if (!f) return UNKNOWN; // random, pick, choice_text…: not decidable without a run
        const args = n.args.map(ev);
        return args.includes(UNKNOWN) ? UNKNOWN : f(...args);
      }
      case 'not': { const t = truthy(ev(n.x)); return t === UNKNOWN ? UNKNOWN : !t; }
      case 'and': {
        const l = truthy(ev(n.l));
        if (l === false) return false;
        const r = truthy(ev(n.r));
        if (r === false) return false;
        return l === UNKNOWN || r === UNKNOWN ? UNKNOWN : true;
      }
      case 'or': {
        const l = truthy(ev(n.l));
        if (l === true) return true;
        const r = truthy(ev(n.r));
        if (r === true) return true;
        return l === UNKNOWN || r === UNKNOWN ? UNKNOWN : false;
      }
      case '?:': { const c = truthy(ev(n.c)); return c === UNKNOWN ? UNKNOWN : ev(c ? n.a : n.b); }
      default: break;
    }
    const l = ev(n.l ?? n.x);
    const r = n.r ? ev(n.r) : undefined;
    if (l === UNKNOWN || r === UNKNOWN) return UNKNOWN;
    switch (n.op) {
      case '==': return equal(l, r);
      case '!=': return !equal(l, r);
      case '<': case '<=': case '>': case '>=': {
        if (!isNumeric(l) || !isNumeric(r)) return false;
        const a = Number(l); const b = Number(r);
        return n.op === '<' ? a < b : n.op === '<=' ? a <= b : n.op === '>' ? a > b : a >= b;
      }
      case 'in': case 'not in': {
        let res;
        if (Array.isArray(r)) res = r.some((x) => equal(x, l));
        else if (isMap(r)) res = typeof l === 'string' && Object.hasOwn(r, l);
        else if (typeof r === 'string') res = l !== null && r.includes(text(l));
        else res = false;
        return n.op === 'in' ? res : !res;
      }
      case '~': return text(l) + text(r);
      case 'neg': return isNumeric(l) ? -Number(l) : null;
      default: {
        if (!isNumeric(l) || !isNumeric(r)) return null;
        const a = Number(l); const b = Number(r);
        const v = n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : n.op === '/' ? (b === 0 ? null : a / b) : b === 0 ? null : a % b;
        return v === null || !Number.isFinite(v) ? null : v;
      }
    }
  };
  return ev(tree);
}
