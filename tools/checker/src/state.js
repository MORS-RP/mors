// SPDX-License-Identifier: Apache-2.0
// MORS State 0.1 in a host document (MORS Preset 0.1 §9 is its reference host): the static checks and lints of State
// §3.5 on declarations, dependencies, migrations and capture targets; conforming (§3.4), which the lints need; the
// type at a path (§5.2); and declaration paths (§3.7). Results carry the check name, the JSON pointer parts of the
// member that holds the mistake (State §14) and a plain-language detail; the host turns them into findings.
import { isObj, arr, objs } from './common.js';
import { equal } from './expr.js';

/** Constraint members (State §3.2): they belong to some types, and to chat variables only (§3.1). */
export const CONSTRAINTS = ['min', 'max', 'integer', 'max_step', 'enum', 'ordered', 'ignore_case', 'max_length', 'labels',
  'items', 'when_full', 'unique', 'key', 'keys', 'aliases', 'names', 'fields', 'values'];
const BELONGS = {
  text: ['enum', 'ordered', 'ignore_case', 'aliases', 'max_length', 'labels'],
  number: ['min', 'max', 'integer', 'max_step', 'labels'],
  bool: [],
  list: ['items', 'max', 'when_full', 'unique', 'key'],
  map: ['keys', 'aliases', 'names', 'fields', 'values'],
  any: [],
};
const KEY = /^[A-Za-z0-9_]{1,64}$/;
const NUMERIC = /^[+-]?[0-9]+(\.[0-9]+)?$/;
const q = (v) => JSON.stringify(v);

/** The type of a declaration or value type; a missing `type` is `any` (State §3.1). */
export const typeOf = (t) => (isObj(t) && typeof t.type === 'string' ? t.type : 'any');
/** MORS Logic `lower()`. */
export const lower = (s) => String(s).toLowerCase();

/** The State type name of a JSON value (§3.2): text, number, bool, list, map, null, or other. */
export const jsonKind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'list' : typeof v === 'string' ? 'text'
  : typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'bool' : isObj(v) ? 'map' : 'other');

/** Whether a value is of a type (null fits every type, every value fits `any`). */
export const kindFits = (v, type) => v === null || type === 'any' || jsonKind(v) === type;

/** Strict JSON equality (a number and a numeric string differ, key order does not matter). */
export function sameJson(a, b) {
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameJson(x, b[i]));
  if (isObj(a) || isObj(b)) {
    if (!isObj(a) || !isObj(b)) return false;
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && sameJson(a[k], b[k]));
  }
  return a === b;
}

/** A map key normalised as the map type `t` normalises its keys (§3.4 step 7: `keys`, then `aliases`). */
export function normaliseKey(t, k) {
  let key = isObj(t) && t.keys === 'lower' ? lower(k) : k;
  if (isObj(t) && isObj(t.aliases)) {
    const alias = Object.keys(t.aliases).find((a) => (t.keys === 'lower' ? lower(a) : a) === key);
    if (alias !== undefined && typeof t.aliases[alias] === 'string') key = t.aliases[alias];
  }
  return key;
}

/**
 * Conform a value to a declaration with no base (State §3.4). Returns {ok: true, value} or {ok: false, reason}.
 * With `fieldDefaults: false`, absent fields are not filled in from their defaults (step 7), so the result shows
 * only what the constraints change. The 1 MiB size floor is not applied.
 */
