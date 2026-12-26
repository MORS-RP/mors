// SPDX-License-Identifier: Apache-2.0
// Static checks of a MORS lorebook (Lore 0.1 and 0.2 §3.1) and notes for creators about behaviour that differs between
// apps. The State host of Lore 0.2 (conditions, book.state, effects) is checked in lore-state.js.
import { objs, isObj, walk, pointer, CONNECTION_NAMES, foreignTemplateAt, firstMacro } from './common.js';
import { compileError, portableProblems, backtrackingFeatures, countProblems } from './regex.js';
import { position } from './logic.js';
import { loreStateFindings } from './lore-state.js';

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

const usableId = (e) => typeof e?.id === 'string' && e.id !== '';
// id order is code point order (Lore §6.5), not UTF-16 units; entries without a usable id sort last
const cpCompare = (a, b) => {
  const x = Array.from(a, (c) => c.codePointAt(0));
  const y = Array.from(b, (c) => c.codePointAt(0));
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
};
const byIdOrder = (p, q) => (usableId(p.e) && usableId(q.e) ? cpCompare(p.e.id, q.e.id) || p.index - q.index
  : usableId(p.e) ? -1 : usableId(q.e) ? 1 : p.index - q.index);
// flags the schema allows (a subset of imsu); anything else is only a schema finding (Lore §3.1, §6.2)
const flagsAllowed = (f) => f === undefined || (typeof f === 'string' && /^[imsu]*$/.test(f));

/**
 * Reserved member names (Lore §3.2): at any depth except inside `book.state` and `activation.when`. Inside an entry
 * they make that entry invalid; anywhere else the whole book. One finding for the entry or the book, however many
 * names it holds. Runs on a book the schema refuses too ("fails both checks").
 * @returns {{ items: object[], bookInvalid: boolean, entryInvalid: Set<number> }}
 */
export function loreReservedFindings(doc) {
  const items = [];
  const entryInvalid = new Set();
  let bookInvalid = false;
  const seen = new Set();
  walk(doc, (parts, key) => {
    if (typeof key !== 'string' || !CONNECTION_NAMES.has(key)) return;
    if (parts[0] === 'book' && parts[1] === 'state' && parts.length > 2) return;
    const inEntry = parts[0] === 'entries' && typeof parts[1] === 'number' && isObj(doc.entries?.[parts[1]]);
    if (inEntry && parts[2] === 'activation' && parts[3] === 'when' && parts.length > 4) return;
    // Lore 0.2 §3.2: the values of an entry's effects are the author's data too
    if (inEntry && parts[2] === 'effects' && (parts[4] === 'value' || parts[4] === 'with') && parts.length > 5) return;
    const owner = inEntry ? parts[1] : 'book';
    if (seen.has(owner)) return;
    seen.add(owner);
    if (inEntry) entryInvalid.add(parts[1]); else bookInvalid = true;
    const e = inEntry ? doc.entries[parts[1]] : null;
    const where = inEntry ? [entryLabel(e, parts[1]), ...parts.slice(2)].join(' › ') : parts.join(' › ');
    items.push({ code: 'connection_field', where, detail: `the field "${key}" is reserved for connection settings`,
      spec: 'lore.invalid', check: 'reserved_name', path: pointer(parts),
      ...(inEntry ? (usableId(e) ? { id: e.id } : { data: { index: parts[1] } }) : {}) });
  });
  return { items, bookInvalid, entryInvalid };
}

/**
 * Reserved names in a book that is not bound (Lore §3.1: it fails the schema outside `entries`, has another version,
 * or holds a reserved name outside its entries): one `reserved_name` for the book if it holds a reserved name
 * anywhere, its entries included; its entries get no finding of their own (§3.2). The finding points at the
 * book-level name if there is one, else at the first name in an entry.
 */
export function loreUnboundReserved(doc) {
  const { items } = loreReservedFindings(doc);
  if (!items.length) return [];
  const first = items.find((f) => f.id === undefined && f.data === undefined) ?? items[0];
  const { id, data, ...book } = first;
  return [book];
}

/**
 * @param {object} doc a MORS lorebook
 * @param {{schemaInvalid?: Set<number>, reservedInvalid?: Set<number>}} [opts] entries already found invalid (by index)
 */
