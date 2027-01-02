// SPDX-License-Identifier: Apache-2.0
// The board is authoring metadata only. Hosts execute the generated 0.2 program.
import {
  blankFlow,
  block,
  flowProblems,
  flowSource,
  lucien,
  newFlow,
  tryFlow,
  sameProgram,
  readHistory,
} from './flow.mjs';
import {
  literal as quote,
  compileReading,
  liveOutput,
  thresholds,
  thresholdExpression,
  meetsThreshold,
} from './board-state.mjs';
import {
  recordTypes,
  recordDefaults,
  isRecords,
  recordPorts,
  compileRecords,
  previewRecords,
} from './board-records.mjs';
import {
  journalTypes,
  journalDefaults,
  isJournal,
  journalPorts,
  compileJournal,
  previewJournal,
} from './board-journal.mjs';
import { branches, checkBranches, compose, previewBranches } from './board-compose.mjs';
import guard from '../../../examples/agents/0.2/Canon Guard.mors.agent.json' with { type: 'json' };

export const extension = 'mors.studio.graph';
export const types = {
  ...journalTypes,
  ...recordTypes,
  history: ['History', 'Read recent dialogue or just one speaker.', 'source'],
  card: ['Character card', 'Read name, description, personality and scenario.', 'source'],
  lore: ['Active lore', 'Only whole entries included for this reply.', 'source'],
  number: ['Track number', 'Read a labelled number, a transition or a correction.', 'track'],
  text: ['Track text', 'Keep a labelled reading or a rank.', 'track'],
  yesno: ['Ask yes or no', 'Store a yes or no from one message.', 'track'],
  choice: ['Ask one choice', 'Store a choice from one message.', 'track'],
  ask: ['Ask model', 'Read several sources. Return named answers in one call.', 'model'],
  test: ['Condition', 'Compare answers or check a tracked number against a threshold.', 'check'],
  find: ['Find text', 'Check an excerpt inside individual sources.', 'check'],
  once: ['Remember once', 'Keep a list and pass only new values.', 'store'],
  note: ['Player note', 'Show a message to the player.', 'output'],
  suggest: ['Suggestion', 'Offer a draft for the player to use.', 'output'],
  panel: ['Panel', 'Display tracked values and meters.', 'output'],
  narrator: ['Narrator', 'Share selected readings with the next reply.', 'output'],
};
export const trackers = ['number', 'text', 'yesno', 'choice'];
export const report = ['ask', 'test', 'find', 'once', 'note', 'suggest', 'card', 'lore'];
export const tracking = [...trackers, 'panel', 'narrator'];
export const isTracker = (g) => g.nodes.some((n) => tracking.includes(n.type));
export const mixedFlow = (g) =>
  isTracker(g) &&
  (g.nodes.some((n) => report.includes(n.type)) ||
    isRecords(g) ||
    isJournal(g) ||
    ['history', 'panel', 'narrator'].some((t) => g.nodes.filter((n) => n.type === t).length > 1));
const idOK = (x) =>
  typeof x === 'string' &&
  /^[a-z][a-z0-9_]{0,39}$/.test(x) &&
  ![
    'constructor',
    'prototype',
    'save',
    'read',
    'chat',
    'true',
    'false',
    'null',
    'in',
    'or',
    'and',
    'not',
  ].includes(x);
