// SPDX-License-Identifier: Apache-2.0
// Regex checks: syntax under the `u` flag, the portable profile (MORS Logic §7), and the linear-time subset used by
// lorebook regex triggers and Preset matches() (no lookaround, no backreferences).

const BROAD_ESCAPES = new Set(['\\s', '\\S', '\\w', '\\W', '\\d', '\\D']);
const BROAD_SETS = /^\[(\\[sSwWdD]\\[sSwWdD]|\\p\{[^}]+\}\\P\{[^}]+\}|\\P\{[^}]+\}\\p\{[^}]+\})\]$/;

function isBroadAtom(atom) {
  if (atom === '.' || atom === '[^]' || BROAD_ESCAPES.has(atom)) return true;
  const m = atom.match(BROAD_SETS);
  if (!m) return false;
  const inner = m[1];
  if (inner.startsWith('\\p') || inner.startsWith('\\P')) {
    const names = [...inner.matchAll(/\\[pP]\{([^}]+)\}/g)].map((x) => x[1]);
    return names[0] === names[1];
  }
  return inner[1].toLowerCase() === inner[3].toLowerCase() && inner[1] !== inner[3];
}

/** Does the pattern compile as ECMAScript with these flags? Returns an error message or null. */
export function compileError(pattern, flags = '') {
  try {
    new RegExp(pattern, flags.includes('u') ? flags : flags + 'u');
    return null;
  } catch (e) {
    return String(e.message || e);
  }
}

const COMMENT_TAG = /\{\{~?\s*\/\/[\s\S]*?\}\}/g;
/** The pattern with each comment tag removed and each other tag as one literal character (Preset §10.4). */
const withTagsReplaced = (source) => source.replace(COMMENT_TAG, '').replace(/\{\{[\s\S]*?\}\}/g, 'x');

