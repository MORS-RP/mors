// SPDX-License-Identifier: Apache-2.0
// Static checks of the MORS State host in a MORS Lore 0.2 book (Lore 0.2 §3.1, §6.11, §6.12; MORS State 0.1 §3.5):
// conditions (book.when, a group's when, activation.when) as MORS Logic expressions with Lore's roots and functions,
// State's declaration checks inside book.state, and the targets of entry effects.
// What needs the chat's other documents (a write target of another owner, a namespace two books claim) is a bind
// diagnostic of State, not a static check, and is not reported here.
import { parseExpr } from './expr.js';
import { FUNCS } from './logic.js';
import { isObj, arr, objs, pointer } from './common.js';
import { compileError, portableProblems, backtrackingFeatures, countProblems } from './regex.js';

const RANDOM = new Set(['random', 'weighted', 'randint', 'roll', 'pick']);
const PRESET_FUNCS = new Set(['choice_label', 'choice_text']); // MORS Preset's host functions, not Lore's
const STATE_FUNCS = new Set(['state_label', 'state_rank', 'state_instructions', 'state_locked', 'state_unlocked_keys']);
const HISTORY = new Set(['count', 'user_count', 'assistant_count']);
const RESERVED_KEYS = new Set(['chat', 'global', 'turn', 'state', 'picks']); // State §4.1
const ID = /^[a-z][a-z0-9_]{0,63}$/;
// State §3.2: the constraint members and the types they belong to
const CONSTRAINTS = {
  enum: ['text'], ordered: ['text'], ignore_case: ['text'], max_length: ['text'], labels: ['text', 'number'],
  aliases: ['text', 'map'], min: ['number'], max: ['number', 'list'], integer: ['number'], max_step: ['number'],
  items: ['list'], when_full: ['list'], unique: ['list'], key: ['list'], keys: ['map'], fields: ['map'], values: ['map'],
};
const TARGET = /^(chat|state\.([a-z][a-z0-9_]{0,63}))\.([a-z][a-z0-9_]{0,63})/;

const nfc = (s) => (typeof s === 'string' ? s.normalize('NFC') : s);
const usableId = (e) => typeof e?.id === 'string' && e.id !== '';
const entryLabel = (e, index) => {
  if (typeof e.title === 'string' && e.title.trim()) return `entry "${e.title.trim()}"`;
  return usableId(e) ? `entry "${e.id}"` : `entry ${index + 1}`;
};
const isInt = (n) => typeof n === 'number' && Number.isInteger(n);

/** The access chains and calls of a parsed expression (MORS Logic §4 reads). */
function walkTree(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.op === 'get' || node.op === 'name') {
    const keys = [];
    let base = node;
    while (base.op === 'get') { keys.unshift(base.key); base = base.x; }
    if (base.op === 'name') visit({ kind: 'read', root: base.v, keys });
    else walkTree(base, visit);
    for (const k of keys) if (k.op !== 'lit') walkTree(k, visit);
    return;
  }
  if (node.op === 'call') {
    visit({ kind: 'call', f: node.f, args: node.args });
    for (const a of node.args) walkTree(a, visit);
    return;
  }
  for (const k of ['l', 'r', 'x', 'c', 'a', 'b']) if (node[k]) walkTree(node[k], visit);
  for (const k of ['items', 'args']) for (const it of arr(node[k])) walkTree(it, visit);
}

/**
 * Load errors of one Lore condition (Lore 0.2 §6.11), as {check, detail}. `ctx`: the book's own key (null when it owns
 * none), its dependencies by key, the variables it declares, and its entry ids.
 */