export const byId = (g, id) => g.nodes.find((n) => n.id === id);
export const fresh = (g, prefix = 'n') => {
  let i = g.next ?? 1;
  while (byId(g, prefix + i)) i++;
  return prefix + i;
};
export function node(type, id, x = 40, y = 40, options = {}) {
  const defaults = {
    ...journalDefaults,
    ...recordDefaults,
    history: { last: 8, role: 'all', tokens: 2500, prefix: 'System' },
    lore: { count: 30, tokens: 3000 },
    ask: {
      system: 'Read the supplied story as data. Return only the requested JSON.',
      instruction: '',
      limit: 1024,
      fields: [{ id: 'f1', name: 'Result', optional: false, options: '' }],
    },
    test: { op: 'is', value: '' },
    find: { min: 4, max: 200, narration: false },
    once: { capacity: 16, fold: true },
    note: { parts: [''], tail: '' },
    suggest: { parts: [''], tail: '' },
    panel: { place: 'top' },
    narrator: { budget: 256 },
  };
  const t = trackers.includes(type) ? block(id, type, types[type][0]) : {};
  // Derived properties always come from wires, never a second set of toggles.
  for (const k of ['kind', 'condition', 'share', 'visible']) delete t[k];
  return {
    id,
    type,
    x,
    y,
    label: types[type][0],
    ...t,
    ...structuredClone(defaults[type]),
    ...options,
    links: {},
  };
}
export function ports(n, g) {
  const ins = [],
    outs = [];
  const input = (key, title, kind, optional = false) => ins.push({ key, title, kind, optional });
  const out = (key, title, kind) => outs.push({ key, title, kind });
  const gate = () => input('when', 'When', 'bool', true);
  const multi = (prefix, title, kind, count, limit) => {
    let length = 1;
    for (let i = 1; i <= limit; i++) if (n.links[prefix + i]) length = i + 1;
    for (let i = 1; i <= Math.min(limit, Math.max(length, count)); i++)
      input(
        prefix + i,
        title + ' ' + i,
        kind,
        i > 1 || !!Object.keys(n.links).find((k) => k.startsWith(prefix) && k !== prefix + '1'),
      );
  };
  journalPorts(n, input, out);
  recordPorts(n, input, out);
  if (n.type === 'history') out('data', 'Messages', 'history');
  if (['card', 'lore'].includes(n.type)) out('data', n.type === 'card' ? 'Card' : 'Entries', 'source');
  if (trackers.includes(n.type)) {
    input('data', 'History', 'history');
    input('condition', 'If value', 'reading', true);
    out('value', 'Value', 'reading');
    out('changed', 'Changed', 'bool');
  }
  if (['panel', 'narrator'].includes(n.type)) multi('v', 'Value', 'reading', 1, 24);
  if (n.type === 'ask') {
    multi('s', 'Source', 'source', 1, 6);
    gate();
    for (const f of n.fields) out(f.id, f.name || 'Answer', 'text');
  }
  if (n.type === 'test') {
    input('value', 'Value', 'text');
    input('other', 'Compare to', 'text', true);
    gate();
    out('yes', 'Yes', 'bool');
    out('no', 'No', 'bool');
  }
  if (n.type === 'find') {
    input('value', 'Excerpt', 'text');
    multi('s', 'Source', 'source', 1, 4);
    gate();
    out('yes', 'Found', 'bool');
    out('text', 'Verified text', 'text');
    out('where', 'Source name', 'text');
  }
  if (n.type === 'once') {
    input('value', 'Value', 'text');
    input('other', 'Different from', 'text', true);
    gate();
    out('yes', 'New', 'bool');
    out('text', 'New value', 'text');
  }
  if (['note', 'suggest'].includes(n.type)) {
    gate();
    n.parts.forEach((s, i) => input('v' + (i + 1), 'Insert ' + (i + 1), 'text', true));
  }
  return { ins, outs };
}
export const endpoint = (id, port) => id + '.' + port;
export function resolve(g, wire) {
  if (typeof wire !== 'string') return;
  const [id, key] = wire.split('.');
  const n = byId(g, id),
    port = n && ports(n).outs.find((p) => p.key === key);
  if (port && wire === endpoint(id, key)) return { node: n, port };
}
export function compatible(g, wire, n, key) {
  const src = resolve(g, wire),
    dst = ports(n, g).ins.find((p) => p.key === key);
  if (!src || !dst || src.node === n) return false;
  const a = src.port.kind,
    b = dst.kind;
  if (a !== b && !(a === 'history' && b === 'source') && !(a === 'reading' && b === 'text')) return false;
  const seen = new Set();
  function cycle(v) {
    if (!v || seen.has(v)) return false;
    seen.add(v);
    return v === n || Object.values(v.links).some((w) => cycle(byId(g, w.split('.')[0])));
  }
  return !cycle(src.node);
}
export function wire(g, from, to, key) {
  const n = byId(g, to);
  if (!from) {
    delete n.links[key];
    return;
  }
  if (!compatible(g, from, n, key)) throw Error('Choose a matching socket that does not create a loop.');
  n.links[key] = from;
}
export function removeLinks(g, id, port) {
  for (const n of g.nodes)
    for (const [k, v] of Object.entries(n.links))
      if (port ? v === endpoint(id, port) : v.startsWith(id + '.')) delete n.links[k];
}
export const nodeHeight = (n) => 61 + 26 * Math.max(ports(n).ins.length, ports(n).outs.length);
export const nodeWidth = 195;
export function order(g) {
  const done = new Set(),
    pending = new Set(),
    list = [];
  function visit(n) {
    if (done.has(n)) return;
    if (!n || pending.has(n)) throw Error('Remove the loop or reconnect the missing card.');
    pending.add(n);
    for (const w of Object.values(n.links)) visit(byId(g, w.split('.')[0]));
    done.add(n);
    pending.delete(n);
    list.push(n);
  }
  g.nodes.forEach(visit);
  return list;
}
export function arrange(g) {
  const columns = [],
    rank = new Map();
  for (const n of order(g)) {
    const r = Math.max(0, ...Object.values(n.links).map((w) => rank.get(w.split('.')[0]) + 1));
    rank.set(n.id, r);
    (columns[r] ??= []).push(n);
  }
  // Fold long, sparse pipelines into adjacent vertical groups.
  // Keep the two paths into Status list distinct when they converge.
  if (isJournal(g) && columns.length === 5) {
    columns[2].push(...columns.splice(3, 1)[0]);
  } else if (columns.length > 4) {
    const packed = [columns[0]];
    for (const col of columns.slice(1, -1)) {
      const last = packed.at(-1);
      if (packed.length > 1 && [...last, ...col].reduce((sum, n) => sum + nodeHeight(n) + 52, 0) <= 700)
        last.push(...col);
      else packed.push([...col]);
    }
    packed.push(columns.at(-1));
    columns.splice(0, columns.length, ...packed);
  }
  const gap = isJournal(g) ? 58 : g.nodes.some((n) => report.includes(n.type)) ? 68 : 22;
  const heights = columns.map((col) => col.reduce((a, n) => a + nodeHeight(n) + gap, 0));
  columns.forEach((col, i) => {
    let y = 32 + (Math.max(...heights) - heights[i]) / 2;
    for (const n of col) {
      n.x = 40 + i * 272;
      n.y = Math.round(y);
      y += nodeHeight(n) + gap;
    }
  });
  return g;
}
export const fieldName = (f) =>
  /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(f.name) &&
  !/^(true|false|null|not|and|or|in|constructor|prototype|api_?key|secret_key|access_token|password|proxy|proxy_password|reverse_proxy|endpoint|custom_url|api_url|base_url)$/i.test(
    f.name,
  )
    ? f.name
    : f.id;
