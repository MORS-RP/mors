// SPDX-License-Identifier: Apache-2.0
// Static checks of a MORS lorebook (Lore 0.1 §3.1) and notes for creators about behaviour that differs between apps.
import { objs, isObj, walk, pointer, CONNECTION_NAMES, foreignTemplateAt, firstMacro } from './common.js';
import { compileError, portableProblems, backtrackingFeatures } from './regex.js';
import { position } from './logic.js';

const entryLabel = (e, index) => {
  if (typeof e.title === 'string' && e.title.trim()) return `entry "${e.title.trim()}"`;
  return typeof e.id === 'string' && e.id ? `entry "${e.id}"` : `entry ${index + 1}`;
};

/** Problems with a lorebook regex trigger (§6.2); empty when the pattern is allowed. */
export function loreRegexProblems(pattern, flags = '') {
  const err = compileError(pattern, flags);
  if (err) return [err];
  return [...backtrackingFeatures(pattern).map((f) => `uses ${f}, which lorebook patterns can't`), ...portableProblems(pattern)];
}

export function loreFindings(doc) {
  const out = [];
  const add = (code, where, detail, extra = {}) => out.push({ code, where, detail, ...extra });
  const entries = objs(doc.entries);
  const inv = (check) => ({ spec: 'lore.invalid', check });

  // duplicate ids, parents
  const ids = new Map();
  for (const { item: e, index } of entries) {
    if (typeof e.id !== 'string') continue;
    if (ids.has(e.id)) add('duplicate_id', entryLabel(e, index), `entry ${ids.get(e.id) + 1} has the same id`, inv('duplicate_id'));
    else ids.set(e.id, index);
  }
  const parentOf = new Map(entries.map(({ item }) => [item.id, item.parent]));
  for (const { item: e, index } of entries) {
    if (e.parent !== undefined && !ids.has(e.parent)) add('unknown_parent', `${entryLabel(e, index)} › parent`, `no entry has the id "${e.parent}"`, inv('unknown_parent'));
  }
  const cyclic = new Set();
  for (const start of parentOf.keys()) {
    const seen = new Set();
    let p = parentOf.get(start);
    while (p !== undefined && parentOf.has(p) && !seen.has(p)) {
      if (p === start) { cyclic.add(start); break; }
      seen.add(p);
      p = parentOf.get(p);
    }
  }
  if (cyclic.size) add('parent_cycle', 'entries', `these entries are their own ancestors: ${[...cyclic].map((x) => `"${x}"`).join(', ')}`, inv('parent_cycle'));

  // per entry
  const groups = new Map();
  let usesNamed = false;
  let recursionZero = doc.scan?.max_recursion === 0;
  for (const { item: e, index } of entries) {
    const at = entryLabel(e, index);
    const a = isObj(e.activation) ? e.activation : {};
    objs(a.triggers).forEach(({ item: t, index: ti }) => {
      if (t.type !== 'regex' || typeof t.pattern !== 'string') return;
      for (const problem of loreRegexProblems(t.pattern, t.flags)) add('regex_pattern', `${at} › trigger ${ti + 1}`, problem, inv('regex_pattern'));
    });
    if (isObj(a.window) && typeof a.window.min_messages === 'number' && typeof a.window.max_messages === 'number' && a.window.min_messages > a.window.max_messages) {
      add('window_range', `${at} › window`, `min_messages (${a.window.min_messages}) is larger than max_messages (${a.window.max_messages})`, inv('window_range'));
    }
    if (isObj(a.group)) {
      for (const name of Array.isArray(a.group.names) ? a.group.names : []) {
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push({ e, index, weight: typeof a.group.weight === 'number' ? a.group.weight : 100 });
      }
      if (typeof a.probability === 'number' && a.probability < 1) {
        add('probability_in_group', at, `chance ${Math.round(a.probability * 100)}% in group ${(a.group.names ?? []).map((n) => `"${n}"`).join(', ')}`);
      }
    }
    if (a.mode === 'triggered' && !(Array.isArray(a.triggers) && a.triggers.length) && !a.retrieval) {
      add('never_fires', at, 'the entry waits for a trigger, but has no keys, patterns or tags');
    }
    if (isObj(a.scan) && a.scan.max_recursion === 0) recursionZero = true;
    if (e.placement?.slot === 'named') usesNamed = true;
    if (typeof e.content === 'string') {
      const macro = firstMacro(e.content);
      if (macro) add('macro_in_content', `${at} › content`, `${macro.text} will reach the model as written`, { pos: position(e.content, macro.at) });
    }
  }
  for (const [name, members] of groups) {
    if (members.length && members.every((m) => m.weight === 0)) add('zero_weights', `group "${name}"`, `all ${members.length} members have weight 0`, inv('zero_weights'));
  }
  const budget = doc.scan?.budget;
  if (isObj(budget) && budget.tokens !== undefined && budget.context_fraction !== undefined) {
    add('budget_units', 'scan › budget', 'both "tokens" and "context_fraction" are set', inv('budget_units'));
  }

  // notes for creators
  const scan = isObj(doc.scan) ? doc.scan : {};
  const missing = [];
  if (scan.depth === undefined) missing.push('scan depth (MORS default: the last 2 messages)');
  if (scan.whole_words === undefined) missing.push('whole-word matching (MORS default: on)');
  if (missing.length && entries.some(({ item }) => item.activation?.mode === 'triggered')) add('explicit_scan', 'scan', `not set: ${missing.join('; ')}`);
  if (recursionZero) add('recursion_zero', 'scan › max_recursion', 'recursion is off here');
  if (usesNamed) add('named_outlet', 'entries', 'some entries go to named outlets');

  // foreign templates and connection data
  walk(doc, (parts, key, value) => {
    if (typeof key === 'string' && CONNECTION_NAMES.has(key)) {
      add('connection_field', parts.join(' › '), `the field "${key}" is reserved for connection settings`, { ...inv('connection_field'), path: pointer(parts) });
    }
    if (typeof value === 'string' && !parts.some((p) => p === 'extensions' || p === 'pattern')) {
      const i = foreignTemplateAt(value);
      if (i >= 0) {
        const [first, idx] = parts;
        const where = first === 'entries' && typeof idx === 'number' && isObj(doc.entries[idx])
          ? [entryLabel(doc.entries[idx], idx), ...parts.slice(2)].join(' › ') : parts.join(' › ');
        add('foreign_template', where, 'contains <% … %>', { spec: 'foreign_template', pos: position(value, i), path: pointer(parts) });
      }
    }
  });
  return out;
}
