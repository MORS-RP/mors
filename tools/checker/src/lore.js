// SPDX-License-Identifier: Apache-2.0
// Static checks of a MORS lorebook (Lore 0.1 §3.1) and notes for creators about behaviour that differs between apps.
import { objs, isObj, walk, pointer, CONNECTION_NAMES, foreignTemplateAt, firstMacro } from './common.js';
import { compileError, portableProblems, backtrackingFeatures, countProblems } from './regex.js';
import { position } from './logic.js';

const entryLabel = (e, index) => {
  if (typeof e.title === 'string' && e.title.trim()) return `entry "${e.title.trim()}"`;
  return typeof e.id === 'string' && e.id ? `entry "${e.id}"` : `entry ${index + 1}`;
};

/** Problems with a lorebook regex trigger (§6.2); empty when the pattern is allowed. */
export function loreRegexProblems(pattern, flags = '') {
  if (typeof flags === 'string' && new Set(flags).size !== flags.length) return ['it repeats a flag'];
  const err = compileError(pattern, flags);
  if (err) return [err];
  return [...backtrackingFeatures(pattern).map((f) => `uses ${f}, which lorebook patterns can't`), ...portableProblems(pattern),
    ...countProblems(pattern)];
}

/**
 * @param {object} doc a MORS lorebook
 * @param {{schemaInvalid?: Set<number>}} [opts] entries the schema already found invalid (by index)
 */
