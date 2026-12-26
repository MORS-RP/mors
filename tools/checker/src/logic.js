// SPDX-License-Identifier: Apache-2.0
// Light checks of MORS Logic templates (MORS Logic; Preset §7, its host): balanced tags, roots, functions, write targets,
// option names.
// Not a full parser: it finds the mistakes creators make most often and points at them.
import { compileError, portableProblems, backtrackingFeatures, countProblems } from './regex.js';
import { parseExpr } from './expr.js';
import { parseDeclPath, typeOf } from './state.js';
import { isObj } from './common.js';

export const ROOTS = new Set(['opt', 'turn', 'chat', 'state', 'global', 'char', 'user', 'card', 'persona', 'gen', 'model',
  'history', 'time', 'group', 'source']);
export const FUNCS = new Set(['len', 'has', 'default', 'lower', 'upper', 'trim', 'contains', 'starts_with', 'ends_with',
  'replace', 'matches', 'split', 'join', 'number', 'text', 'round', 'min', 'max', 'abs', 'push', 'remove', 'slice', 'keys',
  'get', 'choice_label', 'choice_text', 'random', 'weighted', 'randint', 'roll', 'pick',
  'state_label', 'state_rank', 'state_instructions', 'state_locked', 'state_unlocked_keys']);
const RANDOM = new Set(['random', 'weighted', 'randint', 'roll', 'pick']);
// MORS State §3.7: the first three look up declarations; state_locked and state_unlocked_keys read the locks.
// All are allowed wherever their path's root is. [min, max] arguments; the lock functions take keys after the path.
const STATE_FUNCS = new Map([['state_label', [2, 2]], ['state_rank', [2, 2]], ['state_instructions', [1, 1]],
  ['state_locked', [1, Infinity]], ['state_unlocked_keys', [1, Infinity]]]);
const VARIABLE_PATH_FUNCS = new Set(['state_instructions', 'state_locked', 'state_unlocked_keys']);
const RESERVED = new Set(['and', 'or', 'not', 'in', 'true', 'false', 'null']);

