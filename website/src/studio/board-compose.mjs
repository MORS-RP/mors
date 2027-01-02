// SPDX-License-Identifier: Apache-2.0
// Resolve physical wires before lowering a list to its private program. No
// lookup by label, position or first matching card on the whole board.
import {
  journalDefaults,
  journalTypes,
  checkJournal,
  compileJournal,
  previewJournal,
} from './board-journal.mjs';
import { recordTypes, checkRecords, compileRecords, previewRecords } from './board-records.mjs';

const names = ['title', 'group', 'value'];
const source = (nodes, n, key) => nodes.get(n?.links[key]?.split('.')[0]);
const graph = (...cards) => ({ nodes: cards.filter(Boolean) });
const privateCard = (n) => Object.hasOwn(recordTypes, n.type) || Object.hasOwn(journalTypes, n.type);

export function branches(g) {
  const nodes = new Map(g.nodes.map((n) => [n.id, n]));
  const lists = [],
    internal = new Set();
  for (const list of g.nodes.filter((n) => ['journal', 'records'].includes(n.type))) {
    const views = g.nodes.filter((n) => n.links.rows === list.id + '.rows');
    if (list.type === 'journal') {
      const rules = source(nodes, list, 'moves'),
        reader = source(nodes, rules, 'events'),
        cue = source(nodes, list, 'cue'),
        history = source(nodes, reader, 'data'),
        timing = source(nodes, cue, 'data');
      const tables = views.filter((n) => n.type === 'groups'),
        reminders = views.filter((n) => n.type === 'reminders');
      const table = tables[0] ?? {
        ...journalDefaults.groups,
        type: 'groups',
        label: 'Status',
        id: '',
        links: {},
      };
      lists.push({
        list,
        reader,
        rules,
        tables,
        reminders,
        timing: timing !== history ? timing : undefined,
        g: graph(history, reader, rules, cue, list, table, reminders[0]),
      });
    } else {
      const match = source(nodes, list, 'update'),
        scene = source(nodes, list, 'stamp') || source(nodes, match, 'set');
      const ask = source(nodes, list, 'title'),
        from = source(nodes, ask, 's1'),
        data = source(nodes, match, 'data');
      const direct =
        ask?.type === 'ask' &&
        from?.type === 'history' &&
        Object.keys(ask.links).every((k) => k === 's1' || k === 'when') &&
        names.every((k) => source(nodes, list, k) === ask);
      // Retain the original skip-on-local-match optimization only for a
      // private observation. A public consumer must see its answer too.
      const own =
        direct &&
        !ask.links.when &&
        (!data || from === data) &&
        ask.fields.length === 3 &&
        ask.fields.every((f) => names.some((k) => list.links[k] === ask.id + '.' + f.id)) &&
        !g.nodes.some((n) => n !== list && Object.values(n.links).some((w) => w.startsWith(ask.id + '.')));
      if (own) internal.add(ask);
      const bound =
        !own && list.links.title
          ? { verify: !!direct, evidence: direct && data && data !== from ? from : undefined }
          : undefined;
      lists.push({
        list,
        tables: views,
        bound,
        g: graph(data || (direct && from), scene, own && ask, match, list, views[0]),
      });
    }
  }
  const main = { ...g, nodes: g.nodes.filter((n) => !privateCard(n) && !internal.has(n)) };
  const only = lists[0];
  const classic =
    lists.length === 1 &&
    !only.bound &&
    !only.timing &&
    only.tables.length === 1 &&
    only.g.nodes.length === g.nodes.length &&
    only.g.nodes.every((n) => nodes.get(n.id) === n);
  return { lists, main, mixed: lists.length > 0 && !classic };
}

export function checkBranches(g, fail) {
  const { lists } = branches(g);
  for (const n of g.nodes) {
    if (Object.hasOwn(journalTypes, n.type)) checkJournal(graph(n), fail);
  }
  for (const branch of lists) {
    const { list, tables } = branch;
    if (list.type === 'journal') {
      const history = branch.g.nodes[0];
      if (history?.type === 'history') checkJournal(graph(history), fail);
      if (branch.timing) checkJournal(graph(branch.timing), fail);
    } else {
      for (const table of tables)
        checkRecords(graph(...branch.g.nodes.filter((n) => n.type !== 'table'), table), fail);
    }
  }
}

// Views share the same rows, detail and editor. Each has its own title,
// placement and columns. No repeated model calls or copies of the patch.
function addTables(program, branch, build) {
  if (!branch.tables.length) {
    program.outputs.length = 1;
    delete program.panels;
    program.requires.profiles = ['core', 'memory'];
    return;
  }
  for (const card of branch.tables.slice(1)) {
    const view = build(graph(...branch.g.nodes.filter((n) => n.type !== card.type), card));
    for (const id of view.panels.index.ids) {
      const output = view.outputs.find((o) => o.id === id);
      output.id = 'view_' + card.id + '_' + id;
      program.panels.index.ids.push(output.id);
      program.outputs.push(output);
    }
  }
}