export function loreFindings(doc, { schemaInvalid = new Set(), reservedInvalid = new Set() } = {}) {
  const out = [];
  // entry findings carry their index (`ix`) so that entries with equal titles never share findings; it is replaced
  // by `data.index` for an entry without a usable id (§3.1) and dropped otherwise
  const add = (code, where, detail, extra = {}) => out.push({ code, where, detail, ...extra });
  const entries = objs(doc.entries);
  const inv = (check, ix) => ({ spec: 'lore.invalid', check, ix });
  const lint = (check, ix) => ({ spec: 'lore.lint', check, ix });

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
    if (same.length) add('duplicate_id', entryLabel(e, index), `${same.map((i) => `entry ${i + 1}`).join(', ')} ${same.length === 1 ? 'has' : 'have'} the same id`, inv('duplicate_id', index));
  }
  const parentOf = new Map(entries.map(({ item }) => [item.id, item.parent]));
  for (const { item: e, index } of entries) {
    if (e.parent !== undefined && !ids.has(e.parent)) add('unknown_parent', `${entryLabel(e, index)} › parent`, `no entry has the id "${e.parent}"`, lint('unknown_parent', index));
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
    if (cyclic.has(e.id)) add('parent_cycle', `${entryLabel(e, index)} › parent`, 'following "parent" leads back to this entry', lint('parent_cycle', index));
  }

  // per entry
  const groups = new Map();
  let usesNamed = false;
  let recursionZero = doc.scan?.max_recursion === 0;
  for (const { item: e, index } of entries) {
    const at = entryLabel(e, index);
    const a = isObj(e.activation) ? e.activation : {};
    // flags outside imsu (or not a string) are a schema finding only, repeated letters or not: no repeat check and no
    // empty_match; the trigger's pattern is still checked, under `u` alone (§3.1, §6.2). A repeated flag among
    // allowed letters is regex_pattern
    const regexTriggers = objs(a.triggers).filter(({ item: t }) => t.type === 'regex' && typeof t.pattern === 'string');
    const checkedFlags = (t) => (flagsAllowed(t.flags) ? t.flags : '');
    // one finding per entry and check (§3.1), naming the first failing trigger
    const bad = regexTriggers.map(({ item: t, index: ti }) => ({ ti, problems: loreRegexProblems(t.pattern, checkedFlags(t)) })).filter((x) => x.problems.length);
    // §6.2: a trigger whose own pattern and flags are allowed and that matches the empty string fires on any text (a
    // lint; the entry stays valid). Each trigger is tested, whatever another trigger or the entry fails (§6.8); one
    // finding per entry
    if (regexTriggers.some(({ item: t }) => flagsAllowed(t.flags) && !loreRegexProblems(t.pattern, t.flags).length && (() => {
      try { return new RegExp(t.pattern, (t.flags ?? '').includes('u') ? t.flags : `${t.flags ?? ''}u`).test(''); } catch { return false; }
    })())) {
      add('empty_match', at, 'a regex trigger matches the empty string, so it fires on any text', lint('empty_match', index));
    }
    if (bad.length) {
      add('regex_pattern', `${at} › trigger ${bad[0].ti + 1}`, bad[0].problems[0] + (bad.length > 1 ? ` (and ${bad.length - 1} more trigger${bad.length > 2 ? 's' : ''})` : ''), inv('regex_pattern', index));
    }
    if (isObj(a.window) && typeof a.window.min_messages === 'number' && typeof a.window.max_messages === 'number' && a.window.min_messages > a.window.max_messages) {
      add('window_range', `${at} › window`, `min_messages (${a.window.min_messages}) is larger than max_messages (${a.window.max_messages})`, inv('window_range', index));
    }
    if (isObj(a.group)) {
      // a member is any entry whose names list the group, valid or not (§6 step 6); names compare after NFC (§6.6)
      const names = [...new Set((Array.isArray(a.group.names) ? a.group.names : []).filter((n) => typeof n === 'string').map((n) => n.normalize('NFC')))];
      for (const name of names) {
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push({ e, index, weight: typeof a.group.weight === 'number' ? a.group.weight : 100, select: a.group.select ?? 'weight' });
      }
      if (typeof a.probability === 'number' && a.probability < 1) {
        add('probability_in_group', at, `chance ${Math.round(a.probability * 100)}% in group ${names.map((n) => `"${n}"`).join(', ')}`, { ix: index });
      }
    }
    if (a.mode === 'triggered' && !(Array.isArray(a.triggers) && a.triggers.length) && !a.retrieval) {
      add('never_fires', at, 'the entry waits for a trigger, but has no keys, patterns or tags', { ix: index });
    }
    if (isObj(a.scan) && a.scan.max_recursion === 0) recursionZero = true;
    if (e.placement?.slot === 'named') usesNamed = true;
    if (typeof e.content === 'string') {
      const macro = firstMacro(e.content);
      if (macro) add('macro_in_content', `${at} › content`, `${macro.text} will reach the model as written`, { pos: position(e.content, macro.at), ix: index });
    }
  }
  // foreign templates (Preset §11) anywhere in the book
  walk(doc, (parts, key, value) => {
    if (typeof value === 'string' && !parts.some((p) => p === 'extensions' || p === 'pattern')) {
      const i = foreignTemplateAt(value);
      if (i >= 0) {
        const [first, idx] = parts;
        const inEntry = first === 'entries' && typeof idx === 'number' && isObj(doc.entries[idx]);
        const where = inEntry ? [entryLabel(doc.entries[idx], idx), ...parts.slice(2)].join(' › ') : parts.join(' › ');
        add('foreign_template', where, 'contains <% … %>', { spec: 'foreign_template', pos: position(value, i), path: pointer(parts), ...(inEntry ? { ix: idx } : {}) });
      }
    }
  });

  // Lore 0.2: the State host (conditions, book.state, effects). A condition's load error makes the entries it covers
  // invalid (§3.1), which the group checks below must see
  const conditionInvalid = new Set();
  if (doc.version === '0.2') {
    const st = loreStateFindings(doc);
    out.push(...st.items);
    for (const i of st.invalid) conditionInvalid.add(i);
    const a = (e) => (isObj(e.activation) ? e.activation : {});
    const usesState = typeof doc.book?.when === 'string' || objs(doc.groups).length > 0 || isObj(doc.book?.state)
      || entries.some(({ item: e }) => typeof a(e).when === 'string' || objs(e.effects).length > 0);
    if (usesState) add('lore_state', 'the book', 'conditions, effects or state declarations', {});
  }

  // a group's select is that of its first member in id order that is valid apart from zero_weights, candidate or
  // not (§6 step 6). The invalid set is built before zero_weights runs, so the load-time and run-time select agree. A
  // group with no such member has no select: no group_select and no zero_weights. Only a group the book holds whole
  // (no namespace) that picks by weight can be checked for zero weights (§3.1)
  const ownGroups = typeof doc.book?.namespace !== 'string';
  const invalid = new Set([...schemaInvalid, ...reservedInvalid, ...conditionInvalid,
    ...out.filter((f) => f.spec === 'lore.invalid' && typeof f.ix === 'number').map((f) => f.ix)]);
  const differs = new Map(); // entry index -> { m, groups: [[name, select]] }
  const zeroSeen = new Set();
  for (const [name, members] of groups) {
    const firstValid = [...members].sort(byIdOrder).find((m) => usableId(m.e) && !invalid.has(m.index));
    if (!firstValid) continue;
    const select = firstValid.select;
    for (const m of members) {
      if (m.select === select) continue;
      if (!differs.has(m.index)) differs.set(m.index, { m, groups: [] });
      differs.get(m.index).groups.push([name, select]);
    }
    // every member counts, valid or not (§3.1)
    if (ownGroups && select === 'weight' && members.every((m) => m.weight === 0)) {
      for (const m of members) {
        if (zeroSeen.has(m.index)) continue; // one finding per entry and check (§3.1)
        zeroSeen.add(m.index);
        add('zero_weights', `${entryLabel(m.e, m.index)} › group`, `every member of group "${name}" has weight 0`, inv('zero_weights', m.index));
      }
    }
  }
  // one group_select per entry, however many of its groups it differs from (§6 step 6, §6.8)
  for (const [index, { m, groups: gs }] of [...differs].sort((x, y) => x[0] - y[0])) {
    const named = gs.map(([n, s]) => `"${n}" picks by "${s}"`).join(', ');
    add('group_select', `${entryLabel(m.e, index)} › group`, `picks by "${m.select}", but group ${named} (the way of its first valid member)`, lint('group_select', index));
  }

  // notes for creators
  const scan = isObj(doc.scan) ? doc.scan : {};
  const missing = [];
  if (scan.depth === undefined) missing.push('scan depth (MORS default: the last 2 messages)');
  if (scan.whole_words === undefined) missing.push('whole-word matching (MORS default: on)');
  if (missing.length && entries.some(({ item }) => item.activation?.mode === 'triggered')) add('explicit_scan', 'scan', `not set: ${missing.join('; ')}`);
  if (recursionZero) add('recursion_zero', 'scan › max_recursion', 'recursion is off here');
  if (usesNamed) add('named_outlet', 'entries', 'some entries go to named outlets');

  // an entry without a usable id has no ref: its findings carry its index (§3.1); `ix` is internal
  for (const f of out) {
    if (typeof f.ix === 'number') {
      if (usableId(doc.entries[f.ix])) f.id = doc.entries[f.ix].id; // the entry's id, beside the prose `where`
      else f.data = { ...(f.data ?? {}), index: f.ix };
    }
    delete f.ix;
  }
  return out;
}