export const optionsOf = (f) =>
  f.options
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
const number = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
export function inspect(g) {
  if (
    !g ||
    g.version !== 2 ||
    !Array.isArray(g.nodes) ||
    g.nodes.length > 48 ||
    !number(g.next ?? 1, 1, 1000000000)
  )
    throw Error('Use up to 48 cards.');
  const issues = [],
    ids = new Set();
  const fail = (n, text) => issues.push({ id: n.id, text: n.label + ' · ' + text });
  for (const n of g.nodes) {
    if (
      typeof n.type !== 'string' ||
      !Object.hasOwn(types, n.type) ||
      !idOK(n.id) ||
      ids.has(n.id) ||
      !Number.isFinite(n.x) ||
      !Number.isFinite(n.y) ||
      typeof n.label !== 'string' ||
      !n.links ||
      typeof n.links !== 'object'
    )
      throw Error('Invalid card data.');
    ids.add(n.id);
    if (
      Math.abs(n.x) > 100000 ||
      Math.abs(n.y) > 100000 ||
      Array.isArray(n.links) ||
      Object.values(n.links).some((w) => typeof w !== 'string')
    )
      throw Error('Invalid card position or connection.');
    if (!n.label.trim()) fail(n, 'Enter a name.');
    if (
      n.type === 'history' &&
      (!number(n.last, 1, 200) ||
        !['assistant', 'user', 'all'].includes(n.role) ||
        !number(n.tokens, 1, 1000000))
    )
      fail(n, 'Choose a history size and token limit.');

    if (n.type === 'history' && typeof n.prefix !== 'string')
      fail(n, 'Enter a command prefix or leave it empty.');
    if (n.type === 'lore' && (!number(n.count, 1, 1000) || !number(n.tokens, 1, 1000000)))
      fail(n, 'Check entry and token limits.');
    if (
      n.type === 'test' &&
      (!['is', 'isnt', 'contains', ...Object.keys(thresholds)].includes(n.op) ||
        (!n.links.other && !n.value.trim()))
    )
      fail(n, 'Set a comparison value.');
    if (n.type === 'test' && Object.hasOwn(thresholds, n.op)) {
      if (resolve(g, n.links.value)?.node.type !== 'number') fail(n, 'Connect a tracked number to Value.');
      if (
        n.links.other
          ? resolve(g, n.links.other)?.node.type !== 'number'
          : !/^[+-]?\d+$/.test(n.value.trim()) || !Number.isSafeInteger(Number(n.value))
      )
        fail(n, 'Use a whole number or connect another tracked number.');
    }
    if (n.type === 'ask') {
      if (typeof n.system !== 'string' || !n.system.trim()) fail(n, 'Enter a system message.');
      if (!n.instruction.trim() || !number(n.limit, 1, 2048))
        fail(n, 'Enter instructions and allow 1–2,048 tokens.');
      if (
        !Array.isArray(n.fields) ||
        !n.fields.length ||
        n.fields.length > 8 ||
        new Set(n.fields.map(fieldName)).size !== n.fields.length ||
        new Set(n.fields.map((f) => f.name.trim().toLowerCase())).size !== n.fields.length ||
        new Set(n.fields.map((f) => f.id)).size !== n.fields.length ||
        n.fields.some(
          (f) =>
            typeof f.id !== 'string' ||
            !/^f[0-9]+$/.test(f.id) ||
            typeof f.options !== 'string' ||
            typeof f.optional !== 'boolean' ||
            !f.name.trim() ||
            /^(constructor|prototype)$/i.test(f.name),
        )
      )
        fail(n, 'Give each answer a unique name.');
    }
    if (n.type === 'find' && (!number(n.min, 1, 4096) || !number(n.max, n.min, 4096)))
      fail(n, 'Check minimum and maximum length.');
    if (n.type === 'once' && !number(n.capacity, 1, 200)) fail(n, 'Remember between 1 and 200 values.');
    if (
      ['note', 'suggest'].includes(n.type) &&
      (!Array.isArray(n.parts) ||
        !n.parts.every((x) => typeof x === 'string') ||
        typeof n.tail !== 'string' ||
        !number(n.parts.length, 1, 8) ||
        (!n.parts.join('').trim() && !n.tail.trim() && !Object.keys(n.links).some((k) => k.startsWith('v'))))
    )
      fail(n, 'Write a message or connect an insert.');
  }
  for (const n of g.nodes) {
    const { ins, outs } = ports(n, g);
    for (const p of ins) if (!p.optional && !n.links[p.key]) fail(n, 'Connect ' + p.title + '.');
    for (const [key, w] of Object.entries(n.links))
      if (!compatible(g, w, n, key)) fail(n, 'Check the connection to ' + key + '.');
    if (outs.length && !g.nodes.some((v) => Object.values(v.links).some((w) => w.startsWith(n.id + '.'))))
      fail(n, 'Connect an output or remove this card.');
    if (
      ['panel', 'narrator'].includes(n.type) &&
      new Set(Object.values(n.links)).size !== Object.keys(n.links).length
    )
      fail(n, 'Select each value once.');
  }
  checkBranches(g, fail);
  if (g.nodes.filter((n) => ['ask', 'yesno', 'choice', 'events'].includes(n.type)).length > 4)
    issues.push({ text: 'Use at most four model questions.' });
  if (!g.nodes.length) return [{ text: 'Add a card to get started.' }];
  if (!g.nodes.some((n) => types[n.type][2] === 'output'))
    issues.push({ text: 'Add an output to finish your flow.' });
  return issues;
}
export const links = (n, kind) =>
  ports(n)
    .ins.filter((p) => p.kind === kind && n.links[p.key])
    .map((p) => n.links[p.key]);