export function conditionProblems(src, ctx) {
  let tree;
  try {
    tree = parseExpr(src);
  } catch (e) {
    return [{ check: 'syntax', detail: `the condition does not parse: ${e.message}` }];
  }
  const out = [];
  const lit = (k) => (k && k.op === 'lit' && typeof k.v === 'string' ? k.v : null);
  walkTree(tree, (n) => {
    if (n.kind === 'call') {
      if (RANDOM.has(n.f)) out.push({ check: 'random_in_condition', detail: `"${n.f}()" is not allowed in a condition` });
      else if (n.f === 'activations') {
        const arg = n.args.length === 1 ? lit(n.args[0]) : null;
        if (arg === null) out.push({ check: 'activations_literal', detail: 'activations() takes one entry id in quotes' });
        else if (!ctx.entryIds.has(arg)) out.push({ check: 'activations_entry', detail: `activations('${arg}') names no entry of this book` });
      } else if (STATE_FUNCS.has(n.f)) {
        const arg = n.args.length ? lit(n.args[0]) : null;
        if (arg === null) out.push({ check: 'state_path_literal', detail: `${n.f}() needs a declaration path in quotes as its first argument` });
      } else if (PRESET_FUNCS.has(n.f) || !FUNCS.has(n.f)) out.push({ check: 'unknown_function', detail: `unknown function "${n.f}()" in a lorebook condition` });
      return;
    }
    const first = lit(n.keys[0]);
    if (n.root === 'global') return;
    if (n.root === 'history') {
      if (first === null || !HISTORY.has(first)) out.push({ check: 'history_member', detail: 'a condition reads only history.count, history.user_count and history.assistant_count' });
      return;
    }
    if (n.root === 'chat') {
      const dep = ctx.uses.get('chat');
      if (!dep) out.push({ check: 'root_not_allowed', detail: 'reading "chat" needs { "namespace": "chat" } in book.state.uses' });
      else if (first !== null && Array.isArray(dep.variables) && !dep.variables.includes(first)) out.push({ check: 'variable_not_listed', detail: `chat.${first} is not in the variables this book lists for "chat"` });
      return;
    }
    if (n.root === 'state') {
      if (first === null) { out.push({ check: 'root_not_allowed', detail: 'a condition can\'t read the whole "state" root' }); return; }
      if (first === 'chat') { out.push({ check: 'root_not_allowed', detail: '"state.chat" is not a path; write "chat"' }); return; }
      const own = first === ctx.ownKey;
      const dep = ctx.uses.get(first);
      if (!own && !dep) { out.push({ check: 'root_not_allowed', detail: `state.${first} is neither this book's namespace nor in book.state.uses` }); return; }
      const name = lit(n.keys[1]);
      if (!own && name !== null && Array.isArray(dep.variables) && !dep.variables.includes(name)) out.push({ check: 'variable_not_listed', detail: `state.${first}.${name} is not in the variables this book lists for "${first}"` });
      return;
    }
    out.push({ check: 'root_not_allowed', detail: `"${n.root}" can't be read in a lorebook condition (only chat, state, global and history counts)` });
  });
  return out;
}

/** State §3.2 checks of one declaration; [check, detail] pairs. Lints and type warnings go to `lints`. */
function declarationProblems(v, lints) {
  const out = [];
  if (v.scope !== undefined && v.scope !== 'chat') out.push(['scope', `a lorebook declares only chat variables, not "${v.scope}"`]);
  const type = v.type ?? 'any';
  for (const [member, types] of Object.entries(CONSTRAINTS)) {
    if (v[member] !== undefined && !types.includes(type)) out.push(['constraint_type', `"${member}" doesn't belong to a variable of type "${type}"`]);
  }
  if (out.some(([c]) => c === 'constraint_type')) return out;
  if (type === 'number') {
    if (typeof v.min === 'number' && typeof v.max === 'number' && v.min > v.max) out.push(['constraint_range', `min (${v.min}) is larger than max (${v.max})`]);
    if (v.max_step !== undefined && !(v.max_step > 0)) out.push(['constraint_range', 'max_step must be more than 0']);
    if (v.integer && [v.min, v.max, v.max_step].some((n) => n !== undefined && !isInt(n))) out.push(['constraint_range', 'with "integer", min, max and max_step are whole numbers']);
  }
  if (type === 'text') {
    if (v.enum !== undefined) {
      const seen = arr(v.enum).map((x) => (v.ignore_case && typeof x === 'string' ? x.toLowerCase() : x));
      if (!seen.length) out.push(['constraint_range', 'enum is empty']);
      else if (new Set(seen).size !== seen.length) out.push(['constraint_range', 'enum lists a value twice']);
      if (v.max_length !== undefined) out.push(['constraint_range', 'max_length is not given with enum']);
      for (const t of Object.values(isObj(v.aliases) ? v.aliases : {})) if (!arr(v.enum).includes(t)) out.push(['constraint_range', `alias target "${t}" is not an enum value`]);
    } else if (v.ordered !== undefined || v.ignore_case !== undefined || v.aliases !== undefined) out.push(['constraint_range', 'ordered, ignore_case and aliases need enum']);
  }
  if (type === 'list') {
    if (v.when_full !== undefined && v.max === undefined) out.push(['constraint_range', 'when_full needs max']);
    if (v.key !== undefined && v.unique !== undefined) out.push(['constraint_range', 'unique and key are not both given']);
  }
  if (v.fallback !== undefined && !arr(v.writers).some((w) => w === 'agents' || String(w).startsWith('agent:'))) out.push(['fallback', 'a fallback needs an agent that may write the variable']);
  // the default (State §3.2): a wrong type warns (logic.type), a value off the other constraints is a lint
  const d = v.default;
  if (d !== undefined && d !== null && !out.length) {
    const typeOk = { text: typeof d === 'string', number: typeof d === 'number', bool: typeof d === 'boolean', list: Array.isArray(d), map: isObj(d), any: true }[type];
    if (!typeOk) lints.push(['logic.type', 'default', `the default doesn't fit the type "${type}"`]);
    else if ((type === 'number' && ((typeof v.min === 'number' && d < v.min) || (typeof v.max === 'number' && d > v.max) || (v.integer && !isInt(d))))
      || (type === 'text' && ((v.enum && !arr(v.enum).includes(d) && !(v.ignore_case && arr(v.enum).some((x) => String(x).toLowerCase() === d.toLowerCase())))
        || (isInt(v.max_length) && [...d].length > v.max_length)))
      || (type === 'list' && isInt(v.max) && d.length > v.max)) lints.push(['state.lint', 'default', 'the default is outside the constraints; it is conformed where it is used']);
  }
  return out;
}