/** Problems with the portable profile (empty list = portable). Output tags count as one literal character. */
export function portableProblems(source) {
  const p = withTagsReplaced(source);
  const problems = [];
  if (p.length > 1000) problems.push(`it is ${p.length} characters long (at most 1000)`);
  if (/\(\?[ims-]+:/.test(p)) problems.push('it uses modifier groups, newer than ES2018');

  const groups = [{ unbounded: false }];
  const tokens = []; // {type: 'atom'|'open'|'close'|'alt'|'zero', broad, unbounded}
  let i = 0;
  const readQuant = (at) => {
    const m = p.slice(at).match(/^(\*|\+|\?|\{(\d+)(,(\d*))?\})\??/);
    if (!m) return null;
    const tok = m[1];
    let max = 1;
    let unbounded = false;
    if (tok === '*' || tok === '+') { unbounded = true; max = Infinity; }
    else if (tok === '?') max = 1;
    else {
      const a = Number(m[2]);
      if (m[3] === undefined) max = a;
      else if (m[4] === '') { unbounded = true; max = Infinity; }
      else max = Number(m[4]);
      for (const n of [m[2], m[4]].filter((x) => x)) if (Number(n) > 1000000) problems.push(`a repeat count of ${n} (at most 1,000,000)`);
    }
    return { len: m[0].length, unbounded, max };
  };
  while (i < p.length) {
    const c = p[i];
    let atom = null;
    if (c === '\\') {
      const m = p.slice(i).match(/^\\([pPu]\{[^}]*\}|k<[^>]+>|c[A-Za-z]|x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|.)/);
      atom = m[0]; i += atom.length;
      if (atom === '\\b' || atom === '\\B') { tokens.push({ type: 'zero' }); continue; }
    } else if (c === '[') {
      let j = i + 1;
      if (p[j] === '^') j++;
      if (p[j] === ']') j++;
      while (j < p.length && p[j] !== ']') j += p[j] === '\\' ? 2 : 1;
      atom = p.slice(i, j + 1); i = j + 1;
    } else if (c === '(') {
      const m = p.slice(i).match(/^\((\?(:|=|!|<=|<!|<[A-Za-z_][\w]*>))?/);
      const zero = ['=', '!', '<=', '<!'].includes(m[2]);
      groups.push({ unbounded: false, zero, atoms: [], start: tokens.length });
      tokens.push({ type: 'open' });
      i += m[0].length;
      continue;
    } else if (c === ')') {
      const g = groups.pop() || { unbounded: false, atoms: [] };
      i++;
      const q = readQuant(i);
      let broadGroup = false;
      // the group's only content is one broad atom with no quantifier of its own; a group around such a group is the
      // same ((.) and ((.)) alike), but (.{2}) has quantified content and is not (MORS Logic §7 rule 3)
      const only = g.atoms?.length === 1 && !g.atoms[0].quantified ? g.atoms[0].atom : null;
      if (q) {
        if (g.unbounded && q.max > 1) problems.push('it repeats a group that already contains open-ended repetition (nested repetition)');
        if (q.unbounded) groups[groups.length - 1].unbounded = true;
        // (.)* or (?:[\s\S])+ : a group whose only content is one broad atom counts as a broad wildcard (MORS Logic §7 rule 3)
        broadGroup = q.unbounded && only !== null && isBroadAtom(only);
        i += q.len;
      }
      if (groups.length > 1 && !g.zero) groups[groups.length - 1].atoms.push(q ? { atom: '(group)', quantified: true } : only !== null ? { atom: only, quantified: false } : { atom: '(group)', quantified: false }, ...(g.atoms?.length > 1 ? [{ atom: '(group)', quantified: false }] : []));
      if (g.unbounded) groups[groups.length - 1].unbounded = true;
      if (broadGroup) {
        tokens.splice(g.start, tokens.length - g.start);
        tokens.push({ type: 'atom', broad: true });
      } else tokens.push({ type: g.zero ? 'zero' : 'close' });
      continue;
    } else if (c === '|') {
      tokens.push({ type: 'alt' }); i++; continue;
    } else if (c === '^' || c === '$') {
      tokens.push({ type: 'zero' }); i++; continue;
    } else {
      atom = c; i++;
    }
    const q = readQuant(i);
    if (groups.length > 1) groups[groups.length - 1].atoms.push({ atom, quantified: Boolean(q) });
    let broad = false;
    if (q) {
      i += q.len;
      if (q.unbounded) groups[groups.length - 1].unbounded = true;
      broad = q.unbounded && isBroadAtom(atom);
    }
    tokens.push({ type: 'atom', broad });
  }
  // broad wildcards: count, and adjacency (only group delimiters between them)
  let broadCount = 0;
  let prevBroad = false;
  for (const t of tokens) {
    if (t.type === 'atom') {
      if (t.broad) {
        broadCount++;
        if (prevBroad) problems.push('two broad wildcards (like .* or \\s*) stand next to each other');
        prevBroad = true;
      } else prevBroad = false;
    } else if (t.type === 'alt' || t.type === 'zero') prevBroad = false;
  }
  if (broadCount > 2) problems.push(`it has ${broadCount} broad wildcards like .* (at most 2)`);
  return [...new Set(problems)];
}

/**
 * Offsets of the tags in a transform's `find` that stand where an atom may not (§10.3): inside a character class, a
 * group name, a \k<…> name, quantifier braces or an escape (read with the u flag's syntax: \x, \c and \u need
 * their characters). Comment tags count like any other tag.
 */
export function misplacedTags(source) {
  const out = [];
  const tagEnd = (k) => { const e = source.indexOf('}}', k + 2); return e < 0 ? source.length : e + 2; };
  // scan up to `close`, reporting every tag on the way; returns the offset after `close`
  const scanTo = (j, close) => {
    while (j < source.length && source[j] !== close) {
      if (source.startsWith('{{', j)) { out.push(j); j = tagEnd(j); continue; }
      j++;
    }
    return j + 1;
  };
  let i = 0;
  let inClass = false;
  while (i < source.length) {
    if (source.startsWith('{{', i)) { if (inClass) out.push(i); i = tagEnd(i); continue; }
    const c = source[i];
    if (c === '\\') {
      const m = /^(x|u\{|u|c|[pP]\{|k<)/.exec(source.slice(i + 1));
      if (!m) { i += 2; continue; }
      let j = i + 1 + m[0].length;
      const need = { x: 2, u: 4, c: 1 }[m[1]];
      if (need) {
        for (let got = 0; got < need && j < source.length; got++) {
          if (source.startsWith('{{', j)) { out.push(j); j = tagEnd(j); break; }
          j++;
        }
        i = j;
      } else i = scanTo(j, m[1] === 'k<' ? '>' : '}');
      continue;
    }
    if (inClass) { if (c === ']') inClass = false; i++; continue; }
    if (c === '[') { inClass = true; i++; if (source[i] === '^') i++; if (source[i] === ']') i++; continue; }
    // a group opener or name, from "(?" to its ":", "=", "!" or ">"
    if (source.startsWith('(?', i)) {
      let j = i + 2;
      while (j < source.length && !':=!>'.includes(source[j])) {
        if (source.startsWith('{{', j)) { out.push(j); j = tagEnd(j); continue; }
        j++;
      }
      i = j + 1;
      continue;
    }
    // braces: after an unescaped "{" that does not start a tag, up to the "}" that closes it (u-flag syntax)
    if (c === '{') { i = scanTo(i + 1, '}'); continue; }
    i++;
  }
  return out;
}

/**
 * Counted repeats a linear-time matcher accepts (MORS Logic §7 matches(), inherited by Lore §6.2): no braced count above
 * 1,000, and along any chain of nested braced quantifiers a product of counts of at most 1,000. The count of {n} and
 * {n,} is n, of {m,n} it is n; a count of 0 counts as 1. `*`, `+` and `?` don't count.
 */
export function countProblems(source) {
  const p = withTagsReplaced(source);
  const problems = [];
  const frames = [{ inner: 1 }];
  const quant = (at) => {
    const m = p.slice(at).match(/^\{(\d+)(,(\d*))?\}\??/);
    if (!m) return { len: 0, count: 1 };
    const n = m[3] === undefined || m[3] === '' ? Number(m[1]) : Number(m[3]);
    for (const x of [m[1], m[3]].filter((v) => v)) if (Number(x) > 1000) problems.push(`a repeat count of ${x} (at most 1,000 here)`);
    return { len: m[0].length, count: Math.max(n, 1) };
  };
  let i = 0;
  while (i < p.length) {
    const c = p[i];
    if (c === '\\') {
      const m = p.slice(i).match(/^\\([pPu]\{[^}]*\}|k<[^>]+>|c[A-Za-z]|x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|.)/);
      i += m[0].length;
    } else if (c === '[') {
      let j = i + 1;
      if (p[j] === '^') j++;
      if (p[j] === ']') j++;
      while (j < p.length && p[j] !== ']') j += p[j] === '\\' ? 2 : 1;
      i = j + 1;
    } else if (c === '(') {
      frames.push({ inner: 1 });
      i += (p.slice(i).match(/^\((\?(:|=|!|<=|<!|<[A-Za-z_][\w]*>))?/))[0].length;
      continue;
    } else if (c === ')') {
      const g = frames.length > 1 ? frames.pop() : { inner: 1 };
      const q = quant(i + 1);
      const top = frames[frames.length - 1];
      top.inner = Math.max(top.inner, g.inner * q.count);
      i += 1 + q.len;
      continue;
    } else i++;
    const q = quant(i);
    if (q.len) { const top = frames[frames.length - 1]; top.inner = Math.max(top.inner, q.count); i += q.len; }
  }
  const product = Math.max(...frames.map((f) => f.inner));
  if (product > 1000 && !problems.length) problems.push(`nested repeat counts multiply to ${product} (at most 1,000)`);
  return [...new Set(problems)];
}

/** Features that rule out linear-time matching (lorebook regex triggers, captures, matches()). */
export function backtrackingFeatures(source) {
  const found = [];
  if (/\(\?(=|!|<=|<!)/.test(source)) found.push('lookahead or lookbehind');
  if (/\\[1-9]|\\k</.test(source)) found.push('backreferences');
  return found;
}