export function blankBoard() {
  const key =
    'flow_' +
    Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) => v.toString(16).padStart(2, '0')).join('');
  return {
    format: 'mors.agent',
    version: '0.2',
    name: 'New flow',
    id: 'studio.' + key,
    key,
    agent_version: '1.0.0',
    description: 'Read the scene and respond to changes.',
    trigger: { phase: 'after', every: 1 },
    extensions: { [extension]: { version: 2, nodes: [] } },
  };
}

export function trackerConfig(g) {
  const get = (type) => g.nodes.find((n) => n.type === type);
  const selected = (type, id) =>
    g.nodes.some((n) => n.type === type && Object.values(n.links).includes(id + '.value'));
  return {
    ...blankFlow(),
    prefix: get('history')?.prefix ?? '',
    title: get('panel')?.label ?? 'Readings',
    place: get('panel')?.place ?? 'top',
    fields: order(g)
      .filter((n) => trackers.includes(n.type))
      .map((n) => ({
        ...block(n.id, n.type, n.label),
        initial: n.initial,
        min: n.min,
        max: n.max,
        options: n.options,
        from: n.from,
        question: n.question,
        condition: n.links.condition?.split('.')[0] || '',
        equals: n.equals,
        share: selected('narrator', n.id),
        visible: selected('panel', n.id),
      })),
  };
}
const cardFields = ['name', 'description', 'personality', 'scenario'];
const ref = (n) => 'input.' + n.id;
const historyInput = (n, id = n.id) => ({
  id,
  from: 'history',
  ...(n.role === 'all' ? {} : { roles: [n.role] }),
  last: n.last,
  tokens: n.tokens,
});
const sourceNodes = (g, n) => links(n, 'source').map((w) => resolve(g, w).node);
function sourcePrompt(n) {
  const input = ref(n);
  if (n.type === 'card') return cardFields.map((f) => '{{ ' + input + '.' + f + ' }}').join('\n');
  return '{{#each row in ' + input + '}}• {{ row' + (n.type === 'history' ? '.text' : '') + ' }}\n{{/each}}';
}
function content(n) {
  return n.type === 'card'
    ? '(' + cardFields.map((f) => 'has(' + ref(n) + '.' + f + ')').join(' or ') + ')'
    : 'len(' + ref(n) + ') > 0';
}
function question(n, sources, render) {
  const fields = n.fields.map(
    (f) =>
      fieldName(f) +
      ' (' +
      (f.optional ? 'optional' : 'required') +
      ' text' +
      (fieldName(f) !== f.name ? ', ' + f.name : '') +
      ')' +
      (optionsOf(f).length ? ' — choose one of ' + optionsOf(f).join(', ') : ''),
  );
  return (
    sources.map((s) => s.label + '\n' + render(s)).join('\n\n') +
    '\n\n' +
    n.instruction +
    '\nReturn only one JSON object. Use these fields, omitting unused optional fields.\n' +
    fields.join('\n')
  );
}
const speech = '“”«»„「」『』';
function matchTemplate(source, value, narration) {
  const test = (x) => '{{#if contains(' + x + ', ' + value + ')}}y{{/if}}';
  if (source.type === 'card') return cardFields.map((f) => test(ref(source) + '.' + f)).join('');
  let body = test(source.type === 'history' ? 'row.text' : 'row');
  if (source.type === 'history' && narration) {
    const cleaned = Array.from(speech).reduce(
      (s, q) => 'replace(' + s + ', ' + quote(q) + ", '\"' )",
      'row.text',
    );
    body =
      '{{#each part in split(' +
      cleaned +
      ", '\"')}}{{#if loop.index % 2 == 0 and contains(part, " +
      value +
      ')}}y{{/if}}{{/each}}';
  }
  return '{{#each row in ' + ref(source) + '}}' + body + '{{/each}}';
}
const joinTests = (...parts) =>
  parts
    .filter(Boolean)
    .map((s) => '(' + s + ')')
    .join(' and ');
