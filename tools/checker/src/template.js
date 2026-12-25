// SPDX-License-Identifier: Apache-2.0
// MORS Logic templates (MORS Logic §2): parsing with the whitespace rules, and rendering.
// Rendering is pluggable: the caller decides what an output tag prints and what a condition is, so the same code
// can render a template fully or "bake" it for another app (convert/to-sillytavern.js).
import { parseExpr } from './expr.js';

const SILENT = new Set(['if', 'elif', 'else', 'endif', 'each', 'endeach', 'set', 'setblock', 'endset', 'comment']);

/** Split a template into text and tag tokens (strings inside tags may hold "}}"). */
function tokenize(src) {
  const out = [];
  let i = 0;
  let text = '';
  const flush = () => { if (text) { out.push({ type: 'text', value: text }); text = ''; } };
  while (i < src.length) {
    const j = src.indexOf('{{', i);
    if (j < 0) { text += src.slice(i); break; }
    text += src.slice(i, j);
    // comments end at the first "}}"
    const head = src.slice(j + 2).match(/^(~?)\s*\/\//);
    if (head) {
      const k = src.indexOf('}}', j + 2);
      if (k < 0) throw new SyntaxError('a comment is never closed');
      flush();
      const inner = src.slice(j + 2, k);
      out.push({ type: 'tag', kind: 'comment', ltrim: inner.startsWith('~'), rtrim: inner.endsWith('~'), raw: src.slice(j, k + 2) });
      i = k + 2;
      continue;
    }
    if (/^\{\{~?\s*#raw\s*~?\}\}/.test(src.slice(j))) {
      const open = src.slice(j).match(/^\{\{~?\s*#raw\s*~?\}\}/)[0];
      const k = src.indexOf('{{/raw}}', j + open.length);
      if (k < 0) throw new SyntaxError('{{#raw}} is never closed');
      flush();
      out.push({ type: 'raw', value: src.slice(j + open.length, k) });
      i = k + '{{/raw}}'.length;
      continue;
    }
    let k = j + 2;
    let q = null;
    for (; k < src.length; k++) {
      const c = src[k];
      if (q) { if (c === '\\') { k++; continue; } if (c === q) q = null; } else if (c === '"' || c === "'") q = c;
      else if (src.startsWith('}}', k)) break;
    }
    if (k >= src.length) throw new SyntaxError('a {{ tag is never closed');
    flush();
    let body = src.slice(j + 2, k);
    const ltrim = body.startsWith('~');
    const rtrim = body.endsWith('~');
    if (ltrim) body = body.slice(1);
    if (rtrim) body = body.slice(0, -1);
    out.push({ ...classify(body.trim()), ltrim, rtrim, raw: src.slice(j, k + 2) });
    i = k + 2;
  }
  flush();
  return out;
}

function classify(h) {
  let m;
  if ((m = h.match(/^#if\s+([\s\S]+)$/))) return { type: 'tag', kind: 'if', expr: parseExpr(m[1]), src: m[1] };
  if ((m = h.match(/^#elif\s+([\s\S]+)$/))) return { type: 'tag', kind: 'elif', expr: parseExpr(m[1]), src: m[1] };
  if (h === '#else') return { type: 'tag', kind: 'else' };
  if (h === '/if') return { type: 'tag', kind: 'endif' };
  if ((m = h.match(/^#each\s+([A-Za-z][A-Za-z0-9_]*)\s+in\s+([\s\S]+)$/))) return { type: 'tag', kind: 'each', name: m[1], expr: parseExpr(m[2]), src: m[2] };
  if (h === '/each') return { type: 'tag', kind: 'endeach' };
  if ((m = h.match(/^#set\s+([A-Za-z][A-Za-z0-9_.]*)\s*=\s*([\s\S]+)$/))) return { type: 'tag', kind: 'set', target: m[1], expr: parseExpr(m[2]), src: m[2] };
  if ((m = h.match(/^#set\s+([A-Za-z][A-Za-z0-9_.]*)$/))) return { type: 'tag', kind: 'setblock', target: m[1] };
  if (h === '/set') return { type: 'tag', kind: 'endset' };
  if (/^[#/]/.test(h) || h === '') throw new SyntaxError(`unexpected tag {{${h}}}`);
  return { type: 'tag', kind: 'output', expr: parseExpr(h), src: h };
}

/** MORS Logic §2 whitespace: the standalone-line rule, then "~" trimming. */
function applyWhitespace(tokens) {
  // split text at line breaks so that lines can be examined
  const toks = [];
  for (const t of tokens) {
    if (t.type !== 'text') { toks.push(t); continue; }
    const parts = t.value.split(/(\r\n|\r|\n)/);
    for (let k = 0; k < parts.length; k++) {
      if (k % 2 === 1) toks.push({ type: 'text', value: parts[k], eol: true });
      else if (parts[k]) toks.push({ type: 'text', value: parts[k] });
    }
  }
  // standalone lines: only whitespace and silent tags; removed with their line break
  let start = 0;
  for (let k = 0; k <= toks.length; k++) {
    if (k < toks.length && !toks[k].eol) continue;
    const end = k < toks.length ? k : toks.length - 1; // inclusive, the line break when present
    const line = toks.slice(start, end + 1);
    const tags = line.filter((t) => t.type === 'tag');
    const ok = tags.length > 0 && tags.every((t) => SILENT.has(t.kind)) && line.every((t) => t.type !== 'raw')
      && line.filter((t) => t.type === 'text' && !t.eol).every((t) => /^[\s ﻿]*$/.test(t.value));
    if (ok) for (const t of line) if (t.type === 'text') t.value = '';
    start = k + 1;
  }
  // "~": trim whitespace (line breaks included) up to the next non-whitespace character or tag
  toks.forEach((t, k) => {
    if (t.type !== 'tag') return;
    if (t.ltrim) for (let j = k - 1; j >= 0 && toks[j].type === 'text'; j--) { toks[j].value = toks[j].value.replace(/\s+$/, ''); if (toks[j].value) break; }
    if (t.rtrim) for (let j = k + 1; j < toks.length && toks[j].type === 'text'; j++) { toks[j].value = toks[j].value.replace(/^\s+/, ''); if (toks[j].value) break; }
  });
  return toks.filter((t) => t.type !== 'text' || t.value !== '');
}

/** Parse into a tree: text, raw, output, comment, if{branches, otherwise}, each, set, setblock{body}. */
export function parseTemplate(src) {
  const toks = applyWhitespace(tokenize(src));
  let k = 0;
  const block = (stops) => {
    const nodes = [];
    while (k < toks.length) {
      const t = toks[k];
      if (t.type === 'tag' && stops.includes(t.kind)) return nodes;
      k++;
      if (t.type === 'text' || t.type === 'raw') nodes.push({ type: t.type, value: t.value });
      else if (t.kind === 'comment') continue;
      else if (t.kind === 'output') nodes.push({ type: 'output', expr: t.expr, src: t.src });
      else if (t.kind === 'set') nodes.push({ type: 'set', target: t.target, expr: t.expr, src: t.src });
      else if (t.kind === 'setblock') {
        const body = block(['endset']);
        if (toks[k]?.kind !== 'endset') throw new SyntaxError('{{#set}} is never closed');
        k++;
        nodes.push({ type: 'setblock', target: t.target, body });
      } else if (t.kind === 'if') {
        const branches = [{ expr: t.expr, src: t.src, body: block(['elif', 'else', 'endif']) }];
        let otherwise = null;
        while (k < toks.length && toks[k].kind === 'elif') {
          const e = toks[k++];
          branches.push({ expr: e.expr, src: e.src, body: block(['elif', 'else', 'endif']) });
        }
        if (toks[k]?.kind === 'else') { k++; otherwise = block(['endif']); }
        if (toks[k]?.kind !== 'endif') throw new SyntaxError('{{#if}} is never closed');
        k++;
        nodes.push({ type: 'if', branches, otherwise });
      } else if (t.kind === 'each') {
        const body = block(['endeach']);
        if (toks[k]?.kind !== 'endeach') throw new SyntaxError('{{#each}} is never closed');
        k++;
        nodes.push({ type: 'each', name: t.name, expr: t.expr, src: t.src, body });
      } else throw new SyntaxError(`unexpected {{${t.kind}}}`);
    }
    return nodes;
  };
  const tree = block([]);
  if (k < toks.length) throw new SyntaxError(`unexpected {{${toks[k].kind}}}`);
  return tree;
}

/**
 * Render a parsed template. `hooks`:
 *   output(node, scope) -> string        what an output tag prints
 *   condition(node, scope) -> boolean     whether an #if branch is taken (or another value, see symbolic)
 *   iterate(node, scope) -> array|null    the items of an #each (null: skip it)
 *   assign(target, value, scope)          a #set (value already computed by hooks.value or the block body)
 *   value(node, scope) -> any             the value of a #set expression
 *   write(node, scope, body?) -> string?  optional: text that performs a #set in the host instead of assigning
 *   symbolic(cond, then, else, scope)     optional: text for a condition the host decides at run time
 * `scope` carries loop variables.
 */
export function render(tree, hooks, scope = {}) {
  let out = '';
  for (const n of tree) {
    switch (n.type) {
      case 'text': case 'raw': out += n.value; break;
      case 'output': out += hooks.output(n, scope); break;
      case 'set':
      case 'setblock': {
        // hooks.write may turn a write into text for the host (and returns that text); otherwise it is assigned
        const body = n.type === 'setblock' ? render(n.body, hooks, scope).trim() : undefined;
        const r = hooks.write ? hooks.write(n, scope, body) : undefined;
        if (typeof r === 'string') out += r;
        else hooks.assign(n.target, n.type === 'set' ? hooks.value(n, scope) : body, scope);
        break;
      }
      case 'if': {
        // hooks.condition returns true, false, or (for a host that decides at run time) any other value, which
        // hooks.symbolic(value, renderThen, renderElse) turns into text
        const branch = (k) => {
          if (k >= n.branches.length) return n.otherwise ? render(n.otherwise, hooks, scope) : '';
          const b = n.branches[k];
          const c = hooks.condition(b, scope);
          if (c === true) return render(b.body, hooks, scope);
          if (c === false || c == null || !hooks.symbolic) return branch(k + 1);
          return hooks.symbolic(c, () => render(b.body, hooks, scope), () => branch(k + 1), scope);
        };
        out += branch(0);
        break;
      }
      case 'each': {
        const items = hooks.iterate(n, scope);
        if (!items) break;
        items.forEach((item, index) => {
          out += render(n.body, hooks, { ...scope, [n.name]: item, loop: { index, first: index === 0, last: index === items.length - 1, length: items.length } });
        });
        break;
      }
      default: break;
    }
  }
  return out;
}