export function conform(value, t, { fieldDefaults = true } = {}) {
  const fail = (reason) => { throw Object.assign(new Error(reason), { reason }); };
  const go = (v, d) => {
    if (v === null) return null;
    const type = typeOf(d);
    if (type === 'text') {
      if (typeof v !== 'string') fail('not_text');
      let out = v;
      if (Array.isArray(d.enum)) {
        const eq = (a, b) => (d.ignore_case === true ? lower(a) === lower(b) : a === b);
        let hit = d.enum.find((e) => typeof e === 'string' && eq(e, v));
        if (hit === undefined && isObj(d.aliases)) hit = Object.entries(d.aliases).find(([a]) => eq(a, v))?.[1];
        if (hit === undefined) fail('not_in_enum');
        out = hit;
      }
      if (Number.isInteger(d.max_length) && d.max_length >= 0) out = [...out].slice(0, d.max_length).join('');
      return out;
    }
    if (type === 'number') {
      let n;
      if (typeof v === 'number' && Number.isFinite(v)) n = v;
      else if (typeof v === 'string' && NUMERIC.test(v)) n = Number(v);
      else fail('not_numeric');
      if (d.integer === true) n = Math.sign(n) * Math.round(Math.abs(n));
      if (typeof d.min === 'number' && n < d.min) n = d.min;
      if (typeof d.max === 'number' && n > d.max) n = d.max;
      return n;
    }
    if (type === 'bool') {
      if (typeof v !== 'boolean') fail('not_bool');
      return v;
    }
    if (type === 'list') {
      if (!Array.isArray(v)) fail('not_a_list');
      let items = v.map((x) => (isObj(d.items) ? go(x, d.items) : x));
      if (typeof d.key === 'string') {
        const kept = [];
        for (const x of items) {
          if (!isObj(x) || x[d.key] === undefined || x[d.key] === null) fail('not_keyed');
          if (!kept.some((y) => equal(y[d.key], x[d.key]))) kept.push(x);
        }
        items = kept;
      }
      if (d.unique === true) {
        const kept = [];
        for (const x of items) if (!kept.some((y) => equal(y, x))) kept.push(x);
        items = kept;
      }
      if (Number.isInteger(d.max) && d.max >= 0 && items.length > d.max) {
        items = d.when_full === 'ignore_new' ? items.slice(0, d.max) : items.slice(items.length - d.max);
      }
      return items;
    }
    if (type === 'map') {
      if (!isObj(v)) fail('not_a_map');
      const out = new Map();
      for (const [k0, x] of Object.entries(v)) {
        const k = normaliseKey(d, k0);
        if (out.has(k)) fail('key_collision');
        const field = isObj(d.fields) && Object.hasOwn(d.fields, k) && isObj(d.fields[k]) ? d.fields[k] : null;
        if (!field && isObj(d.fields) && d.values === undefined) fail('unknown_key');
        out.set(k, go(x, field ?? (isObj(d.values) ? d.values : {})));
      }
      if (fieldDefaults && isObj(d.fields)) {
        for (const [k, f] of Object.entries(d.fields)) {
          if (!out.has(k) && isObj(f) && f.default !== undefined && f.default !== null) out.set(k, go(f.default, f));
        }
      }
      return Object.fromEntries(out);
    }
    return v; // any
  };
  try {
    return { ok: true, value: go(value, t) };
  } catch (e) {
    if (e.reason) return { ok: false, reason: e.reason };
    throw e;
  }
}

/**
 * Whether a value fits a declaration: it is of the declared type, and conforming it (no base) neither fails nor
 * changes it. What a default must do to escape the `default` lint, and a `fallback` to pass its check (§3.2, §3.6).
 */
export function fits(value, t) {
  if (value === null) return true;
  if (!kindFits(value, typeOf(t))) return false;
  const r = conform(value, t, { fieldDefaults: false });
  return r.ok && sameJson(r.value, value);
}

// --- declarations (§3.1, §3.2, §3.6) -------------------------------------------------------------------------------