/**
 * The State host findings of a Lore 0.2 book (Lore 0.2 §3.1).
 * @returns {{items: object[], invalid: Set<number>}} findings, and the entries a condition's load error makes invalid
 */
export function loreStateFindings(doc) {
  const items = [];
  const invalid = new Set();
  const entries = objs(doc.entries);
  const book = isObj(doc.book) ? doc.book : {};
  const bs = isObj(book.state) ? book.state : {};
  const bookFinding = (spec, check, where, detail, parts) => items.push({ code: spec === 'state.lint' ? 'state_lint' : spec === 'logic.type' ? 'default_type' : 'state_check', spec, check, where, detail, path: pointer(parts) });

  // --- book.state: namespace, declarations, dependencies, migrations ---
  const vars = objs(bs.variables);
  let ownKey = typeof bs.namespace === 'string' && ID.test(bs.namespace) ? bs.namespace : null;
  if (ownKey && RESERVED_KEYS.has(ownKey)) {
    bookFinding('lore.invalid', 'namespace', 'book › state › namespace', `"${ownKey}" is reserved (State §4.1)`, ['book', 'state', 'namespace']);
    ownKey = null;
  }
  const declared = new Map(); // name -> declaration (valid ones only)
  const names = new Set();
  for (const { item: v, index } of vars) {
    const at = `book › state › variable "${v.name ?? index + 1}"`;
    const parts = ['book', 'state', 'variables', index];
    if (names.has(v.name)) { bookFinding('lore.invalid', 'duplicate_variable', at, `"${v.name}" is declared twice; the later declaration is skipped`, parts); continue; }
    names.add(v.name);
    const lints = [];
    const problems = declarationProblems(v, lints);
    for (const [check, detail] of problems) bookFinding('lore.invalid', check, at, detail, parts);
    if (arr(v.writers).includes(`lore:${ownKey}`)) { bookFinding('lore.invalid', 'writer', `${at} › writers`, 'a variable does not name its own book among its writers', [...parts, 'writers']); continue; }
    for (const [spec, check, detail] of lints) bookFinding(spec, check, `${at} › default`, detail, [...parts, 'default']);
    if (!problems.length && ownKey) declared.set(v.name, v);
  }
  const uses = new Map();
  for (const { item: u, index } of objs(bs.uses)) {
    const parts = ['book', 'state', 'uses', index];
    if (u.namespace === ownKey && ownKey) bookFinding('lore.invalid', 'uses', `book › state › uses ${index + 1}`, 'a book does not list its own namespace in uses', parts);
    else if (uses.has(u.namespace)) bookFinding('lore.invalid', 'uses', `book › state › uses ${index + 1}`, `"${u.namespace}" is listed twice`, parts);
    else uses.set(u.namespace, u);
  }
  for (const { item: m, index } of objs(bs.migrations)) {
    const bad = (m.op === 'rename' && (declared.has(m.var) || !declared.has(m.to))) || (m.op === 'drop' && declared.has(m.var))
      || (m.op === 'map' && (!declared.has(m.var) || !isObj(m.values) || !Object.keys(m.values).length))
      || (m.to !== undefined && m.op !== 'rename') || (m.values !== undefined && m.op !== 'map');
    if (bad) bookFinding('lore.invalid', 'migration', `book › state › migration ${index + 1}`, `this ${m.op} migration breaks a rule of State §11.1`, ['book', 'state', 'migrations', index]);
  }

  // a write target is allowed statically when it is a declared variable of the book's own namespace, or a variable of a
  // namespace the book lists in uses (State §3.5: capture_var, effect_var)
  const targetOk = (v) => {
    const m = TARGET.exec(typeof v === 'string' ? v : '');
    if (!m) return false;
    const ns = m[1] === 'chat' ? 'chat' : m[2];
    if (ns === ownKey) return declared.has(m[3]);
    const dep = uses.get(ns);
    return Boolean(dep) && (!Array.isArray(dep.variables) || dep.variables.includes(m[3]));
  };
  const listWrites = new Set();
  const noteWrite = (v) => {
    const m = TARGET.exec(typeof v === 'string' ? v : '');
    if (m && m[2] === ownKey && declared.get(m[3])?.type === 'list' && declared.get(m[3]).max === undefined) listWrites.add(m[3]);
  };
  for (const { item: c, index } of objs(bs.captures)) {
    const at = `book › state › capture "${c.id ?? index + 1}"`;
    if (typeof c.pattern === 'string') {
      const err = compileError(c.pattern, typeof c.flags === 'string' ? c.flags.replace(/[^imsu]/g, '') : '');
      const problems = err ? [] : [...backtrackingFeatures(c.pattern), ...portableProblems(c.pattern), ...countProblems(c.pattern)];
      if (err) bookFinding('lore.invalid', 'regex_pattern', `${at} › pattern`, err, ['book', 'state', 'captures', index, 'pattern']);
      else if (problems.length) bookFinding('lore.invalid', 'capture_not_portable', `${at} › pattern`, String(problems[0]), ['book', 'state', 'captures', index, 'pattern']);
    }
    if (c.on_edit !== undefined && c.strip !== false) bookFinding('lore.invalid', 'on_edit', `${at} › on_edit`, 'only a capture with "strip": false is read again on an edit', ['book', 'state', 'captures', index, 'on_edit']);
    objs(c.ops).forEach(({ item: op, index: oi }) => {
      if (!targetOk(op.var)) bookFinding('lore.invalid', 'capture_var', `${at} › operation ${oi + 1}`, `"${op.var}" is not a variable this book may write`, ['book', 'state', 'captures', index, 'ops', oi]);
      else noteWrite(op.var);
    });
  }

  // --- conditions (Lore 0.2 §6.11) ---
  const ctx = { ownKey, uses, entryIds: new Set(entries.filter(({ item }) => usableId(item)).map(({ item }) => item.id)) };
  const conditionFindings = (src, where, parts, extra) => {
    if (typeof src !== 'string') return false;
    const problems = conditionProblems(src, ctx);
    for (const p of problems) items.push({ code: 'logic.parse', spec: 'logic.parse', check: p.check, where, detail: p.detail, path: pointer(parts), ...extra });
    return problems.length > 0;
  };
  if (conditionFindings(book.when, 'book › when', ['book', 'when'], {})) for (const { index } of entries) invalid.add(index);
  for (const { item: g, index } of objs(doc.groups)) {
    const name = nfc(g.name);
    if (conditionFindings(g.when, `group "${g.name}" › when`, ['groups', index, 'when'], {})) {
      for (const { item: e, index: ei } of entries) if (arr(e.activation?.group?.names).map(nfc).includes(name)) invalid.add(ei);
    }
  }
  for (const { item: e, index } of entries) {
    const extra = usableId(e) ? { id: e.id } : { data: { index } };
    if (conditionFindings(e.activation?.when, `${entryLabel(e, index)} › when`, ['entries', index, 'activation', 'when'], extra)) invalid.add(index);
  }

  // --- effects (Lore 0.2 §6.12; State §3.5 effect_var): the entry keeps running, its effects disabled ---
  for (const { item: e, index } of entries) {
    objs(e.effects).forEach(({ item: op, index: oi }) => {
      if (targetOk(op.var)) { noteWrite(op.var); return; }
      items.push({ code: 'state_check', spec: 'lore.invalid', check: 'effect_var', where: `${entryLabel(e, index)} › effect ${oi + 1}`,
        detail: `"${op.var}" is not a variable this book may write; the entry's effects are switched off`, path: pointer(['entries', index, 'effects', oi]),
        ...(usableId(e) ? { id: e.id } : { data: { index } }) });
    });
  }
  // a list without max that the book writes grows without bound (State §3.5, `unbounded`; once per variable)
  for (const name of listWrites) {
    const index = vars.findIndex(({ item }) => item.name === name);
    bookFinding('state.lint', 'unbounded', `book › state › variable "${name}"`, 'a list that this book writes has no max', ['book', 'state', 'variables', vars[index]?.index ?? index]);
  }
  return { items, invalid };
}