function addReminders(program, reminders) {
  if (reminders.length < 2) return;
  const { functions, data, controls } = program.memory;
  const template = functions.render;
  const parts = [];
  let budget = 0;
  for (const [i, n] of reminders.entries()) {
    const k = 'recall' + i;
    const fn = 'reminder' + i;
    const map = (x) =>
      Array.isArray(x)
        ? x.map(map)
        : x && typeof x === 'object'
          ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, map(v)]))
          : x === '$ctx.host.options.recall'
            ? '$ctx.host.options.' + k
            : ['$data.recall', '$data.heading', '$data.count'].includes(x)
              ? x + i
              : x;
    functions[fn] = map(template);
    for (const key of ['recall', 'heading', 'count']) data[key + i] = n[key];
    controls[i] = { ...controls[0], key: k, default: n.recall, label: n.label };
    parts.push(['cut', ['get', ['@' + fn, '$ctx'], 'text'], 0, n.budget * 4]);
    budget += n.budget;
  }
  program.outputs[0].budget = Math.min(8192, budget);
  functions.render = {
    params: ['ctx'],
    body: { text: ['join', ['filter', ['list', ...parts], 'line', ['bool', '$line']], '\n'] },
  };
}

export function compose(split, meta, historyInput, fieldName, compileReport) {
  const refs = new Map();
  const doc = compileReport(split.main, meta, refs);
  doc.requires = { profiles: ['core', 'composition'], state: 'S2' };
  const owners = new Map();
  doc.memories = split.lists.map((branch) => {
    const { list, g, reader, bound, timing } = branch;
    const scope = list.id;
    const other = owners.get(reader);
    const members = reader && split.lists.filter((b) => b.reader === reader);
    const shared =
      members?.length > 1
        ? [...new Map(members.flatMap((b) => b.rules.rules).map((r) => [r.event, r])).values()]
        : undefined;
    const build = (view) =>
      reader
        ? compileJournal(view, meta, historyInput, shared, timing)
        : compileRecords(view, meta, historyInput, fieldName, bound);
    const program = build(g);
    delete program.extensions;
    program.outputs[0].name = 'agent.' + meta.key + '.list_' + scope;
    addTables(program, branch, build);
    if (reader) {
      if (!other) owners.set(reader, scope);
      addReminders(program, branch.reminders);
    }
    const block = { scope, program };
    if (other) block.reuse = other;
    if (bound) block.bindings = Object.fromEntries(names.map((k) => [k, refs.get(list.links[k])]));
    return block;
  });
  return doc;
}

export function previewBranches(doc, split, turns, fieldName, previewCore) {
  const replies = turns.filter((t) => !t.edit);
  const runs = previewCore(doc, split.main, replies, true);
  let index = 0;
  const results = turns.map((t) => {
    const { wires, ...step } = t.edit
      ? { traces: {}, requests: {}, outputs: [], scheduled: false }
      : runs[index++];
    return { ...step, wires, scopes: {}, requests: { ...step.requests }, traces: { ...step.traces } };
  });
  for (const [i, branch] of split.lists.entries()) {
    const { list, g, reader } = branch;
    const { program, reuse } = doc.memories[i];
    const active = turns
      .map((t, j) => ({ t, j }))
      .filter(({ t }) => !t.edit || (t.scope ?? split.lists[0].list.id) === list.id);
    const samples = active.map(({ t, j }) => ({
      ...t,
      ...(reader && {
        recall: t.recalls?.[list.id]?.recall ?? (i === 0 ? t.recall : undefined),
        reminderModes: t.recalls?.[list.id],
        events:
          t.observations?.[reader.id] ??
          (reader === split.lists.find((b) => b.reader)?.reader ? t.events : []),
      }),
      ...(branch.bound && {
        bound: Object.fromEntries(names.map((k) => [k, results[j].wires?.get(list.links[k]) ?? ''])),
      }),
    }));
    const rows = reader
      ? previewJournal(program, g, samples)
      : previewRecords(program, g, samples, fieldName);
    let at = 0;
    for (const [j, result] of results.entries()) {
      const current = active[at]?.j === j,
        step = current ? rows[at++] : rows[at - 1];
      if (!step) continue;
      result.scopes[list.id] = current ? step : { ...step, patch: {}, requests: {}, traces: {} };
      if (!current) continue;
      if (reuse) step.requests = {};
      if (branch.bound) step.bound = true;
      const count = step.traces[branch.tables[0]?.id];
      for (const table of branch.tables) step.traces[table.id] = count;
      for (const [index, rem] of (branch.reminders ?? []).entries())
        step.traces[rem.id] = (step.reminderTexts?.[index] ?? step.text) ? 'Shared' : 'Silent';
      Object.assign(result.requests, step.requests);
      Object.assign(result.traces, step.traces);
    }
  }
  for (const result of results) delete result.wires;
  return results;
}