/** constraint_type, constraint_range and the enum_alias lint on one value type, recursively into items, fields, values. */
function checkType(t, parts, errors, lints) {
  const type = typeOf(t);
  const at = (...more) => [...parts, ...more];
  const err = (check, p, detail) => errors.push({ check, parts: p, detail });
  const range = (p, detail) => err('constraint_range', p, detail);
  for (const m of CONSTRAINTS) {
    if (t[m] === undefined || BELONGS[type]?.includes(m)) continue;
    err('constraint_type', at(m), !BELONGS[type] ? `"${m}" belongs to no type "${type}"`
      : type === 'any' ? `"${m}" is a constraint, and a variable ${t.type === undefined ? 'without a "type"' : 'of type "any"'} takes none`
        : `"${m}" is not a constraint of type "${type}" (it takes ${BELONGS[type].length ? BELONGS[type].map((x) => `"${x}"`).join(', ') : 'none'})`);
  }
  const has = (m) => t[m] !== undefined && BELONGS[type]?.includes(m);

  if (type === 'number') {
    if (has('min') && has('max') && typeof t.min === 'number' && typeof t.max === 'number' && t.min > t.max) {
      range(at('max'), `"max" (${t.max}) is below "min" (${t.min})`);
    }
    if (has('max_step') && typeof t.max_step === 'number' && !(t.max_step > 0)) range(at('max_step'), '"max_step" must be more than 0');
    if (t.integer === true) {
      for (const m of ['min', 'max', 'max_step']) {
        if (has(m) && typeof t[m] === 'number' && !Number.isInteger(t[m])) range(at(m), `"${m}" is ${t[m]}, but the variable holds whole numbers ("integer")`);
      }
    }
    if (has('labels')) {
      arr(t.labels).forEach((l, j) => {
        if (isObj(l) && l.value !== undefined) range(at('labels', j, 'value'), 'a label of a number names a range ("min", "max"), not a "value"');
      });
    }
  }

  if (type === 'text') {
    const en = has('enum') && Array.isArray(t.enum) ? t.enum : null;
    if (en) {
      if (!en.length) range(at('enum'), 'the enum lists no value');
      const seen = new Set();
      en.forEach((v, j) => {
        const k = t.ignore_case === true ? lower(v) : v;
        if (seen.has(k)) range(at('enum', j), t.ignore_case === true ? `${q(v)} is already in the enum (ignoring case)` : `${q(v)} is already in the enum`);
        seen.add(k);
      });
    }
    for (const m of ['ordered', 'ignore_case']) if (has(m) && t[m] === true && !en) range(at(m), `"${m}" needs an "enum"`);
    if (has('aliases') && isObj(t.aliases)) {
      if (!en) range(at('aliases'), 'aliases of a text point at enum values, and this variable has no "enum"');
      else {
        for (const [a, target] of Object.entries(t.aliases)) {
          if (!en.includes(target)) range(at('aliases', a), `the alias ${q(a)} points at ${q(target)}, which is not in the enum`);
        }
        for (const a of Object.keys(t.aliases)) {
          const same = en.find((v) => typeof v === 'string' && (t.ignore_case === true ? lower(v) === lower(a) : v === a));
          if (same !== undefined) lints.push({ check: 'enum_alias', parts: at('aliases', a), detail: `the alias ${q(a)} is also an enum value${same !== a ? ` (${q(same)}, ignoring case)` : ''}, so it is never used` });
        }
      }
    }
    if (has('max_length') && en) range(at('max_length'), '"max_length" can\'t be given with an "enum": an enum value is never cut');
    else if (has('max_length') && !(Number.isInteger(t.max_length) && t.max_length >= 0)) range(at('max_length'), '"max_length" must be a whole number, 0 or more');
    if (has('labels')) {
      arr(t.labels).forEach((l, j) => {
        if (!isObj(l)) return;
        if (l.value === undefined) range(at('labels', j), 'a label of a text names one of its enum values in "value"');
        else if (!en || !en.includes(l.value)) range(at('labels', j, 'value'), en ? `${q(l.value)} is not in the enum` : `${q(l.value)} can't be labelled: the variable has no "enum"`);
        for (const m of ['min', 'max']) if (l[m] !== undefined) range(at('labels', j, m), `a label of a text names a "value", not a range ("${m}")`);
      });
    }
  }

  if (type === 'list') {
    if (has('max') && !(Number.isInteger(t.max) && t.max >= 0)) range(at('max'), 'a list\'s "max" is its largest number of items: a whole number, 0 or more');
    if (has('when_full') && !has('max')) range(at('when_full'), '"when_full" says what happens when the list reaches its "max", and there is no "max"');
    if (has('key')) {
      if (typeof t.key !== 'string' || !KEY.test(t.key)) range(at('key'), '"key" must be 1 to 64 letters, digits or _');
      if (isObj(t.items) && typeOf(t.items) !== 'map') {
        range(t.items.type === undefined ? at('items') : at('items', 'type'), `a list with a "key" holds maps, so its "items" must be of type "map" (or left out), not "${typeOf(t.items)}"`);
      }
      if (has('unique')) range(at('unique'), '"unique" and "key" can\'t both be given: a list with a "key" is unique by that key');
    }
    if (has('items') && isObj(t.items)) checkType(t.items, at('items'), errors, lints);
  }

  if (type === 'map') {
    if (has('aliases') && isObj(t.aliases)) {
      const norm = (k) => (t.keys === 'lower' ? lower(k) : k);
      const aliasKeys = new Set(Object.keys(t.aliases).map(norm));
      for (const [a, target] of Object.entries(t.aliases)) {
        if (typeof target !== 'string') continue;
        if (t.keys === 'lower' && target !== lower(target)) range(at('aliases', a), `with "keys": "lower", the alias ${q(a)} must point at a lowercase key (${q(lower(target))})`);
        if (aliasKeys.has(norm(target))) range(at('aliases', a), `the alias ${q(a)} points at ${q(target)}, which is itself an alias`);
      }
    }
    // §3.2, §5.5: the member of a record that lists its nicknames is a field name
    if (has('names') && isObj(t.names) && t.names.nicknames !== undefined && !(typeof t.names.nicknames === 'string' && KEY.test(t.names.nicknames))) {
      range(at('names', 'nicknames'), `the nickname member ${q(String(t.names.nicknames))} must be 1 to 64 letters, digits or _`);
    }
    if (has('fields') && isObj(t.fields)) {
      for (const [k, f] of Object.entries(t.fields)) {
        if (!KEY.test(k)) range(at('fields', k), `the field name ${q(k)} must be 1 to 64 letters, digits or _`);
        if (isObj(f)) checkType(f, at('fields', k), errors, lints);
      }
    }
    if (has('values') && isObj(t.values)) checkType(t.values, at('values'), errors, lints);
  }
}

