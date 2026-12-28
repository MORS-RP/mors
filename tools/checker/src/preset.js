// SPDX-License-Identifier: Apache-2.0
// Static checks of a MORS preset (Preset 0.1 §3–§12) and the profiles it needs (§13).
import { arr, objs, isObj, walk, pointer, CONNECTION_NAMES, foreignTemplateAt, placeholdersIn } from './common.js';
import { checkLogic, position, tagHeads } from './logic.js';
import { portableProblems, misplacedTags } from './regex.js';
import { checkVariable, checkUses, checkMigrations, parseTarget, badBracket, typeOf } from './state.js';

// MORS State's static checks on the preset's State members (State §3.5, Preset §3 and §9.2): `preset.invalid` with
// State's check name, and the lints, `state.lint` with the check in `data.check`. Each entry gives the checker's code.
const STATE_CHECKS = {
  scope: { code: 'state_scope' },
  constraint_type: { code: 'constraint_type' },
  constraint_range: { code: 'constraint_range' },
  fallback: { code: 'state_fallback' },
  writer: { code: 'state_writer' },
  uses: { code: 'state_uses' },
  migration: { code: 'state_migration' },
};
const STATE_LINTS = {
  default: { code: 'default_constraint' },
  unbounded: { code: 'unbounded_list' },
  enum_alias: { code: 'enum_alias' },
  migration_value: { code: 'migration_value' },
};

const SKIP_FOREIGN = new Set(['native', 'extensions', 'when', 'find', 'pattern']);

/** Effective min and max of a choice option (§4). */
export function choiceRange(o) {
  const min = typeof o.min === 'number' ? o.min : 1;
  const max = typeof o.max === 'number' ? o.max : Math.max(1, min);
  return { min, max };
}

function compileTransform(find, flags) {
  const source = find.replace(/\{\{[\s\S]*?\}\}/g, '(?:x)');
  const f = (flags ?? 'g').replace(/[gy]/g, '');
  try { new RegExp(source, f.replace('u', '')); } catch (e) { return { error: String(e.message || e) }; }
  try { new RegExp(source, f.includes('u') ? f : f + 'u'); } catch { return { legacy: true }; }
  return {};
}

// the declared-type names of §9.2 for a JSON value
const jsonKind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'list' : typeof v === 'string' ? 'text'
  : typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'bool' : isObj(v) ? 'map' : 'other');
const KIND_WORD = { text: 'text', number: 'a number', bool: 'true or false', list: 'a list', map: 'a map', other: 'not a JSON value' };