/** Split a template into tags; strings inside tags may contain "}}". */
function scanTags(src) {
  const tags = [];
  let i = 0;
  while (true) {
    const j = src.indexOf('{{', i);
    if (j < 0) break;
    if (src.startsWith('{{#raw}}', j)) {
      const k = src.indexOf('{{/raw}}', j);
      if (k < 0) { tags.push({ at: j, head: '#raw', unclosed: true }); break; }
      i = k + 8; continue;
    }
    if (/^\{\{~?\s*\/\//.test(src.slice(j, j + 64))) {
      const k = src.indexOf('}}', j);
      if (k < 0) { tags.push({ at: j, head: '//', unclosed: true }); break; }
      i = k + 2; continue;
    }
    let k = j + 2;
    let q = null;
    for (; k < src.length; k++) {
      const c = src[k];
      if (q) { if (c === '\\') { k++; continue; } if (c === q) q = null; }
      else if (c === '"' || c === "'") q = c;
      else if (src.startsWith('}}', k)) break;
    }
    if (k >= src.length) { tags.push({ at: j, head: src.slice(j + 2, j + 30), unclosed: true }); break; }
    let body = src.slice(j + 2, k);
    if (body.startsWith('~')) body = body.slice(1);
    if (body.endsWith('~')) body = body.slice(0, -1);
    tags.push({ at: j, head: body.trim() });
    i = k + 2;
  }
  return tags;
}

/**
 * The string literal that is the second argument of a call whose "(" is at `open`, decoded, with its offset; null
 * when that argument is not a plain literal.
 */
function literalSecondArg(expr, open) {
  let i = open + 1;
  let depth = 0;
  for (; i < expr.length; i++) {
    const c = expr[i];
    if (c === '"' || c === "'") { const q = c; for (i++; i < expr.length && expr[i] !== q; i++) if (expr[i] === '\\') i++; continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') { if (depth === 0) return null; depth--; }
    else if (c === ',' && depth === 0) break;
  }
  const m = expr.slice(i + 1).match(/^\s*(['"])((?:\\.|(?!\1)[^\\])*)\1\s*\)/);
  if (!m) return null;
  const at = i + 1 + m[0].indexOf(m[1]);
  const value = m[2].replace(/\\(u\{([0-9a-fA-F]{1,6})\}|u([0-9a-fA-F]{4})|.)/g, (x, e, cp, u4) => {
    if (cp || u4) return String.fromCodePoint(parseInt(cp || u4, 16));
    return { n: '\n', t: '\t', r: '\r' }[e] ?? e;
  });
  return { value, at };
}

/** Why a literal matches() pattern is not allowed (MORS Logic §7); empty when it is. */
export function matchesProblems(pattern) {
  const err = compileError(pattern, 'u');
  if (err) return [err];
  return [...backtrackingFeatures(pattern).map((f) => `uses ${f}`), ...portableProblems(pattern), ...countProblems(pattern)];
}

/** The MORS Logic inside a template: the heads of its tags (comments and #raw sections left out). */
export function tagHeads(src) {
  return scanTags(String(src ?? '')).filter((t) => !t.unclosed).map((t) => t.head);
}

/** Position (1-based line and column) of an offset. */
export function position(src, offset) {
  const before = src.slice(0, offset).split(/\r\n|\r|\n/);
  return { line: before.length, col: before[before.length - 1].length + 1 };
}

/** Names used in an expression: [{root, path, call}] with string literals removed. */
function namesIn(expr) {
  const noStrings = expr.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, (m) => ' '.repeat(m.length));
  const out = [];
  const re = /(\.?)([A-Za-z][A-Za-z0-9_]*)((?:\.[A-Za-z0-9_]+)*)\s*(\()?/g;
  let m;
  while ((m = re.exec(noStrings))) {
    if (m[1] === '.') continue;
    const before = noStrings[m.index - 1];
    if (before && /[0-9]/.test(before)) continue;
    out.push({ root: m[2], path: m[3] ? m[3].slice(1).split('.') : [], call: Boolean(m[4]), at: m.index, raw: expr });
  }
  return out;
}

/**
 * Check one template or expression.
 * @param {string} src
 * Kinds: template (block content), when (block when), option-when, capture-when (also transform when), and
 * transform-template (find / replace: output tags and comments only, transform roots, no random functions).
 * `ctx`: choiceIds, optionIds, multiIds, chatVars (declared chat variable names), and for MORS State: deps (Map of
 * the keys in `uses` to a Set of their listed variables, or null) and chatDecls (Map of chat variable declarations).
 * @param {{kind: string, where: string, ctx: object}} o
 * @returns {Array<{code: string, check?: string, where: string, detail: string, pos?: object}>}
 */
export function checkLogic(src, { kind, where, ctx }) {
  const found = [];
  const add = (code, detail, offset, check) => found.push({ code, check, where, detail, pos: offset == null ? undefined : position(src, offset) });
  // Preset §7.8: wherever an expression may read `chat`, it may read `state` too
  const allowed = {
    template: null, // every root
    when: new Set([...ROOTS].filter((r) => r !== 'turn' && r !== 'source')),
    'option-when': new Set(['opt']),
    'capture-when': new Set(['opt', 'chat', 'state']),
    'transform-template': new Set(['opt', 'chat', 'state', 'global', 'char', 'user']),
  }[kind];
  const mayRead = (root) => !allowed || allowed.has(root);
  const deps = ctx.deps instanceof Map ? ctx.deps : new Map();
  const chatDecls = ctx.chatDecls instanceof Map ? ctx.chatDecls : new Map();
  const isCondition = kind !== 'template';
  const isTransform = kind === 'transform-template';
  const listed = (set) => [...set].map((v) => `"${v}"`).join(', ') || 'none';

  // MORS State §4.2, Preset §7.3: a read of `state.<key>` needs the key in `uses`, and a literal variable name in its
  // `variables` when they are given; the whole `state` root is never read. The error is at the root name.
  const stateRead = (at, keys) => {
    const lit = (k) => (k && k.op === 'lit' && (typeof k.v === 'string' || typeof k.v === 'number') ? String(k.v) : null);
    const key = lit(keys[0]);
    if (key === null) { add('logic.parse', 'the whole "state" root can\'t be read: name a namespace and a variable, state.<key>.<name>', at, 'state_root'); return; }
    if (key === 'chat') { add('logic.parse', 'state.chat is not a path: the preset\'s own variables are read as chat.<name>', at, 'state_chat'); return; }
    if (!deps.has(key)) { add('logic.parse', `state.${key} is read, but "${key}" is not listed in "uses"`, at, 'state_uses'); return; }
    const vars = deps.get(key).variables;
    const name = lit(keys[1]);
    if (vars && name !== null && !vars.has(name)) add('logic.parse', `state.${key}.${name} is read, but the dependency on "${key}" lists only ${listed(vars)}`, at, 'state_variable');
  };

  // MORS State §3.7, Preset §7.5: the state functions take a declaration path in quotes
  const stateCall = (n, base) => {
    const [min, max] = STATE_FUNCS.get(n.f);
    if (n.args.length < min || n.args.length > max) {
      const says = max === Infinity ? 'a variable path in quotes, then any keys' : min === 1 ? 'one argument' : 'two arguments';
      add('logic.parse', `${n.f}() takes ${says}`, base + n.close, 'arity');
    }
    const a = n.args[0];
    if (!a || a.op !== 'lit' || typeof a.v !== 'string') {
      add('logic.parse', `${n.f}() needs a declaration path in quotes as its first argument, such as 'chat.tension'`, base + n.at, 'state_path');
      return;
    }
    const at = base + a.at;
    const bad = (detail, check = 'state_path') => add('logic.parse', detail, at, check);
    const p = parseDeclPath(a.v);
    if (!p) { bad(`'${a.v}' is not a declaration path: write 'chat.<name>' or 'state.<key>.<name>', then .<field> or [] for what is inside`); return; }
    if (!mayRead(p.root)) { bad(`'${a.v}' starts at "${p.root}", which can't be read here`); return; }
    if (VARIABLE_PATH_FUNCS.has(n.f) && p.segments.length) { bad(`${n.f}() names a variable, and '${a.v}' goes inside one: write '${p.root === 'chat' ? 'chat' : `state.${p.key}`}.${p.name}', without .<field> or []`); return; }
    if (p.root === 'state') {
      // another owner's declarations are not in this file: only the dependency can be checked
      if (p.key === 'chat') bad(`'${a.v}' is not a path: the preset's own variables are named 'chat.${p.name}'`);
      else if (!deps.has(p.key)) bad(`'${a.v}' names the namespace "${p.key}", which is not listed in "uses"`);
      else if (deps.get(p.key).variables && !deps.get(p.key).variables.has(p.name)) bad(`'${a.v}' names "${p.name}", but the dependency on "${p.key}" lists only ${listed(deps.get(p.key).variables)}`);
      return;
    }
    let t = chatDecls.get(p.name);
    if (!t) {
      bad(ctx.brokenChat?.has(p.name) ? `'${a.v}' names chat.${p.name}, whose declaration has a mistake, so it counts as not declared`
        : `'${a.v}' names chat.${p.name}, which is not a declared chat variable`);
      return;
    }
    let shown = `chat.${p.name}`;
    for (const s of p.segments) {
      const type = typeOf(t);
      if (s === '[]') {
        if (type === 'list') t = isObj(t.items) ? t.items : {};
        else if (type === 'map') t = isObj(t.values) ? t.values : {};
        else { bad(`${shown} is ${type === 'any' ? 'of type "any"' : `a ${type}`}, not a list or a map, so [] names nothing in it`); return; }
      } else if (type === 'map' && isObj(t.fields) && Object.hasOwn(t.fields, s) && isObj(t.fields[s])) t = t.fields[s];
      else { bad(`${shown} declares no field "${s}"`); return; }
      shown += s === '[]' ? '[]' : `.${s}`;
    }
    if (n.f === 'state_rank' && !(typeOf(t) === 'text' && Array.isArray(t.enum) && t.ordered === true)) {
      bad(`state_rank() needs an ordered enum (an "enum" with "ordered": true), and ${shown} is not one`, 'state_rank');
    }
  };

  // walk a parsed expression for reads of `state` and calls of the State functions
  const checkState = (tree, base, locals) => {
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (n.op === 'name') {
        if (n.v === 'state' && !locals.has('state') && mayRead('state')) stateRead(base + n.at, []);
        return;
      }
      if (n.op === 'get') {
        const keys = [];
        let x = n;
        while (x.op === 'get') { keys.unshift(x.key); x = x.x; }
        if (x.op === 'name' && x.v === 'state' && !locals.has('state')) {
          if (mayRead('state')) stateRead(base + x.at, keys);
          keys.forEach(visit);
          return;
        }
        visit(n.x);
        visit(n.key);
        return;
      }
      if (n.op === 'call') {
        if (STATE_FUNCS.has(n.f)) stateCall(n, base);
        n.args.forEach(visit);
        return;
      }
      if (n.op === 'list') { n.items.forEach(visit); return; }
      for (const k of ['x', 'l', 'r', 'c', 'a', 'b']) if (n[k]) visit(n[k]);
    };
    visit(tree);
  };

  // MORS State §4.3, Preset §7.1: `#set state.<key>.<name>` needs the key in `uses` (and the variable in its
  // `variables` when given); `state.<key>` alone and `state.chat.<name>` name no variable. The error is at the target.
  const stateTarget = (target, at) => {
    const [, key, name] = target;
    if (!key) add('logic.parse', '"state" alone names no variable: write state.<key>.<name>', at, 'state_target');
    else if (key === 'chat') add('logic.parse', `state.chat is not a path: write chat.${target.slice(2).join('.') || '<name>'}`, at, 'state_target');
    else if (!name) add('logic.parse', `state.${key} names a namespace, not a variable: write state.${key}.<name>`, at, 'state_target');
    else if (!deps.has(key)) add('logic.parse', `state.${key}.${name} can't be written: "${key}" is not listed in "uses"`, at, 'state_target');
    else if (deps.get(key).variables && !deps.get(key).variables.has(name)) add('logic.parse', `state.${key}.${name} can't be written: the dependency on "${key}" lists only ${listed(deps.get(key).variables)}`, at, 'state_target');
  };

  // `base`: the offset of the expression in the source, so a syntax error points inside it (MORS Logic §10)
  const checkExpr = (expr, offset, locals, base = offset ?? 0) => {
    // a syntax error and a name error: only the earlier one is reported (one load error per expression)
    let syntaxAt = Infinity;
    let syntaxMsg = '';
    try {
      parseExpr(expr);
    } catch (e) {
      if (e instanceof SyntaxError) { syntaxAt = typeof e.at === 'number' ? e.at : 0; syntaxMsg = e.message; }
    }
    const before = found.length;
    for (const n of namesIn(expr)) {
      if (n.at >= syntaxAt) continue;
      // a condition points at the name itself; a tag at its opening braces
      const at = offset == null ? n.at : offset;
      if (RESERVED.has(n.root) || locals.has(n.root)) continue;
      if (n.call) {
        if (!FUNCS.has(n.root)) add('logic.parse', `unknown function "${n.root}()"`, at, 'unknown_function');
        else if (isCondition && RANDOM.has(n.root)) add('logic.parse', `"${n.root}()" is not allowed in a condition`, at, 'random_in_condition');
        else if (n.root === 'matches') {
          const lit = literalSecondArg(expr, expr.indexOf('(', n.at));
          const problems = lit ? matchesProblems(lit.value) : [];
          if (problems.length) add('logic.parse', `the pattern given to matches() is not allowed: ${problems[0]}`, offset == null ? lit.at : offset, 'pattern_not_allowed');
        } else if (n.root === 'choice_label' || n.root === 'choice_text') {
          const arg = expr.slice(n.at).match(/^\w+\s*\(\s*(['"])([^'"]*)\1/);
          if (!arg || !ctx.choiceIds.has(arg[2])) add('logic.parse', `${n.root}() needs the id of a choice option in quotes`, at, 'choice_literal');
        }
        continue;
      }
      if (!ROOTS.has(n.root)) { add('logic.parse', `"${n.root}" is not something a template can read`, at, 'unknown_root'); continue; }
      if (allowed && !allowed.has(n.root)) { add('logic.parse', `"${n.root}" can't be read here`, at, 'root_not_allowed'); continue; }
      if (n.root === 'source' && !ctx.isWrapper) add('logic.parse', '"source" can only be read in a block that has a source', at, 'source_outside_wrapper');
      if (n.root === 'opt' && n.path[0] && !ctx.optionIds.has(n.path[0])) add('unknown_option', `opt.${n.path[0]}`, at);
    }
    if (syntaxAt !== Infinity) {
      if (!found.slice(before).some((f) => f.code === 'logic.parse')) {
        add('logic.parse', `the expression does not parse: ${syntaxMsg}`, base + syntaxAt, 'syntax');
      }
      return;
    }
    checkState(parseExpr(expr, { positions: true }), base, locals);
    // == or != between a multi-select choice and a string literal is never true (§4.1)
    const blanked = expr.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, (m) => m[0] + ' '.repeat(m.length - 2) + m[0]);
    const eqs = /\bopt\.([A-Za-z0-9_]+)\s*(==|!=)\s*['"]|['"]\s*(==|!=)\s*opt\.([A-Za-z0-9_]+)\b/g;
    for (let m; (m = eqs.exec(blanked));) {
      const id = m[1] ?? m[4];
      const op = m[2] ?? m[3];
      // §4.1: the lint points at the operator, whichever side the option stands on
      if (ctx.multiIds?.has(id)) add('logic.type', `opt.${id} is a list of picks, so ${op} with one value is never true; use 'value' in opt.${id}`, base + m.index + m[0].indexOf(op), 'multi_select_equals');
    }
  };

  if (kind !== 'template' && !isTransform) {
    checkExpr(src, null, new Set());
    return found;
  }

  const stack = [];
  const locals = new Set();
  for (const t of scanTags(src)) {
    if (t.unclosed) { add('logic.parse', 'a {{ tag is never closed with }}', t.at, 'unterminated_tag'); break; }
    const h = t.head;
    const at = (part) => { const k = src.indexOf(part, t.at); return k < 0 ? t.at : k; };
    let m;
    if (h === '' ) { add('logic.parse', 'an empty {{ }} tag', t.at, 'empty_tag'); continue; }
    if (h.startsWith('{')) { add('logic.parse', 'three { in a row: the first two open a tag, and the third is inside it', src.indexOf('{', t.at + 2), 'triple_brace'); continue; }
    if (isTransform) {
      if (/^[#/]/.test(h)) { add('logic.parse', `{{${h.split(/\s/)[0]}}} can't be used in a transform (only {{ value }} tags)`, t.at, 'control_in_transform'); continue; }
      if (h === 'match' && ctx.isReplace) continue;
      if (/^(char|user)$/i.test(h) && ctx.isReplace) continue;
      checkExpr(h, t.at, locals, at(h));
      continue;
    }
    if ((m = h.match(/^#if\s+([\s\S]+)$/))) { stack.push({ tag: 'if', at: t.at }); checkExpr(m[1], t.at, locals, at(m[1])); continue; }
    if ((m = h.match(/^#elif\s+([\s\S]+)$/))) { if (stack.at(-1)?.tag !== 'if') add('logic.parse', '{{#elif}} outside an {{#if}}', t.at, 'unbalanced'); checkExpr(m[1], t.at, locals, at(m[1])); continue; }
    if (h === '#else') { if (stack.at(-1)?.tag !== 'if') add('logic.parse', '{{#else}} outside an {{#if}}', t.at, 'unbalanced'); continue; }
    if (h === '/if') { if (stack.pop()?.tag !== 'if') add('logic.parse', '{{/if}} without {{#if}}', t.at, 'unbalanced'); continue; }
    if ((m = h.match(/^#each\s+([A-Za-z][A-Za-z0-9_]*)\s+in\s+([\s\S]+)$/))) {
      // MORS Logic §10: a loop name that is a root (such as `state`, a root since Preset revision 16), a reserved word
      // or `loop` is an error at the name
      const badName = ROOTS.has(m[1]) || RESERVED.has(m[1]) || m[1] === 'loop';
      if (badName) {
        add('logic.parse', `"${m[1]}" can't name a loop: it is ${ROOTS.has(m[1]) ? 'a root' : m[1] === 'loop' ? 'the name of the loop\'s own information' : 'a reserved word'}`, at(h) + h.match(/^#each\s+/)[0].length, 'loop_name');
      }
      // a name that is not a valid loop name is not bound inside the loop
      stack.push({ tag: 'each', at: t.at, name: badName ? null : m[1] }); checkExpr(m[2], t.at, locals, at(m[2])); if (!badName) locals.add(m[1]); locals.add('loop'); continue;
    }
    if (h === '/each') {
      const top = stack.pop();
      if (top?.tag !== 'each') add('logic.parse', '{{/each}} without {{#each}}', t.at, 'unbalanced');
      else if (!stack.some((s) => s.tag === 'each')) { locals.delete(top.name); locals.delete('loop'); }
      continue;
    }
    if ((m = h.match(/^#set\s+[A-Za-z][A-Za-z0-9_.]*\s*==/))) {
      add('logic.parse', '{{#set}} takes "=", not "=="', src.indexOf('==', at(h)), 'syntax');
      continue;
    }
    if ((m = h.match(/^#set\s+([A-Za-z][A-Za-z0-9_.]*)\s*(=\s*([\s\S]+))?$/))) {
      const target = m[1].split('.');
      if (target[0] === 'state') stateTarget(target, src.indexOf(m[1], t.at));
      else if (!['turn', 'chat'].includes(target[0]) || target.length < 2) add('logic.parse', `can't write "${m[1]}" (only turn.*, chat.* and state.<key>.*)`, t.at, 'bad_target');
      else if (target[0] === 'chat' && !ctx.chatVars.has(target[1])) {
        // a declaration that fails a State check is skipped: its namespace has no such variable (Preset §7.8)
        add('logic.parse', ctx.brokenChat?.has(target[1]) ? `chat.${target[1]} has a mistake in its declaration, so it counts as not declared` : `chat.${target[1]} is not declared in "variables"`, t.at, 'undeclared_chat');
      }
      if (m[3]) checkExpr(m[3], t.at, locals, at(m[3])); else stack.push({ tag: 'set', at: t.at });
      continue;
    }
    if (h === '/set') { if (stack.pop()?.tag !== 'set') add('logic.parse', '{{/set}} without {{#set}}', t.at, 'unbalanced'); continue; }
    if (/^[#/]/.test(h)) { add('logic.parse', `unknown tag {{${h.split(/\s/)[0]}}}`, t.at, 'unknown_tag'); continue; }
    if (h === 'match' && ctx.isReplace) continue;
    if (/^(char|user)$/i.test(h) && ctx.isReplace) continue;
    checkExpr(h, t.at, locals, at(h));
  }
  for (const s of stack) add('logic.parse', `{{#${s.tag}}} is never closed`, s.at, 'unbalanced');
  return found;
}