/**
 * The static checks and lints of State §3.5 on one variable declaration (not `duplicate_variable`, which the host
 * checks across declarations). `ownWriter` is the writer of the document itself (`preset`), `scopes` the scopes the
 * host defines. Returns {errors, lints}; lints are given only for a declaration without errors, since a declaration
 * that fails a check is skipped (State §3.5).
 */
export function checkVariable(v, parts, { ownWriter = 'preset', scopes = ['chat', 'turn', 'global'] } = {}) {
  const errors = [];
  const lints = [];
  const scope = v.scope ?? 'chat';
  if (!scopes.includes(scope)) errors.push({ check: 'scope', parts: [...parts, 'scope'], detail: `${q(scope)} is not a scope here (${scopes.map(q).join(', ')})` });
  if (scope !== 'chat') {
    for (const m of [...CONSTRAINTS, 'writers', 'fallback']) {
      if (v[m] !== undefined) errors.push({ check: 'scope', parts: [...parts, m], detail: `"${m}" applies to chat variables only, and this variable's scope is ${q(scope)}` });
    }
    return { errors, lints: [] };
  }
  checkType(v, parts, errors, lints);
  arr(v.writers).forEach((w, j) => {
    if (w === ownWriter) errors.push({ check: 'writer', parts: [...parts, 'writers', j], detail: `${q(w)} is this document's own writer, which writes its own variables without being listed` });
  });
  if (v.fallback !== undefined) {
    const agent = arr(v.writers).some((w) => w === 'agents' || (typeof w === 'string' && w.startsWith('agent:')));
    if (!agent) {
      errors.push({ check: 'fallback', parts: [...parts, 'fallback'], detail: 'a "fallback" makes the variable a verdict that an agent decides, but its "writers" name no agent ("agents" or "agent:<key>")' });
    } else if (!errors.length && !fits(v.fallback, v)) {
      errors.push({ check: 'fallback', parts: [...parts, 'fallback'], detail: `the fallback ${short(v.fallback)} does not fit the declaration (its type or its constraints)` });
    }
  }
  if (errors.length) return { errors, lints: [] };
  if (v.default !== undefined && v.default !== null && kindFits(v.default, typeOf(v)) && !fits(v.default, v)) {
    const r = conform(v.default, v, { fieldDefaults: false });
    lints.push({ check: 'default', parts: [...parts, 'default'], detail: r.ok
      ? `the default ${short(v.default)} is outside the constraints; apps use ${short(r.value)} instead`
      : `the default ${short(v.default)} is outside the constraints (${r.reason.replace(/_/g, ' ')}); apps use it as written` });
  }
  return { errors, lints };
}

