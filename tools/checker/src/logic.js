// SPDX-License-Identifier: Apache-2.0
// Light checks of MORS Logic templates (MORS Logic; Preset §7, its host): balanced tags, roots, functions, write targets,
// option names.
// Not a full parser: it finds the mistakes creators make most often and points at them.
import { compileError, portableProblems, backtrackingFeatures, countProblems } from './regex.js';
import { parseExpr } from './expr.js';

export const ROOTS = new Set(['opt', 'turn', 'chat', 'global', 'char', 'user', 'card', 'persona', 'gen', 'model',
  'history', 'time', 'group', 'source']);
export const FUNCS = new Set(['len', 'has', 'default', 'lower', 'upper', 'trim', 'contains', 'starts_with', 'ends_with',
  'replace', 'matches', 'split', 'join', 'number', 'text', 'round', 'min', 'max', 'abs', 'push', 'remove', 'slice', 'keys',
  'get', 'choice_label', 'choice_text', 'random', 'weighted', 'randint', 'roll', 'pick']);
const RANDOM = new Set(['random', 'weighted', 'randint', 'roll', 'pick']);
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
 * @param {{kind: string, where: string, ctx: object}} o
 * @returns {Array<{code: string, check?: string, where: string, detail: string, pos?: object}>}
 */
export function checkLogic(src, { kind, where, ctx }) {
  const found = [];
  const add = (code, detail, offset, check) => found.push({ code, check, where, detail, pos: offset == null ? undefined : position(src, offset) });
  const allowed = {
    template: null, // every root
    when: new Set([...ROOTS].filter((r) => r !== 'turn' && r !== 'source')),
    'option-when': new Set(['opt']),
    'capture-when': new Set(['opt', 'chat']),
    'transform-template': new Set(['opt', 'chat', 'global', 'char', 'user']),
  }[kind];
  const isCondition = kind !== 'template';
  const isTransform = kind === 'transform-template';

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
      stack.push({ tag: 'each', at: t.at, name: m[1] }); checkExpr(m[2], t.at, locals, at(m[2])); locals.add(m[1]); locals.add('loop'); continue;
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
      if (!['turn', 'chat'].includes(target[0]) || target.length < 2) add('logic.parse', `can't write "${m[1]}" (only turn.* and chat.*)`, t.at, 'bad_target');
      else if (target[0] === 'chat' && !ctx.chatVars.has(target[1])) add('logic.parse', `chat.${target[1]} is not declared in "variables"`, t.at, 'undeclared_chat');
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