// All paths come from checked card IDs. Authored text is never evaluated as Logic.
function compileReport(g, meta, refs = new Map()) {
  const steps = [],
    inputs = [],
    outputs = [],
    variables = [];
  const models = { reader: { hint: 'Read the scene and return only the requested answers as JSON.' } };
  for (const n of order(g)) {
    const { id, type } = n,
      sources = sourceNodes(g, n);
    const read = (k) => refs.get(n.links[k]),
      give = (port, value) => refs.set(endpoint(id, port), value);
    const gate = read('when'),
      value = read('value'),
      other = read('other');
    const condition = gate ? { when: gate } : {};
    if (type === 'history') inputs.push(historyInput(n));
    if (trackers.includes(type)) {
      compileReading({
        field: n,
        history: resolve(g, n.links.data).node,
        key: meta.key,
        steps,
        variables,
        give,
        condition: read('condition'),
      });
    }
    if (type === 'panel' || type === 'narrator') {
      outputs.push(
        liveOutput(
          n,
          links(n, 'reading').map((w) => resolve(g, w).node),
          meta.key,
          outputs.filter((o) => o.kind === 'channel').length,
        ),
      );
    }
    if (type === 'card') inputs.push({ id, from: 'card', fields: cardFields });
    if (type === 'lore')
      inputs.push({ id, from: 'active_lore', optional: true, max_entries: n.count, tokens: n.tokens });
    if (type === 'ask') {
      const history = sources.filter((s) => s.type === 'history'),
        context = sources.filter((s) => s.type !== 'history');
      const when = joinTests(gate, history.map(content).join(' or '), context.map(content).join(' or '));
      steps.push({
        id,
        do: 'ask',
        role: 'reader',
        when,
        system: n.system,
        prompt: question(n, sources, sourcePrompt),
        answer: {
          json: Object.fromEntries(n.fields.map((f) => [fieldName(f), f.optional ? 'text?' : 'text'])),
        },
        max_tokens: n.limit,
      });
      for (const [i, f] of n.fields.entries()) {
        const k = 'answer_' + id + '_' + i;
        steps.push({
          id: k,
          do: 'compute',
          value: 'trim(default(step.' + id + '.value.' + fieldName(f) + ", ''))",
        });
        give(f.id, 'step.' + k + '.value');
      }
    }
    if (type === 'test') {
      const left = resolve(g, n.links.value),
        right = resolve(g, n.links.other);
      const target = other || quote(n.value);
      let comparison;
      if (Object.hasOwn(thresholds, n.op)) {
        comparison = thresholdExpression(n.op, left.node, meta.key, target, right?.node);
      } else if (n.op === 'contains') {
        comparison = 'contains(' + value + ', ' + target + ')';
      } else {
        // Preserve the text of tracked values, even numeric-looking ranks like 01.
        const exact = left.port.kind === 'reading' || right?.port.kind === 'reading';
        const operand = (ref) => (exact ? "('_' ~ " + ref + ')' : ref);
        comparison = operand(value) + (n.op === 'is' ? ' == ' : ' != ') + operand(target);
      }
      steps.push({ id, do: 'compute', ...condition, value: comparison });
      give('yes', 'step.' + id + '.value');
      give('no', 'not step.' + id + '.value');
    }
    if (type === 'find') {
      const when = joinTests(gate, 'len(' + value + ') >= ' + n.min, 'len(' + value + ') <= ' + n.max);
      const checks = sources.map((source, i) => {
        const key = 'match_' + id + '_' + i;
        steps.push({ id: key, do: 'template', when, text: matchTemplate(source, value, n.narration) });
        return 'has(step.' + key + '.text)';
      });
      steps.push({ id, do: 'compute', when: checks.join(' or '), value });
      steps.push({
        id: 'location_' + id,
        do: 'compute',
        when: 'has(step.' + id + '.value)',
        value: checks.reduceRight(
          (rest, c, i) => '(' + c + ' ? ' + quote(sources[i].label) + ' : ' + rest + ')',
          "''",
        ),
      });
      give('text', 'step.' + id + '.value');
      give('yes', 'has(step.' + id + '.value)');
      give('where', 'step.location_' + id + '.value');
    }
    if (type === 'once') {
      const target = 'state.' + meta.key + '.' + id,
        wrap = (v) => (n.fold ? 'lower(' + v + ')' : v);
      variables.push({
        name: id,
        scope: 'chat',
        type: 'list',
        items: { type: 'text' },
        max: n.capacity,
        default: [],
      });
      steps.push({
        id,
        do: 'set',
        target,
        when: joinTests(
          gate,
          'len(' + value + ') > 0',
          other && wrap(value) + ' != ' + wrap(other),
          wrap(value) + ' not in ' + target,
        ),
        value: 'slice(push(' + target + ', ' + wrap(value) + '), -' + n.capacity + ')',
      });
      give('yes', 'step.' + id + '.applied > 0');
      const stored = 'stored_' + id;
      steps.push({ id: stored, do: 'compute', when: 'step.' + id + '.applied > 0', value });
      give('text', 'step.' + stored + '.value');
    }
    if (type === 'note' || type === 'suggest') {
      const parts = n.parts
        .flatMap((str, i) => [quote(str), read('v' + (i + 1))])
        .filter(Boolean)
        .concat(quote(n.tail));
      outputs.push({
        id,
        ...condition,
        ...(type === 'note'
          ? { kind: 'note', text: '{{ ' + parts.join(' ~ ') + ' }}' }
          : { kind: 'choices', label: n.label, items: '[' + parts.join(' ~ ') + ']' }),
      });
    }
  }
  if (!steps.length) steps.push({ id: 'ready', do: 'compute', value: 'true' });
  return {
    ...meta,
    requires: { profiles: ['core'], ...(variables.length ? { state: 'S2' } : {}) },
    ...(variables.length ? { state: { variables } } : {}),
    ...(steps.some((s) => s.do === 'ask') ? { models } : {}),
    inputs,
    steps,
    outputs,
  };
}
export function boardProblems(doc) {
  try {
    const g = doc.extensions[extension],
      issues = inspect(g);
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(doc.key))
      issues.push({ text: 'Use a storage key starting with a lowercase letter.' });
    if (!number(doc.trigger.every ?? 1, 1, 1000)) issues.push({ text: 'Run every 1–1,000 replies.' });
    if (
      doc.trigger.phase !== 'after' ||
      Object.keys(doc.trigger).some((k) => !['every', 'phase'].includes(k))
    )
      issues.push({ text: 'Use an after-reply trigger.' });
    if (!issues.length && isTracker(g))
      issues.push(...flowProblems(trackerConfig(g)).map((text) => ({ text })));
    if (!isTracker(g) || mixedFlow(g))
      for (const n of g.nodes) {
        if (
          /\{\{|\}\}/.test(
            JSON.stringify([
              n.label,
              n.value,
              n.instruction,
              n.question,
              n.options,
              n.prefix,
              n.equals,
              n.system,
              n.tail,
              n.parts,
              n.fields?.map((f) => [f.name, f.options]),
            ]),
          )
        )
          issues.push({ id: n.id, text: 'Use plain text without template delimiters.' });
      }
    return issues;
  } catch (e) {
    return [{ text: e.message }];
  }
}
export function buildBoard(doc) {
  const g = doc.extensions[extension];
  const meta = Object.fromEntries(
    ['format', 'version', 'name', 'id', 'key', 'description', 'agent_version', 'trigger', 'details']
      .filter((k) => Object.hasOwn(doc, k))
      .map((k) => [k, doc[k]]),
  );
  if (boardProblems(doc).length) return { ...meta, extensions: { [extension]: g }, steps: [] };
  let out;
  const split = branches(g);
  if (split.mixed) out = compose(split, meta, historyInput, fieldName, compileReport);
  else if (isJournal(g)) out = compileJournal(g, meta, historyInput);
  else if (isRecords(g)) out = compileRecords(g, meta, historyInput, fieldName);
  else if (isTracker(g) && !mixedFlow(g)) {
    const f = trackerConfig(g);
    out = { ...newFlow(f, doc.key, doc.name, doc.description), ...meta };
    out.inputs[0] = historyInput(
      g.nodes.find((n) => n.type === 'history'),
      'recent',
    );
    out.outputs[0].budget = g.nodes.find((n) => n.type === 'narrator')?.budget ?? 256;
  } else out = compileReport(g, meta);
  out.extensions = { ...out.extensions, [extension]: g };
  return out;
}
export function editable(doc) {
  try {
    if (!doc.extensions?.[extension] || boardProblems(doc).length) return false;
    return sameProgram(doc, buildBoard(doc));
  } catch {
    return false;
  }
}
// Offer copies of known pre-board examples. Never infer a graph from a
// matching name, agent ID or source text that has been edited by hand.
export function visualCopy(doc) {
  if (sameProgram(doc, guard)) return guardBoard();
  if (sameProgram(doc, lucien())) return lucienBoard();
}
export function lostBoard() {
  const doc = blankBoard(),
    g = doc.extensions[extension];
  Object.assign(doc, {
    name: 'Lost & found',
    key: 'lost_found_flow',
    id: 'studio.lost_found_flow',
    description:
      'Track belongings by owner. Resolve a clear reference locally, keep the previous place and record the time of a move.',
  });
  const add = (type, id, options = {}, inputs = {}) => {
    g.nodes.push(node(type, id, 0, 0, options));
    for (const [key, source] of Object.entries(inputs)) wire(g, source, id, key);
  };
  add('history', 'recent', { last: 2 });
  add('scene', 'scene');
  add(
    'ask',
    'extract',
    {
      label: 'Identify an item',
      limit: 128,
      instruction:
        'Find one clearly named belonging, its owner and confirmed location. Keep distinctive words such as colour or material. Ignore guesses, questions and ambiguous references.',
      fields: ['item', 'owner', 'location'].map((name, i) => ({
        id: 'f' + (i + 1),
        name,
        options: '',
        optional: true,
      })),
    },
    { s1: 'recent.data' },
  );
  add(
    'match',
    'locate',
    { label: 'Left it here', cues: 'I left\nhere' },
    { data: 'recent.data', set: 'scene.place' },
  );
  add(
    'records',
    'items',
    {
      label: 'Belongings',
      titleName: 'Item',
      groupName: 'Owner',
      valueName: 'Location',
      priorName: 'Previous location',
      timeName: 'Last moved at',
    },
    {
      title: 'extract.f1',
      group: 'extract.f2',
      value: 'extract.f3',
      update: 'locate.update',
      stamp: 'scene.clock',
    },
  );
  add('table', 'display', { label: 'Lost & found', showPrevious: true }, { rows: 'items.rows' });
  arrange(g);
  return buildBoard(doc);
}
export function lostTurns() {
  const turn = (place, clock, reply, user = '', answers = {}) => ({
    player: 'Lea',
    speaker: 'Ada',
    place,
    clock,
    reply,
    user,
    answers: { extract: answers },
  });
  return [
    turn('Cabin', '07:00', 'Lea kept the silver compass in the cabin.', '', {
      f1: 'Silver compass',
      f2: 'Lea',
      f3: 'Cabin',
    }),
    turn('Cabin', '07:00', 'Lea kept the brass compass in the cabin.', '', {
      f1: 'Brass compass',
      f2: 'Lea',
      f3: 'Cabin',
    }),
    turn('Dock', '08:15', 'Ada looks around.', 'I left my compass here.'),
    turn('Dock', '08:15', 'Ada looks around.', 'I left my silver compass here.'),
    { ...turn('Dock', '09:40', ''), edit: 'R1', newValue: 'Harbour office' },
  ];
}
export function lucienBoard() {
  const doc = lucien(),
    f = flowSource(doc);
  const g = { version: 2, nodes: [node('history', 'recent', 0, 0, { prefix: f.prefix })] };
  const panel = node('panel', 'panel', 0, 0, { label: f.title, place: f.place }),
    share = node('narrator', 'share');
  for (const field of f.fields) {
    const { kind, id, label, initial, min, max, options, from, question, equals } = field;
    const n = node(kind, id, 0, 0, { label, initial, min, max, options, from, question, equals });
    g.nodes.push(n);
    wire(g, 'recent.data', n.id, 'data');
    if (field.condition) wire(g, field.condition + '.value', n.id, 'condition');
  }
  g.nodes.push(panel, share);
  for (const target of [panel, share])
    f.fields
      .filter((f) => (target === panel ? f.visible : f.share))
      .forEach((f, i) => wire(g, f.id + '.value', target.id, 'v' + (i + 1)));
  doc.extensions[extension] = arrange(g);
  return buildBoard(doc);
}
export function alertBoard() {
  const doc = lucienBoard(),
    g = doc.extensions[extension];
  doc.name = 'Lucien · Trust alert';
  doc.key = 'lucien_alert';
  doc.id = 'studio.lucien_alert';
  doc.description =
    'Track five readings, share them with the narrator and notify the player when Идрис reaches 20. No model calls.';
  g.nodes.push(
    node('test', 'threshold', 0, 0, { label: 'Trust reaches 20', op: 'rising', value: '20' }),
    node('note', 'alert', 0, 0, {
      label: 'Trust milestone',
      parts: ['Идрис · Доверие выросло до '],
      tail: '!',
    }),
  );
  wire(g, 'idris.value', 'threshold', 'value');
  wire(g, 'threshold.yes', 'alert', 'when');
  wire(g, 'idris.value', 'alert', 'v1');
  arrange(g);
  return buildBoard(doc);
}
export function guardBoard() {
  const g = { version: 2, nodes: [] };
  function add(type, id, label, options, connections = {}) {
    const n = node(type, id, 0, 0, { label, ...options });
    g.nodes.push(n);
    for (const [key, from] of Object.entries(connections)) wire(g, from, id, key);
  }
  const ask = guard.steps[0];
  add('history', 'replies', 'Narration', { role: 'assistant', last: 3 });
  add('card', 'card', 'Character card');
  add('lore', 'lore', 'Active lore');
  add(
    'ask',
    'check',
    'Check continuity',
    {
      system: ask.system,
      instruction:
        ask.prompt.slice(ask.prompt.indexOf('The card and lore'), ask.prompt.indexOf('For error only:')) +
        'Only for error, copy quote from the narration and fact from the card or lore. Use exact phrases of 4–200 characters without translation.',
      fields: ['verdict', 'quote', 'fact'].map((name, i) => ({
        name,
        id: 'f' + (i + 1),
        optional: i > 0,
        options: i ? '' : 'speech, changed, unclear, consistent, error',
      })),
    },
    { s1: 'card.data', s2: 'lore.data', s3: 'replies.data' },
  );
  add('test', 'verdict', 'A contradiction?', { value: 'error' }, { value: 'check.f1' });
  add(
    'find',
    'witness',
    'Check narration',
    { narration: true },
    { value: 'check.f2', s1: 'replies.data', when: 'verdict.yes' },
  );
  add(
    'find',
    'canon',
    'Check the fact',
    {},
    { value: 'check.f3', s1: 'card.data', s2: 'lore.data', when: 'witness.yes' },
  );
  add('once', 'seen', 'Skip repeats', {}, { value: 'canon.text', other: 'witness.text', when: 'canon.yes' });
  const parts = ['Possible contradiction\nNarration · «', '»\n', ' · «'];
  add(
    'note',
    'warning',
    'Warn the player',
    { parts, tail: '»' },
    { when: 'seen.yes', v1: 'witness.text', v2: 'canon.where', v3: 'canon.text' },
  );
  add(
    'suggest',
    'correction',
    'Suggested correction',
    {
      parts: ['(OOC: Please check «', '» against the established fact «'],
      tail: '» and keep the scene consistent.)',
    },
    { when: 'seen.yes', v1: 'witness.text', v2: 'canon.text' },
  );
  return buildBoard({ ...structuredClone(guard), extensions: { [extension]: arrange(g) } });
}