function short(v) {
  const s = JSON.stringify(v);
  return s.length > 40 ? s.slice(0, 37) + '…' : s;
}

// --- dependencies (§4.2) and migrations (§11.1) --------------------------------------------------------------------

/**
 * The `uses` check (§3.5): a dependency on the document's own key, or a second dependency on one key. Returns
 * {errors, deps}, where deps maps each key of a dependency that passes to {index, variables: Set | null, optional}.
 */
export function checkUses(uses, { ownKey = 'chat', parts = ['uses'] } = {}) {
  const errors = [];
  const deps = new Map();
  for (const { item, index } of objs(uses)) {
    const ns = item.namespace;
    if (typeof ns !== 'string') continue;
    const p = [...parts, index, 'namespace'];
    if (ns === ownKey) errors.push({ check: 'uses', parts: p, detail: `${q(ns)} is this document's own namespace: it reads and writes ${ns}.<name> without a dependency` });
    else if (deps.has(ns)) errors.push({ check: 'uses', parts: p, detail: `${q(ns)} is already listed (dependency ${deps.get(ns).index + 1})` });
    else deps.set(ns, { index, variables: Array.isArray(item.variables) ? new Set(item.variables.filter((x) => typeof x === 'string')) : null, optional: item.optional === true });
  }
  return { errors, deps };
}

/**
 * The `migration` check and the `migration_value` lint (§11.1). `declared` maps each variable that the document
 * declares now (and that passes its checks) to its declaration. Returns {errors, lints}.
 */
export function checkMigrations(migrations, declared, { parts = ['migrations'] } = {}) {
  const errors = [];
  const lints = [];
  for (const { item: m, index } of objs(migrations)) {
    const p = (...more) => [...parts, index, ...more];
    const err = (at, detail) => errors.push({ check: 'migration', parts: at, detail });
    const now = (n) => typeof n === 'string' && declared.has(n);
    if (m.op === 'rename') {
      if (now(m.var)) err(p('var'), `${q(m.var)} is still declared: a rename moves a variable that is no longer declared`);
      if (typeof m.to !== 'string') err(p(), 'a rename needs "to", the variable that takes the old one\'s place');
      else if (!now(m.to)) err(p('to'), `${q(m.to)} is not declared now: a rename must lead to a declared variable`);
    } else if (m.op === 'drop') {
      if (now(m.var)) err(p('var'), `${q(m.var)} is still declared: a drop removes a variable that is no longer declared`);
    } else if (m.op === 'map') {
      if (!now(m.var)) err(p('var'), `${q(m.var)} is not declared now: a map changes the values of a declared variable`);
    }
    if (m.to !== undefined && m.op !== 'rename') err(p('to'), '"to" belongs to a rename only');
    if (m.values !== undefined && m.op !== 'map') err(p('values'), '"values" belong to a map only');
    else if (m.op === 'map' && !(isObj(m.values) && Object.keys(m.values).length)) err(m.values === undefined ? p() : p('values'), 'a map needs "values": the old values and the new ones');
    if (m.op === 'map' && isObj(m.values) && now(m.var)) {
      const d = declared.get(m.var);
      const en = typeOf(d) === 'text' && Array.isArray(d.enum) ? d.enum : [];
      for (const k of Object.keys(m.values)) {
        if (en.includes(k)) lints.push({ check: 'migration_value', parts: p('values', k), detail: `${q(k)} is a current value of ${q(m.var)}, so values written under the current version are changed too` });
      }
    }
  }
  return { errors, lints };
}