export function loreFindings(doc, { schemaInvalid = new Set() } = {}) {
  const out = [];
  const add = (code, where, detail, extra = {}) => out.push({ code, where, detail, ...extra });
  const entries = objs(doc.entries);
  const inv = (check) => ({ spec: 'lore.invalid', check });
  const lint = (check) => ({ spec: 'lore.lint', check });

  // duplicate ids: every entry that shares the id is invalid, one finding each (§3.1)
  const ids = new Map();
  const byId = new Map();
  for (const { item: e, index } of entries) {
    if (typeof e.id !== 'string') continue;
    if (!byId.has(e.id)) byId.set(e.id, []);
    byId.get(e.id).push(index);
    if (!ids.has(e.id)) ids.set(e.id, index);
  }
  for (const { item: e, index } of entries) {
    const same = typeof e.id === 'string' ? byId.get(e.id).filter((i) => i !== index) : [];
    if (same.length) add('duplicate_id', entryLabel(e, index), `${same.map((i) => `entry ${i + 1}`).join(', ')} ${same.length === 1 ? 'has' : 'have'} the same id`, inv('duplicate_id'));
  }
  const parentOf = new Map(entries.map(({ item }) => [item.id, item.parent]));
  for (const { item: e, index } of entries) {
    if (e.parent !== undefined && !ids.has(e.parent)) add('unknown_parent', `${entryLabel(e, index)} › parent`, `no entry has the id "${e.parent}"`, lint('unknown_parent'));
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
  for (const { item: e, index } of entries) {
    if (cyclic.has(e.id)) add('parent_cycle', `${entryLabel(e, index)} › parent`, 'following "parent" leads back to this entry', lint('parent_cycle'));
  }

  // per entry
  const groups = new Map();
  let usesNamed = false;
  let recursionZero = doc.scan?.max_recursion === 0;
  for (const { item: e, index } of entries) {
    const at = entryLabel(e, index);
    const a = isObj(e.activation) ? e.activation : {};
    // one finding per entry and check (§3.1), naming the first failing trigger
    const bad = objs(a.triggers).map(({ item: t, index: ti }) => ({ ti, problems: t.type === 'regex' && typeof t.pattern === 'string' ? loreRegexProblems(t.pattern, t.flags) : [] }))
      .filter((x) => x.problems.length);
    // §6.2: a trigger whose own pattern and flags are allowed and that matches the empty string fires on any text (a
    // lint; the entry stays valid). Each trigger is tested, whatever another trigger or the entry fails (§6.8); one
    // finding per entry
    if (objs(a.triggers).some(({ item: t }) => t.type === 'regex' && typeof t.pattern === 'string' && !loreRegexProblems(t.pattern, t.flags).length && (() => {
      try { return new RegExp(t.pattern, (t.flags ?? '').includes('u') ? t.flags : `${t.flags ?? ''}u`).test(''); } catch { return false; }
    })())) {
      add('empty_match', at, 'a regex trigger matches the empty string, so it fires on any text', lint('empty_match'));
    }
    if (bad.length) {
      add('regex_pattern', `${at} › trigger ${bad[0].ti + 1}`, bad[0].problems[0] + (bad.length > 1 ? ` (and ${bad.length - 1} more trigger${bad.length > 2 ? 's' : ''})` : ''), inv('regex_pattern'));
    }
    if (isObj(a.window) && typeof a.window.min_messages === 'number' && typeof a.window.max_messages === 'number' && a.window.min_messages > a.window.max_messages) {
      add('window_range', `${at} › window`, `min_messages (${a.window.min_messages}) is larger than max_messages (${a.window.max_messages})`, inv('window_range'));
    }
    if (isObj(a.group)) {
      // a member is any entry whose names list the group, valid or not (§6 step 6)
      for (const name of Array.isArray(a.group.names) ? a.group.names.filter((n) => typeof n === 'string') : []) {
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push({ e, index, weight: typeof a.group.weight === 'number' ? a.group.weight : 100, select: a.group.select ?? 'weight' });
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
  // reserved connection names (§3.2): one finding per entry, and one for the rest of the book
  const reservedSeen = new Set();
  walk(doc, (parts, key, value) => {
    if (typeof key === 'string' && CONNECTION_NAMES.has(key)) {
      const inEntry = parts[0] === 'entries' && typeof parts[1] === 'number' && isObj(doc.entries[parts[1]]);
      const owner = inEntry ? `entry:${parts[1]}` : 'book';
      if (!reservedSeen.has(owner)) {
        reservedSeen.add(owner);
        const where = inEntry ? [entryLabel(doc.entries[parts[1]], parts[1]), ...parts.slice(2)].join(' › ') : parts.join(' › ');
        add('connection_field', where, `the field "${key}" is reserved for connection settings`, { ...inv('reserved_name'), path: pointer(parts) });
      }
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

  // a group uses the select of its first member in id order (§6 step 6); members that disagree get a lint. Only a
  // group the book holds whole (no namespace) that picks by weight can be checked for zero weights (§3.1)
  const ownGroups = typeof doc.book?.namespace !== 'string';
  // a group's select is that of its first member in id order that is valid apart from zero_weights, candidate or
  // not (§6 step 6). invalidAt is built before zero_weights runs, so the load-time and run-time select agree. A group
  // with no such member has no select: no group_select and no zero_weights
  const invalidAt = new Set(out.filter((f) => f.spec === 'lore.invalid').map((f) => f.where.split(' › ')[0]));
  for (const i of schemaInvalid) if (isObj(doc.entries?.[i])) invalidAt.add(entryLabel(doc.entries[i], i));
  const differs = new Map(); // entry label -> { m, groups: [[name, select]] }
  const zeroSeen = new Set();
  for (const [name, members] of groups) {
    const sorted = [...members].sort((x, y) => (String(x.e.id) < String(y.e.id) ? -1 : String(x.e.id) > String(y.e.id) ? 1 : 0));
    const firstValid = sorted.find((m) => !invalidAt.has(entryLabel(m.e, m.index)));
    if (!firstValid) continue;
    const select = firstValid.select;
    for (const m of members) {
      if (m.select === select) continue;
      const label = entryLabel(m.e, m.index);
      if (!differs.has(label)) differs.set(label, { m, groups: [] });
      differs.get(label).groups.push([name, select]);
    }
    // every member counts, valid or not (§3.1)
    if (ownGroups && select === 'weight' && members.every((m) => m.weight === 0)) {
      for (const m of members) {
        const label = entryLabel(m.e, m.index);
        if (zeroSeen.has(label)) continue; // one finding per entry and check (§3.1)
        zeroSeen.add(label);
        add('zero_weights', `${label} › group`, `every member of group "${name}" has weight 0`, inv('zero_weights'));
      }
    }
  }
  // one group_select per entry, however many of its groups it differs from (§6 step 6, §6.8)
  for (const [label, { m, groups: gs }] of differs) {
    const named = gs.map(([n, s]) => `group "${n}" uses "${s}"`).join(', ');
    add('group_select', `${label} › group`, `picks by "${m.select}", but ${named} (its first valid member's)`, lint('group_select'));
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
  // an entry without a usable id has no ref: its findings carry its index (§3.1)
  const noId = new Map();
  objs(doc.entries).forEach(({ item, index }) => { if (typeof item.id !== 'string' || item.id === '') noId.set(entryLabel(item, index), index); });
  for (const f of out) {
    const label = f.where.split(' › ')[0];
    if (noId.has(label)) f.data = { ...(f.data ?? {}), index: noId.get(label) };
  }
  return out;
}