// Rehearsal never runs imported programs or calls a provider. Interpret only the
// checked card vocabulary and accept sample answers by stable socket identity.
export function guardTurns() {
  const reply = 'The iron gate stood open.',
    fact = 'The gate is sealed with wax.';
  return Array.from({ length: 6 }, (_, i) => ({
    user: '',
    reply: ['Ada walks up the hill.', 'She stops by the wall.', reply][i % 3],
    card: 'Ada is a lighthouse keeper.',
    lore: fact,
    answers: { check: { f1: 'error', f2: reply, f3: fact } },
  }));
}
function excerpts(n, turn, rows) {
  if (n.type === 'card') return [turn.card || ''];
  if (n.type === 'history') return readHistory(rows, historyInput(n)).map((m) => m.text);
  const result = [];
  let budget = n.tokens;
  const list = (turn.lore || '')
    .split('\n')
    .filter((x) => x.trim())
    .slice(0, n.count);
  for (const line of list) {
    budget -= Math.ceil(Array.from(line).length / 4);
    if (budget < 0) break;
    result.push(line);
  }
  return result;
}
export function rehearse(doc, turns) {
  const g = doc.extensions[extension],
    issues = boardProblems(doc);
  if (issues.length) throw Error(issues[0].text);
  if (!editable(doc)) throw Error('The saved steps do not match these cards.');
  const split = branches(g);
  if (split.mixed) return previewBranches(doc, split, turns, fieldName, previewCore);
  if (isJournal(g)) return previewJournal(buildBoard(doc), g, turns);
  if (isRecords(g)) return previewRecords(buildBoard(doc), g, turns, fieldName);
  if (isTracker(g) && !mixedFlow(g)) return tryFlow(doc, turns);
  return previewCore(doc, g, turns);
}
function previewCore(doc, g, turns, withWires = false) {
  let readings = [];
  if (isTracker(g)) {
    const generated = newFlow(trackerConfig(g), doc.key, doc.name, doc.description);
    generated.trigger = doc.trigger;
    const sources = new Map(
      g.nodes
        .filter((n) => trackers.includes(n.type))
        .map((n) => {
          const source = resolve(g, n.links.data).node;
          return [n.id, { history: historyInput(source), prefix: source.prefix }];
        }),
    );
    readings = tryFlow(generated, turns, sources);
  }
  const rows = [],
    memory = {},
    sorted = order(g);
  return turns.map((turn, i) => {
    if (turn.user) rows.push({ role: 'user', text: turn.user });
    rows.push({ role: 'assistant', text: turn.reply || '' });
    const snapshot = readings[i];
    const traces = {},
      data = new Map(),
      outputs = [],
      requests = { ...snapshot?.requests },
      scheduled = (i + 1) % (doc.trigger.every || 1) === 0;
    for (const n of sorted) {
      const { id, type } = n,
        read = (k) => data.get(n.links[k]),
        give = (port, v) => data.set(endpoint(id, port), v);
      const v = read('value'),
        other = read('other'),
        sources = sourceNodes(g, n);
      if (!scheduled) {
        traces[id] = 'Waiting for reply ' + (Math.floor(i / doc.trigger.every) + 1) * doc.trigger.every;
        continue;
      }
      if (Object.values(n.links).some((w) => !data.has(w)) || (n.links.when && !read('when'))) {
        traces[id] = 'Skipped';
        continue;
      }
      if (types[type][2] === 'source') {
        const list = excerpts(n, turn, rows);
        give('data', list);
        traces[id] = list.filter(Boolean).length + ' read';
      } else if (trackers.includes(type)) {
        const current = snapshot.values[id];
        give('value', String(current));
        give('changed', snapshot.before[id] !== current);
        traces[id] = String(current);
      } else if (type === 'narrator' || type === 'panel') {
        traces[id] = type === 'panel' ? 'Displayed' : 'Shared';
      } else if (type === 'ask') {
        const available = (list) =>
          !list.length || list.some((s) => data.get(s.id + '.data').some((x) => x.trim()));
        if (
          !available(sources.filter((s) => s.type === 'history')) ||
          !available(sources.filter((s) => s.type !== 'history'))
        ) {
          traces[id] = 'Missing source';
          continue;
        }
        requests[id] = question(n, sources, (s) =>
          data
            .get(s.id + '.data')
            .map((str) => (s.type === 'card' ? '' : '• ') + str)
            .join('\n'),
        );
        const answers = turn.answers?.[id] || {};
        if (n.fields.some((f) => !f.optional && !answers[f.id]?.trim())) {
          traces[id] = 'Needs sample answer';
          continue;
        }
        for (const f of n.fields) give(f.id, (answers[f.id] || '').trim());
        traces[id] = 'Simulated';
      } else if (type === 'test') {
        const target = other ?? n.value;
        const prior = snapshot?.before[resolve(g, n.links.value).node.id];
        const pass = Object.hasOwn(thresholds, n.op)
          ? meetsThreshold(
              n.op,
              prior,
              Number(v),
              target,
              snapshot.before[resolve(g, n.links.other)?.node.id],
            )
          : n.op === 'contains'
            ? v.includes(target)
            : n.op === 'is'
              ? v === target
              : v !== target;
        give('yes', pass);
        give('no', !pass);
        traces[id] = pass ? 'Yes' : 'No';
      } else if (type === 'find') {
        const length = Array.from(v).length;
        const found =
          length >= n.min &&
          length <= n.max &&
          sources.find((s) =>
            data
              .get(s.id + '.data')
              .some((line) =>
                n.narration && s.type === 'history'
                  ? line.split(/["“”«»„「」『』]/).some((part, j) => j % 2 === 0 && part.includes(v))
                  : line.includes(v),
              ),
          );
        if (found) {
          give('yes', true);
          give('text', v);
          give('where', found.label);
        }
        traces[id] = found ? 'Found' : 'No match';
      } else if (type === 'once') {
        const fold = (x) => (n.fold ? x.toLowerCase() : x),
          key = fold(v),
          seen = memory[id] ?? [];
        if (!key || (other != null && key === fold(other)) || seen.includes(key)) {
          traces[id] = seen.includes(key) ? 'Repeated' : 'Filtered';
          continue;
        }
        memory[id] = [...seen, key].slice(-n.capacity);
        give('yes', true);
        give('text', v);
        traces[id] = 'Saved';
      } else {
        const text = n.parts.map((s, i) => s + (read('v' + (i + 1)) ?? '')).join('') + n.tail;
        outputs.push({ id, type, text });
        traces[id] = 'Shown';
      }
    }
    return {
      ...snapshot,
      ...(withWires && { wires: data }),
      traces,
      requests,
      outputs,
      memory: structuredClone(memory),
      scheduled,
    };
  });
}
