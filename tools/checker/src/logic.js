// SPDX-License-Identifier: Apache-2.0
// Light checks of MORS Logic templates (Preset §7): balanced tags, roots, functions, write targets, option names.
// Not a full parser: it finds the mistakes creators make most often and points at them.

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
    if (src.startsWith('{{//', j) || src.startsWith('{{~//', j)) {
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

  const checkExpr = (expr, offset, locals) => {
    for (const n of namesIn(expr)) {
      // a condition points at the name itself; a tag at its opening braces
      const at = offset == null ? n.at : offset;
      if (RESERVED.has(n.root) || locals.has(n.root)) continue;
      if (n.call) {
        if (!FUNCS.has(n.root)) add('logic.parse', `unknown function "${n.root}()"`, at, 'unknown_function');
        else if (isCondition && RANDOM.has(n.root)) add('logic.parse', `"${n.root}()" is not allowed in a condition`, at, 'random_in_condition');
        else if (n.root === 'choice_label' || n.root === 'choice_text') {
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
    let m;
    if (h === '' ) { add('logic.parse', 'an empty {{ }} tag', t.at, 'empty_tag'); continue; }
    if (isTransform) {
      if (/^[#/]/.test(h)) { add('logic.parse', `{{${h.split(/\s/)[0]}}} can't be used in a transform (only {{ value }} tags)`, t.at, 'control_in_transform'); continue; }
      if (h === 'match' && ctx.isReplace) continue;
      if (/^(char|user)$/i.test(h) && ctx.isReplace) continue;
      checkExpr(h, t.at, locals);
      continue;
    }
    if ((m = h.match(/^#if\s+([\s\S]+)$/))) { stack.push({ tag: 'if', at: t.at }); checkExpr(m[1], t.at, locals); continue; }
    if ((m = h.match(/^#elif\s+([\s\S]+)$/))) { if (stack.at(-1)?.tag !== 'if') add('logic.parse', '{{#elif}} outside an {{#if}}', t.at, 'unbalanced'); checkExpr(m[1], t.at, locals); continue; }
    if (h === '#else') { if (stack.at(-1)?.tag !== 'if') add('logic.parse', '{{#else}} outside an {{#if}}', t.at, 'unbalanced'); continue; }
    if (h === '/if') { if (stack.pop()?.tag !== 'if') add('logic.parse', '{{/if}} without {{#if}}', t.at, 'unbalanced'); continue; }
    if ((m = h.match(/^#each\s+([A-Za-z][A-Za-z0-9_]*)\s+in\s+([\s\S]+)$/))) {
      stack.push({ tag: 'each', at: t.at, name: m[1] }); checkExpr(m[2], t.at, locals); locals.add(m[1]); locals.add('loop'); continue;
    }
    if (h === '/each') {
      const top = stack.pop();
      if (top?.tag !== 'each') add('logic.parse', '{{/each}} without {{#each}}', t.at, 'unbalanced');
      else if (!stack.some((s) => s.tag === 'each')) { locals.delete(top.name); locals.delete('loop'); }
      continue;
    }
    if ((m = h.match(/^#set\s+([A-Za-z][A-Za-z0-9_.]*)\s*(=\s*([\s\S]+))?$/))) {
      const target = m[1].split('.');
      if (!['turn', 'chat'].includes(target[0]) || target.length < 2) add('logic.parse', `can't write "${m[1]}" (only turn.* and chat.*)`, t.at, 'bad_target');
      else if (target[0] === 'chat' && !ctx.chatVars.has(target[1])) add('logic.parse', `chat.${target[1]} is not declared in "variables"`, t.at, 'undeclared_chat');
      if (m[3]) checkExpr(m[3], t.at, locals); else stack.push({ tag: 'set', at: t.at });
      continue;
    }
    if (h === '/set') { if (stack.pop()?.tag !== 'set') add('logic.parse', '{{/set}} without {{#set}}', t.at, 'unbalanced'); continue; }
    if (/^[#/]/.test(h)) { add('logic.parse', `unknown tag {{${h.split(/\s/)[0]}}}`, t.at, 'unknown_tag'); continue; }
    if (h === 'match' && ctx.isReplace) continue;
    if (/^(char|user)$/i.test(h) && ctx.isReplace) continue;
    checkExpr(h, t.at, locals);
  }
  for (const s of stack) add('logic.parse', `{{#${s.tag}}} is never closed`, s.at, 'unbalanced');
  return found;
}