export function presetFindings(doc) {
  const out = [];
  const add = (code, where, detail, extra = {}) => out.push({ code, where, detail, ...extra });
  const options = objs(doc.options);
  const blocks = objs(doc.blocks);
  const captures = objs(doc.captures);
  const transforms = objs(doc.transforms);
  const groups = objs(doc.groups);
  const variables = objs(doc.variables);

  // --- one namespace for options, blocks, captures and transforms (§3)
  const owners = new Map();
  const laterDuplicate = new Set(); // block indexes that are the later of two items sharing an id (invalid, §3)
  for (const [kind, list] of [['option', options], ['block', blocks], ['capture', captures], ['transform', transforms]]) {
    for (const { item, index } of list) {
      if (typeof item.id !== 'string') continue;
      const first = owners.get(item.id);
      if (first && kind === 'block') laterDuplicate.add(index);
      // §14: the path is the id of the later item
      if (first) add('duplicate_id', `${kind} "${item.id}"`, `the id "${item.id}" is already used by ${first}`, { spec: 'preset.invalid', check: 'duplicate_id', path: `/${kind}s/${index}/id` });
      else owners.set(item.id, `${kind} "${item.id}"`);
    }
  }

  // --- groups (§3)
  const groupIds = new Set();
  for (const { item, index } of groups) {
    if (groupIds.has(item.id)) add('duplicate_id', `group "${item.id}"`, 'two groups share this id', { spec: 'preset.invalid', check: 'duplicate_group', path: `/groups/${index}/id` });
    groupIds.add(item.id);
  }
  const checkGroup = (g, where, path) => {
    if (g !== undefined && !groupIds.has(g)) add('unknown_group', where, `no group "${g}" is declared`, { spec: 'preset.invalid', check: 'unknown_group', path });
  };
  for (const { item, index } of groups) checkGroup(item.parent, `group "${item.id}" › parent`, `/groups/${index}/parent`);
  const parentOf = new Map(groups.map(({ item }) => [item.id, item.parent]));
  const inCycle = new Set();
  for (const start of parentOf.keys()) {
    const seen = new Set([start]);
    let g = parentOf.get(start);
    while (g !== undefined && parentOf.has(g)) {
      if (g === start) { inCycle.add(start); break; }
      if (seen.has(g)) break;
      seen.add(g);
      g = parentOf.get(g);
    }
  }
  if (inCycle.size) add('group_cycle', 'groups', `these groups contain each other: ${[...inCycle].map((g) => `"${g}"`).join(', ')}`, { spec: 'preset.invalid', check: 'group_cycle' });

  // --- variables (§9.2): MORS State variables (State §3), with State's static checks (State §3.5)
  const stateError = ({ check, parts, detail }) => add(STATE_CHECKS[check].code, describeParts(doc, parts), detail, { spec: 'preset.invalid', check, path: pointer(parts) });
  const stateLint = ({ check, parts, detail }) => add(STATE_LINTS[check].code, describeParts(doc, parts), detail, { spec: 'state.lint', check, data: { check }, path: pointer(parts) });
  const varKeys = new Set();
  // the chat variables that pass State's checks: a declaration that fails one is skipped, so its namespace has no such
  // variable (State §3.5, Preset §7.8)
  const chatDecls = new Map();
  const chatIndex = new Map();
  const brokenChat = new Set(); // chat variables whose declaration fails a check: named in the findings that use them
  for (const { item, index } of variables) {
    const key = `${item.scope}.${item.name}`;
    if (varKeys.has(key)) {
      // the first declaration counts (§9.2); the later one is not linted further
      add('duplicate_id', `variable "${item.name}"`, `declared twice with scope "${item.scope}"`, { spec: 'preset.invalid', check: 'duplicate_variable', path: `/variables/${index}/name` });
      continue;
    }
    varKeys.add(key);
    // §9.2: a default must match the declared type (null always does); a mismatch warns at load
    const actual = jsonKind(item.default);
    if (item.default !== undefined && actual !== 'null' && typeof item.type === 'string' && item.type !== 'any' && actual !== item.type) {
      add('default_type', `variable "${item.name}" › default`, `the default is ${KIND_WORD[actual]}, but the type is "${item.type}"`, { spec: 'logic.type', path: `/variables/${index}/default` });
    }
    const r = checkVariable(item, ['variables', index], { ownWriter: 'preset' });
    r.errors.forEach(stateError);
    r.lints.forEach(stateLint);
    if (!r.errors.length && item.scope === 'chat' && typeof item.name === 'string') {
      chatDecls.set(item.name, item);
      chatIndex.set(item.name, index);
    } else if (item.scope === 'chat') brokenChat.add(item.name);
  }
  const chatVars = new Set(chatDecls.keys());

  // --- uses and migrations (State §4.2, §11.1)
  const uses = checkUses(doc.uses, { ownKey: 'chat' });
  uses.errors.forEach(stateError);
  const deps = uses.deps;
  const migrations = checkMigrations(doc.migrations, chatDecls);
  migrations.errors.forEach(stateError);
  migrations.lints.forEach(stateLint);

  // --- options (§4)
  const choiceIds = new Set(options.filter(({ item }) => item.type === 'choice').map(({ item }) => item.id));
  const optionIds = new Set([...options.map(({ item }) => item.id), ...blocks.filter(({ item }) => isObj(item.toggle)).map(({ item }) => item.id)]);
  const multiIds = new Set(options.filter(({ item }) => item.type === 'choice' && choiceRange(item).max > 1).map(({ item }) => item.id));
  const ctxBase = { choiceIds, optionIds, chatVars, multiIds, deps, chatDecls, brokenChat };
  const optionDeps = new Map();
  for (const { item: o, index: oi } of options) {
    const at = `option "${o.id}"`;
    checkGroup(o.group, `${at} › group`, `/options/${oi}/group`);
    if (o.type === 'choice' && Array.isArray(o.choices)) {
      const values = new Set();
      for (const [ci, c] of o.choices.entries()) {
        if (!isObj(c)) continue;
        if (values.has(c.value)) add('duplicate_choice', at, `the answer value "${c.value}" appears twice`, { spec: 'preset.invalid', check: 'duplicate_choice', path: `/options/${oi}/choices/${ci}/value` });
        values.add(c.value);
      }
      const { min, max } = choiceRange(o);
      const n = o.choices.length;
      if (min > max) add('choice_range', at, `"min" (${min}) is larger than "max" (${max})`, { spec: 'preset.invalid', check: 'choice_range' });
      else if (max > n) add('choice_range', at, `"max" is ${max}, but there ${n === 1 ? 'is only 1 answer' : `are only ${n} answers`}`, { spec: 'preset.invalid', check: 'choice_range' });
      else if (min > n) add('choice_range', at, `"min" is ${min}, but there are only ${n} answers`, { spec: 'preset.invalid', check: 'choice_range' });
      if (o.default !== undefined) {
        const list = [].concat(o.default);
        const unknown = list.filter((v) => !values.has(v));
        if (unknown.length) add('option_default', `${at} › default`, `${unknown.map((v) => `"${v}"`).join(', ')} is not one of the answers`, { spec: 'preset.invalid', check: 'option_default' });
        else if (new Set(list).size !== list.length) add('option_default', `${at} › default`, 'the default lists an answer twice', { spec: 'preset.invalid', check: 'option_default' });
        else if (list.length < min || list.length > max) {
          add('option_default', `${at} › default`, `the default has ${list.length} answer${list.length === 1 ? '' : 's'}; this option takes ${min === max ? min : `${min} to ${max}`}`, { spec: 'preset.invalid', check: 'option_default' });
        }
      }
    }
    if (o.type === 'number') {
      const lo = o.minimum;
      const hi = o.maximum;
      const intOk = (a, b) => Math.ceil(a ?? -Infinity) <= Math.floor(b ?? Infinity);
      if (lo !== undefined && hi !== undefined && lo > hi) add('number_range', at, `"minimum" (${lo}) is larger than "maximum" (${hi})`, { spec: 'preset.invalid', check: 'number_range' });
      else if (o.integer && !intOk(lo, hi)) add('number_range', at, `no whole number lies between ${lo} and ${hi}`, { spec: 'preset.invalid', check: 'number_range' });
      else {
        const declared = o.default !== undefined;
        const d = declared ? o.default : (lo ?? 0);
        const bad = (typeof d === 'number') && ((lo !== undefined && d < lo) || (hi !== undefined && d > hi) || (o.integer && !Number.isInteger(d)));
        if (bad) {
          add('option_default', declared ? `${at} › default` : at, declared ? `the default ${d} is outside the allowed range` : `without a "default", the option starts at ${d}, which is not allowed: add a "default"`, { spec: 'preset.invalid', check: 'option_default' });
        }
      }
    }
    if (o.type === 'text' && typeof o.default === 'string' && typeof o.max_length === 'number' && [...o.default].length > o.max_length) {
      add('option_default', `${at} › default`, `the default is longer than "max_length" (${o.max_length})`, { spec: 'preset.invalid', check: 'option_default' });
    }
    if (typeof o.when === 'string') {
      out.push(...checkLogic(o.when, { kind: 'option-when', where: `${at} › when`, ctx: ctxBase }).map(spec('logic.parse')).map(pathAt(`/options/${oi}/when`)));
      optionDeps.set(o.id, [...o.when.matchAll(/\bopt\.([a-z][a-z0-9_]*)/g)].map((m) => m[1]));
    }
  }
  // option `when` cycles (§4.3)
  const cyc = new Set();
  for (const start of optionDeps.keys()) {
    const stack = [...(optionDeps.get(start) ?? [])];
    const seen = new Set();
    while (stack.length) {
      const x = stack.pop();
      if (x === start) { cyc.add(start); break; }
      if (seen.has(x)) continue;
      seen.add(x);
      stack.push(...(optionDeps.get(x) ?? []));
    }
  }
  if (cyc.size) add('option_cycle', 'options', `these options depend on each other: ${[...cyc].map((x) => `"${x}"`).join(', ')}`, { spec: 'preset.invalid', check: 'option_cycle' });

  // --- blocks (§5, §6)
  const historyBlocks = blocks.filter(({ item }) => item.source?.from === 'history');
  historyBlocks.slice(1).forEach(({ item, index }) => add('history_blocks', `block "${item.id}"`, `"${historyBlocks[0].item.id}" already places the chat history`, { spec: 'preset.invalid', check: 'history_blocks', path: `/blocks/${index}/source` }));
  // each source is placed by at most one block: a later block with the same source is invalid and skipped (§5); the
  // history source keeps its own check, history_blocks
  const sourceKey = (src) => (src.from === 'lore' ? `lore\u0000${src.anchor}\u0000${src.outlet ?? ''}` : src.from === 'channel' ? `channel\u0000${src.name}` : String(src.from));
  const sourceOwner = new Map();
  for (const { item, index } of blocks) {
    if (!isObj(item.source) || typeof item.source.from !== 'string' || item.source.from === 'history') continue;
    const k = sourceKey(item.source);
    if (sourceOwner.has(k)) add('duplicate_source', `block "${item.id}" › source`, `"${sourceOwner.get(k)}" already places this source`, { spec: 'preset.invalid', check: 'duplicate_source', path: `/blocks/${index}/source` });
    else sourceOwner.set(k, item.id);
  }
  const anchors = new Set();
  const depthBlocks = [];
  for (const { item: b, index: bi } of blocks) {
    const at = `block "${b.id}"`;
    checkGroup(b.group, `${at} › group`, `/blocks/${bi}/group`);
    if (b.source?.from === 'history' && b.override !== undefined) {
      add('override_ignored', `${at} › override`, 'the chat history block ignores "override"', { spec: 'block.override_ignored', path: `/blocks/${bi}/override` });
    }
    if (b.source?.from === 'lore' && typeof b.source.anchor === 'string') anchors.add(b.source.anchor);
    const isWrapper = isObj(b.source) && b.source.from !== 'history';
    if (typeof b.content === 'string') {
      out.push(...checkLogic(b.content, { kind: 'template', where: `${at} › content`, ctx: { ...ctxBase, isWrapper } }).map(spec('logic.parse')).map(pathAt(`/blocks/${bi}/content`)));
      const slots = placeholdersIn(b.content);
      if (slots.length) add('placeholder_text', `${at} › content`, `${slots.slice(0, 6).join(', ')}${slots.length > 6 ? ', …' : ''}`);
    }
    if (typeof b.when === 'string') out.push(...checkLogic(b.when, { kind: 'when', where: `${at} › when`, ctx: ctxBase }).map(spec('logic.parse')).map(pathAt(`/blocks/${bi}/when`)));
    const p = b.placement;
    let usesDepth = false;
    if (isObj(p) && 'by' in p) {
      const target = options.find(({ item }) => item.id === p.by)?.item;
      // §5.4, §14: one finding for the by, and one per case key that is not a value (keys are checked only when by is
      // a single choice)
      const sw = (path) => ({ spec: 'preset.invalid', check: 'placement_switch', path });
      if (!target || target.type !== 'choice') add('placement_switch', `${at} › placement › by`, `"${p.by}" is not a choice option`, sw(`/blocks/${bi}/placement/by`));
      else if (choiceRange(target).max !== 1) add('placement_switch', `${at} › placement › by`, `"${p.by}" allows more than one answer`, sw(`/blocks/${bi}/placement/by`));
      else {
        const values = new Set(arr(target.choices).map((c) => c?.value));
        for (const k of Object.keys(isObj(p.cases) ? p.cases : {}).filter((k) => !values.has(k))) {
          add('placement_switch', `${at} › placement › cases › ${k}`, `"${k}" is not an answer of "${p.by}"`, sw(pointer(['blocks', bi, 'placement', 'cases', k])));
        }
      }
      // an invalid switch counts only by its default (§14)
      const switchOk = target && target.type === 'choice' && choiceRange(target).max === 1;
      usesDepth = (switchOk ? [...Object.values(p.cases ?? {}), p.default] : [p.default]).some((c) => c?.position === 'depth');
    } else if (isObj(p) && p.position === 'depth') usesDepth = true;
    if (usesDepth) depthBlocks.push({ at, bi });
  }
  // §5.4, §14: once per block with a depth placement when there is no valid history block (an invalid one counts as
  // absent: a load error in its own text)
  const broken = (id) => out.some((f) => f.code === 'logic.parse' && f.where.startsWith(`block "${id}" `));
  const validHistory = historyBlocks.length > 0 && !broken(historyBlocks[0].item.id) && !laterDuplicate.has(historyBlocks[0].index);
  if (!validHistory) {
    for (const { at, bi } of depthBlocks) {
      add('depth_without_history', at, historyBlocks.length ? 'this block is placed at a depth, but the chat history block has an error' : 'this block is placed at a depth, but there is no chat history block',
        { spec: 'block.depth_without_history', path: `/blocks/${bi}/placement` });
    }
  }
  if (blocks.length && !anchors.has('before_character') && !anchors.has('after_character')) {
    add('no_character_anchor', 'the preset', 'no block has a lore source for "before_character" or "after_character"', { spec: 'lore.unbound_anchor', path: '/blocks' });
  }

  // --- captures (§9.4)
  const unbounded = new Set();
  for (const { item: c, index: ci } of captures) {
    const at = `capture "${c.id}"`;
    if (typeof c.pattern === 'string') {
      if (c.pattern.includes('{{')) add('regex_pattern', `${at} › pattern`, 'capture patterns can\'t contain {{ }} tags', { spec: 'preset.invalid', check: 'regex_pattern', path: `/captures/${ci}/pattern` });
      else {
        let err = null;
        try { new RegExp(c.pattern, (c.flags ?? '').includes('u') ? c.flags : (c.flags ?? '') + 'u'); } catch (e) { err = String(e.message || e); }
        if (err) add('regex_pattern', `${at} › pattern`, err, { spec: 'preset.invalid', check: 'regex_pattern', path: `/captures/${ci}/pattern` });
        else {
          const problems = portableProblems(c.pattern);
          if (!(c.flags ?? '').includes('u') && /\\[pP]\{|\\u\{/.test(c.pattern)) problems.push('it uses \\p or \\u{…}, which mean something else without the u flag');
          for (const problem of problems) add('not_portable', `${at} › pattern`, `${problem}; captures must be portable`, { level: 'error', spec: 'preset.invalid', check: 'capture_not_portable', path: `/captures/${ci}/pattern` });
        }
      }
    }
    if (typeof c.when === 'string') out.push(...checkLogic(c.when, { kind: 'capture-when', where: `${at} › when`, ctx: ctxBase }).map(spec('logic.parse')).map(pathAt(`/captures/${ci}/when`)));
    // State §3.5, §6.1: `on_edit` belongs to a capture whose tags stay in the text (`strip: false`)
    if (c.on_edit !== undefined && c.strip !== false) add('on_edit', `${at} › on_edit`, 'only a capture with "strip": false is read again on an edit', { spec: 'preset.invalid', check: 'on_edit', path: `/captures/${ci}/on_edit` });
    // State §3.5, §6.2, Preset §9.4: every operation writes a declared chat variable, or a namespace listed in "uses"
    // (and one of its "variables" when they are given); a bracket segment stands only where the type is map or any
    objs(c.ops).forEach(({ item: op, index }) => {
      const t = parseTarget(op.var);
      if (!t) return; // not a capture target: the schema refuses it
      const where = `${at} › operation ${index + 1}`;
      const path = `/captures/${ci}/ops/${index}/var`;
      const undeclared = (detail) => add('capture_var', where, detail, { spec: 'preset.invalid', check: 'capture_var', path });
      if (t.root === 'chat') {
        const decl = chatDecls.get(t.name);
        if (!decl) { undeclared(brokenChat.has(t.name) ? `chat.${t.name} has a mistake in its declaration, so it counts as not declared` : `chat.${t.name} is not declared in "variables"`); return; }
        const i = badBracket(decl, t.segments);
        if (i >= 0) {
          const place = `chat.${t.name}${t.segments.slice(0, i).map((s) => s.raw).join('')}`;
          add('bracket_target', where, `${place} is ${typeAtWord(decl, t.segments.slice(0, i))}, so a [key] can't stand after it (only maps and "any" take one)`, { spec: 'preset.invalid', check: 'bracket_target', path });
        }
        if (typeOf(decl) === 'list' && decl.max === undefined) unbounded.add(t.name);
      } else if (t.key === 'chat') undeclared(`state.chat is not a path: the preset's own variables are written as chat.${t.name}`);
      else if (!deps.has(t.key)) undeclared(`the namespace "${t.key}" is not listed in "uses"`);
      else if (deps.get(t.key).variables && !deps.get(t.key).variables.has(t.name)) {
        undeclared(`"${t.name}" is not among the variables that "uses" lists for "${t.key}" (${[...deps.get(t.key).variables].map((v) => `"${v}"`).join(', ') || 'none'})`);
      }
    });
  }
  // State §3.5: a list chat variable without "max" that a capture writes, once per variable, at its declaration
  for (const name of [...unbounded].sort((a, b) => chatIndex.get(a) - chatIndex.get(b))) {
    stateLint({ check: 'unbounded', parts: ['variables', chatIndex.get(name)], detail: `captures write chat.${name}, and the list has no "max", so it can grow without end` });
  }

  // --- transforms (§10)
  let nonPortable = 0;
  for (const { item: t, index: tidx } of transforms) {
    const at = `transform "${t.id}"`;
    checkGroup(t.group, `${at} › group`, `/transforms/${tidx}/group`);
    if (typeof t.find === 'string') {
      // tags only where an atom may stand (§10.3); a transform with a misplaced or malformed tag is skipped, so it is
      // not checked for compiling or portability either
      const misplaced = misplacedTags(t.find).map((k) => ({ code: 'logic.parse', check: 'misplaced_tag', where: `${at} › find`,
        detail: 'a tag stands inside a character class, a group name, an escape or quantifier braces', pos: position(t.find, k) }));
      const tagErrors = checkLogic(t.find, { kind: 'transform-template', where: `${at} › find`, ctx: { ...ctxBase, isReplace: false } });
      out.push(...[...misplaced, ...tagErrors].map(spec('logic.parse')).map(pathAt(`/transforms/${tidx}/find`)));
      if (misplaced.length || tagErrors.some((x) => ['control_in_transform', 'empty_tag', 'unterminated_tag'].includes(x.check))) {
        if (typeof t.replace === 'string') out.push(...checkLogic(t.replace, { kind: 'transform-template', where: `${at} › replace`, ctx: { ...ctxBase, isReplace: true } }).map(spec('logic.parse')).map(pathAt(`/transforms/${tidx}/replace`)));
        if (typeof t.when === 'string') out.push(...checkLogic(t.when, { kind: 'capture-when', where: `${at} › when`, ctx: ctxBase }).map(spec('logic.parse')).map(pathAt(`/transforms/${tidx}/when`)));
        continue;
      }
      const r = compileTransform(t.find, t.flags);
      const whenErrors = typeof t.when === 'string' ? checkLogic(t.when, { kind: 'capture-when', where: `${at} › when`, ctx: ctxBase }) : [];
      const replaceErrors = typeof t.replace === 'string' ? checkLogic(t.replace, { kind: 'transform-template', where: `${at} › replace`, ctx: { ...ctxBase, isReplace: true } }) : [];
      const valid = !r.error && !whenErrors.length && !replaceErrors.some((x) => x.code === 'logic.parse');
      const problems = r.legacy ? ['it only works without the u flag (old syntax)'] : portableProblems(t.find);
      // \p, \P and \u{…} mean something else without the u flag (MORS Logic §7, Preset §10.4)
      if (!r.legacy && !(t.flags ?? 'g').includes('u') && /\\[pP]\{|\\u\{/.test(t.find)) problems.push('it uses \\p or \\u{…}, which mean something else without the u flag');
      if (r.error) add('regex_pattern', `${at} › find`, r.error, { spec: 'preset.invalid', check: 'regex_pattern', path: `/transforms/${tidx}/find` });
      else {
        if (problems.length && valid) nonPortable++;
        for (const problem of problems) add('not_portable', `${at} › find`, problem, { spec: 'transform.not_portable', path: `/transforms/${tidx}/find` });
        if (!problems.length && t.profile === 'native') {
          add('native_but_portable', `${at} › profile`, 'declared native, but the pattern passes the portable checks', { spec: 'transform.not_portable', level: 'note', path: `/transforms/${tidx}/profile` });
        }
      }
    }
    if (typeof t.replace === 'string') out.push(...checkLogic(t.replace, { kind: 'transform-template', where: `${at} › replace`, ctx: { ...ctxBase, isReplace: true } }).map(spec('logic.parse')).map(pathAt(`/transforms/${tidx}/replace`)));
    if (typeof t.when === 'string') out.push(...checkLogic(t.when, { kind: 'capture-when', where: `${at} › when`, ctx: ctxBase }).map(spec('logic.parse')).map(pathAt(`/transforms/${tidx}/when`)));
  }
  if (nonPortable && doc.requires?.transforms === 'portable') {
    add('not_portable', 'requires › transforms', 'the preset says its transforms are portable, but some are not', { spec: 'transform.not_portable', path: '/requires/transforms' });
  }

  // --- foreign templates (§11) and connection data (§12), anywhere in the file
  // §12: names the creator chooses are not checked (placement-switch cases, inside a variable's default)
  const authorData = (parts) => (parts.at(-2) === 'cases' && parts.includes('placement'))
    || (parts[0] === 'variables' && parts[2] === 'default' && parts.length > 3);
  walk(doc, (parts, key, value) => {
    if (typeof key === 'string' && CONNECTION_NAMES.has(key) && !authorData(parts)) {
      add('connection_field', describeParts(doc, parts), `the field "${key}" is reserved for connection settings`, { spec: 'preset.invalid', check: 'reserved_name', path: pointer(parts) });
    }
    if (typeof value === 'string' && !parts.some((p) => SKIP_FOREIGN.has(p))) {
      const i = foreignTemplateAt(value);
      if (i >= 0) add('foreign_template', describeParts(doc, parts), 'contains <% … %>', { spec: 'foreign_template', pos: position(value, i), path: pointer(parts) });
    }
  });

  return out;
}

// §14: a finding in an expression or template points at the string that holds it
const pathAt = (path) => (f) => ({ ...f, path: f.path ?? path });

/** What the type at a path is (State §5.2), in words, for `bracket_target`. */
function typeAtWord(decl, segments) {
  let t = decl;
  for (const s of segments) {
    const type = typeOf(t);
    if (type === 'any') return 'of type "any"';
    if (type !== 'map') return 'inside a value that is not a map';
    t = isObj(t.fields) && s.key !== null && Object.hasOwn(t.fields, s.key) ? t.fields[s.key] : isObj(t.values) ? t.values : {};
  }
  const type = typeOf(t);
  return type === 'list' ? 'a list' : type === 'any' ? 'of type "any"' : `a ${type}`;
}

function spec(code) {
  return (f) => ({ ...f, spec: f.code === 'unknown_option' ? undefined : f.code === 'logic.type' ? 'logic.type' : code });
}

const SINGULAR = { blocks: 'block', options: 'option', captures: 'capture', transforms: 'transform', variables: 'variable',
  groups: 'group', choices: 'answer', ops: 'operation', uses: 'dependency', migrations: 'migration', labels: 'label',
  writers: 'writer', enum: 'enum value' };

export function describeParts(doc, parts) {
  const labels = [];
  let node = doc;
  for (const key of parts) {
    const next = node?.[key];
    if (Array.isArray(node)) {
      const name = isObj(next) ? next.id ?? next.name ?? next.value ?? next.namespace : undefined;
      const prev = labels.pop() ?? 'item';
      labels.push(name !== undefined ? `${SINGULAR[prev] ?? prev} "${name}"` : `${SINGULAR[prev] ?? prev} ${key + 1}`);
    } else labels.push(String(key));
    node = next;
  }
  return labels.join(' › ') || 'the file';
}

/** Profiles a preset uses (§13 table); State includes Logic, so `logic` appears only when used directly. */
export function presetProfiles(doc) {
  // §13: profiles come from the members §13 names and from the MORS Logic in templates and expressions (tag heads,
  // whole conditions), never from other text; a unit with a parse error adds nothing of its own
  const SYNTAX = new Set(['syntax', 'unbalanced', 'unterminated_tag', 'empty_tag', 'triple_brace', 'misplaced_tag', 'unknown_tag']);
  const units = [];
  const unit = (src, kind) => {
    if (typeof src !== 'string') return;
    const errs = checkLogic(src, { kind, where: '', ctx: { choiceIds: new Set(), optionIds: new Set(), chatVars: new Set(), multiIds: new Set(), isWrapper: true } });
    if (errs.some((e) => e.code === 'logic.parse' && SYNTAX.has(e.check))) return;
    const logic = kind === 'template' || kind === 'transform-template' ? tagHeads(src).join('\n') : src;
    units.push(logic.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''"));
  };
  for (const { item: b } of objs(doc.blocks)) { unit(b.content, 'template'); unit(b.when, 'when'); }
  for (const { item: o } of objs(doc.options)) unit(o.when, 'option-when');
  for (const { item: c } of objs(doc.captures)) unit(c.when, 'capture-when');
  for (const { item: t } of objs(doc.transforms)) { unit(t.when, 'capture-when'); unit(t.find, 'transform-template'); unit(t.replace, 'transform-template'); }
  const all = units.join('\n');
  const used = new Set(['core']);
  if (/^#set\s+turn\./m.test(all) || /^#each\s/m.test(all) || /\b(random|weighted|randint|roll)\s*\(/.test(all) ||
      objs(doc.blocks).some(({ item }) => item.evaluate !== undefined && item.evaluate !== 'normal')) used.add('logic');
  // §13: chat variables, any read or write of `chat` or `state` (a root name, not a member such as opt.state, and not
  // the path in quotes that state_label, state_rank and state_instructions take: those read declarations, 7.5),
  // captures, a non-empty `uses` or `migrations`, `pick`, and `requires.state` above S0 (an object always counts);
  // `state_version` alone does not count
  const req = doc.requires?.state;
  // state_locked and state_unlocked_keys read the locks, so they are a use of State (Preset §13)
  if (objs(doc.variables).some(({ item }) => item.scope === 'chat') || /(?<![.\w])(chat|state)\b/.test(all) || /(?<![.\w])pick\s*\(/.test(all) ||
      /\bstate_(locked|unlocked_keys)\s*\(/.test(all) ||
      arr(doc.captures).length || arr(doc.uses).length || arr(doc.migrations).length ||
      req === 'S1' || req === 'S2' || isObj(req)) used.add('state');
  if (arr(doc.transforms).length) used.add('transforms');
  if (used.has('state')) used.add('logic'); // State brings Logic
  return ['core', 'logic', 'state', 'transforms'].filter((p) => used.has(p));
}
