// SPDX-License-Identifier: Apache-2.0
// Regex checks: syntax under the `u` flag, the portable profile (Preset §10.4), and the linear-time subset used by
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

/** Problems with the portable profile (empty list = portable). Tags {{ … }} count as one literal character. */
export function portableProblems(source) {
  const p = source.replace(/\{\{[\s\S]*?\}\}/g, 'x');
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
      if (q) {
        if (g.unbounded && q.max > 1) problems.push('it repeats a group that already contains open-ended repetition (nested repetition)');
        if (q.unbounded) groups[groups.length - 1].unbounded = true;
        // (.)* or (?:[\s\S])+ : a group whose only content is one broad atom counts as a broad wildcard (§10.4 rule 3)
        broadGroup = q.unbounded && g.atoms?.length === 1 && isBroadAtom(g.atoms[0]);
        i += q.len;
      }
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
    if (groups.length > 1) groups[groups.length - 1].atoms.push(atom);
    const q = readQuant(i);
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

/** Features that rule out linear-time matching (lorebook regex triggers, captures, matches()). */
export function backtrackingFeatures(source) {
  const found = [];
  if (/\(\?(=|!|<=|<!)/.test(source)) found.push('lookahead or lookbehind');
  if (/\\[1-9]|\\k</.test(source)) found.push('backreferences');
  return found;
}