// --- paths (§5.1, §5.2, §6.2, §3.7) ---------------------------------------------------------------------------------

/**
 * A capture target (§6.2) or a resolved path (§5.1) split up: {root: 'chat'|'state', key, name, segments}; each
 * segment is {bracket, key, raw} with `key` null for a bracket that holds a capture template ($…) and `raw` the
 * segment as written. Null when it is not written as a target.
 */
export function parseTarget(s) {
  if (typeof s !== 'string') return null;
  const m = /^(?:(chat)|state\.([a-z][a-z0-9_]{0,63}))\.([a-z][a-z0-9_]{0,63})((?:\.[A-Za-z0-9_]{1,64}|\[[^[\]]+\])*)$/.exec(s);
  if (!m) return null;
  const segments = [...m[4].matchAll(/\.([A-Za-z0-9_]{1,64})|\[([^[\]]+)\]/g)].map((x) => (x[1] !== undefined
    ? { bracket: false, key: x[1], raw: x[0] }
    : { bracket: true, key: x[2].includes('$') ? null : x[2].trim(), raw: x[0] }));
  return { root: m[1] ? 'chat' : 'state', key: m[1] ? 'chat' : m[2], name: m[3], segments };
}

/**
 * The index of the first bracket segment where the type at that place (§5.2) is neither `map` nor `any`, or -1: the
 * `bracket_target` check (§6.2). A bracket that holds a capture template names an unknown key: after it, a map with
 * `fields` could lead to any of them, so the rest is not checked.
 */
export function badBracket(decl, segments) {
  let t = decl;
  for (const [i, s] of segments.entries()) {
    const type = t === undefined ? undefined : typeOf(t);
    if (s.bracket && type !== 'map' && type !== 'any') return i;
    if (type === 'any') t = {};
    else if (type === 'map') {
      if (s.key === null) {
        if (isObj(t.fields) && Object.keys(t.fields).length) return -1;
        t = isObj(t.values) ? t.values : {};
      } else {
        const k = normaliseKey(t, s.key);
        t = isObj(t.fields) && Object.hasOwn(t.fields, k) && isObj(t.fields[k]) ? t.fields[k] : isObj(t.values) ? t.values : {};
      }
    } else t = undefined; // the type at a path into a value that is not a map is not defined
  }
  return -1;
}

/**
 * A declaration path (§3.7): `chat.<name>` or `state.<key>.<name>`, then `.<field>` and `[]` segments. Returns
 * {root, key, name, segments} with segments such as 'mood' and '[]', or null.
 */
export function parseDeclPath(s) {
  if (typeof s !== 'string') return null;
  const m = /^(?:(chat)|state\.([a-z][a-z0-9_]{0,63}))\.([a-z][a-z0-9_]{0,63})((?:\.[A-Za-z0-9_]{1,64}|\[\])*)$/.exec(s);
  if (!m) return null;
  return { root: m[1] ? 'chat' : 'state', key: m[1] ? 'chat' : m[2], name: m[3], segments: [...m[4].matchAll(/\.([A-Za-z0-9_]{1,64})|\[\]/g)].map((x) => x[1] ?? '[]') };
}
