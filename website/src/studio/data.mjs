// SPDX-License-Identifier: Apache-2.0
import {
  computed,
  calculationOrder,
  noRight,
  historical,
  triggers,
  validSearch,
  scanning,
} from './calculations.mjs';
import { checkStory } from './story-engine.mjs';
// Editor settings are constants. Hosts only need the standard Memory and Panels profiles.
export const titleKey = (s) => (s?.free ? 'title' : 'task');
export const kinds = {
  text: 'Text',
  number: 'Number · whole',
  boolean: 'Yes or no',
  choice: 'Choice',
  date: 'Story date',
  list: 'List of text',
  object: 'Object',
};
export const origins = {
  calculated: 'Calculation · read only',
  both: 'Model · create and update',
  add: 'Model · create only',
  update: 'Model · update only',
  manual: 'Manual or rules only',
  speaker: 'Latest speaker',
  scene_date: 'Scene date',
  scene_clock: 'Scene clock',
  place: 'Scene location',
};
export const sceneKeys = [
  'scene_day',
  'scene_date',
  'scene_clock',
  'place',
  'uzvar_scene_clock',
  'uzvar_place',
];
export const automatic = (f) => ['scene_date', 'scene_clock', 'place', 'speaker'].includes(f.write);
export const allowed = (f, event) => f.write === 'both' || f.write === event;
export const simple = (f) => !['list', 'object'].includes(f.type);
export const extraInputs = {
  player_name: { label: 'Player name' },
  turn: { label: 'Story turn (from 0)', type: 'number' },
  player_line: { label: 'Latest player line' },
  exchange: { label: 'Latest message' },
  speaker: { label: 'Latest speaker' },
  scene_date: { label: 'Scene date' },
  scene_clock: { label: 'Scene clock' },
  place: { label: 'Scene location' },
};
export function operands(fields, c) {
  const type = (f) => (f.options ? 'choice' : f.type === 'boolean' || f.type === 'number' ? f.type : 'text');
  const f = fields[c.field];
  if (!f || f.options || noRight(c)) return {};
  return Object.fromEntries(
    Object.entries(fields)
      .filter(([k, b]) => k !== c.field && simple(b) && type(b) === type(f))
      .map(([k, b]) => [k, b.label]),
  );
}
export function copySources(fields, key) {
  const f = fields[key];
  if (!f || f.options || !simple(f)) return {};
  const now = operands({ ...fields, ...extraInputs }, { field: key });
  const prior = Object.fromEntries(
    Object.entries(fields)
      .filter(([k]) => k === key || Object.hasOwn(now, k))
      .map(([k, item]) => ['prior_' + k, 'Previous · ' + item.label]),
  );
  return { ...now, ...prior };
}
export const conditionsFor = (rule) => [
  ...rule.conditions,
  ...(rule.groups ?? []).flatMap((g) => g.conditions),
];
export const actionsFor = (rule) => [rule, ...(rule.actions ?? [])];
export const choicesFor = (source) =>
  Object.fromEntries((source.collections ?? []).map((c) => [c.id, c.name]));
export function upgrade(source) {
  source.version = 2;
  source.schema = {};
  source.collections = [];
  source.response = {
    create: true,
    update: true,
    quote: 'strict',
    limit: 3,
    capacity: source.generic ? 100 : 300,
    unique: source.generic ? [] : ['who', 'task', 'to'],
    context: '',
    evidence: true,
    shareScene: false,
  };
  if (!source.generic)
    source.schema = { who: { max: 90, required: true }, to: { max: 90 }, due: { max: 140 } };
  return source;
}
export function normalizeFields(source, raw) {
  return Object.fromEntries(
    Object.entries(raw).map(([k, f]) => {
      const type = f.type ?? (f.options ? 'choice' : 'text');
      const write = ['note', 'pin', 'reminder'].includes(k) ? 'manual' : 'both';
      return [k, { type, write, required: k === titleKey(source), max: 320, ...f, ...source.schema?.[k] }];
    }),
  );
}
export function defaultValue(f) {
  if (f.default !== undefined) return f.default;
  if (f.options) return Object.keys(f.options)[0];
  if (f.type === 'boolean') return false;
  if (f.type === 'number') return 0;
  if (f.type === 'list') return [];
  if (f.type === 'object') return Object.fromEntries(f.properties.map((k) => [k, '']));
  return '';
}
export const displayValue = (v) =>
  Array.isArray(v)
    ? v.join(', ')
    : v && typeof v === 'object'
      ? Object.entries(v)
          .map(([k, x]) => k + ' · ' + x)
          .join(' / ')
      : v === true
        ? 'Yes'
        : v === false
          ? 'No'
          : String(v ?? '');
const object = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const within = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
export const propertyName = (k) =>
  typeof k === 'string' &&
  /^[a-z][a-z0-9_]{0,30}$/.test(k) &&
  !/^(?:constructor|prototype|api_?key|secret_key|access_token|password|proxy|proxy_password|reverse_proxy|endpoint|custom_url|api_url|base_url)$/.test(
    k,
  );
export function valueOK(f, v) {
  if (f.options) return typeof v === 'string' && Object.hasOwn(f.options, v);
  if (f.type === 'number') return Number.isSafeInteger(v);
  if (f.type === 'boolean') return typeof v === 'boolean';
  if (f.type === 'list')
    return (
      Array.isArray(v) &&
      v.length <= f.count &&
      v.every((x) => typeof x === 'string' && x.trim() && !/[\r\n]/.test(x) && Array.from(x).length <= f.max)
    );
  if (f.type === 'object')
    return (
      object(v) &&
      Object.keys(v).length === f.properties.length &&
      f.properties.every((k) => typeof v[k] === 'string' && Array.from(v[k]).length <= f.max)
    );
  return typeof v === 'string' && Array.from(v).length <= f.max;
}
export const modelFields = (fields) =>
  Object.fromEntries(Object.entries(fields).filter(([, f]) => allowed(f, 'add') || allowed(f, 'update')));
export function allowedOps(f) {
  if (f.type === 'number') return { is: 'is', not: 'is not', lt: 'less than', gt: 'greater than' };
  if (f.type === 'boolean' || f.options) return { is: 'is', not: 'is not' };
  if (f.type === 'list') return { contains: 'contains', empty: 'is empty' };
  return {
    is: 'is',
    not: 'is not',
    contains: 'contains',
    empty: 'is empty',
    before: 'earlier than (HH:MM)',
    after: 'later than (HH:MM)',
  };
}
export function draftFields(k, f) {
  if (computed(f)) return [];
  const base = { key: k, label: f.label };
  if (f.options) return [{ ...base, type: 'select', options: f.options }];
  if (f.type === 'boolean') return [{ ...base, type: 'toggle' }];
  if (f.type === 'object')
    return f.properties.map((p, i) => ({
      key: k + '_' + p,
      type: 'text',
      label: f.label + ' · ' + p,
      max: f.max,
      required: false,
    }));
  if (f.type === 'list')
    return [
      {
        ...base,
        type: 'text',
        max: Math.min(65536, (f.max + 1) * f.count),
        help: 'One item per line. Up to ' + f.count + ' items.',
      },
    ];
  return [
    {
      ...base,
      type: 'text',
      max: f.type === 'number' ? 17 : f.max,
      required: f.required,
      ...(f.type === 'number' ? { help: 'Enter a whole number.' } : {}),
    },
  ];
}
export function checkConfig(s, fields, optionsOK) {
  const cfg = s.response;
  if (
    !object(cfg) ||
    !object(s.schema) ||
    !Array.isArray(s.collections) ||
    s.collections.length > 12 ||
    !within(cfg.limit, 4) ||
    !within(cfg.capacity, 300) ||
    !['strict', 'excerpt', 'whole'].includes(cfg.quote) ||
    ![cfg.create, cfg.update, cfg.evidence, cfg.shareScene].every((x) => typeof x === 'boolean') ||
    (!cfg.create && !cfg.update) ||
    !Array.isArray(cfg.unique) ||
    cfg.unique.some((k) => !Object.hasOwn(fields, k) || !simple(fields[k])) ||
    !['', ...s.collections.map((c) => c?.id)].includes(cfg.context)
  )
    return ['Invalid response settings.'];
  for (const [k, v] of Object.entries(s.schema)) {
    if (
      !object(v) ||
      !Object.hasOwn(fields, k) ||
      Object.hasOwn(s.extra, k) ||
      Object.keys(v).some(
        (name) => !['share', 'label', 'max', 'required', 'write', 'default', 'updateRequired'].includes(name),
      )
    )
      return ['Invalid built-in field settings.'];
  }
  try {
    calculationOrder(fields);
  } catch (error) {
    return [error.message];
  }
  for (const [k, f] of Object.entries(fields)) {
    if (
      (!Object.hasOwn(kinds, f.type) && f.type !== 'flag') ||
      typeof f.label !== 'string' ||
      !f.label.trim() ||
      f.label.length > 64 ||
      !Object.hasOwn(origins, f.write) ||
      (!['text', 'date'].includes(f.type) && automatic(f)) ||
      (f.readable !== undefined && (!computed(f) || typeof f.readable !== 'boolean')) ||
      (['note', 'pin', 'reminder'].includes(k) && f.write !== 'manual') ||
      (f.share !== undefined && (typeof f.share !== 'boolean' || ['pin', 'note'].includes(k))) ||
      (k === titleKey(s) && (!f.required || !allowed(f, 'add'))) ||
      typeof f.required !== 'boolean' ||
      (f.updateRequired !== undefined &&
        (typeof f.updateRequired !== 'boolean' || (f.updateRequired && !allowed(f, 'update')))) ||
      !within(f.max, 3000) ||
      (f.type === 'list' && (!within(f.count, 32) || f.max * f.count > 30000)) ||
      (f.type === 'object' &&
        (!Array.isArray(f.properties) ||
          !within(f.properties.length, 6) ||
          !f.properties.every(propertyName) ||
          new Set(f.properties).size !== f.properties.length)) ||
      (['choice', 'flag'].includes(f.type) ? !optionsOK(f.options) : f.options !== undefined) ||
      !valueOK(f, defaultValue(f))
    )
      return ['Invalid data field ' + k + '.'];
  }
  if (Object.entries(fields).flatMap(([k, f]) => draftFields(k, f)).length > 24)
    return ['The record editor has room for 24 inputs.'];
  const all = { ...fields, ...extraInputs };
  const assignment = (a) =>
    object(a) &&
    typeof a.target === 'string' &&
    a.target !== titleKey(s) &&
    Object.hasOwn(fields, a.target) &&
    simple(fields[a.target]) &&
    !computed(fields[a.target]) &&
    (a.from === undefined ||
      (typeof a.from === 'string' && Object.hasOwn(copySources(fields, a.target), a.from))) &&
    (a.add === undefined || (a.add === true && fields[a.target].type === 'number')) &&
    typeof a.value === 'string' &&
    a.value.length <= 3000 &&
    (!fields[a.target].options || Object.hasOwn(fields[a.target].options, a.value));
  const group = (g) =>
    object(g) &&
    ['all', 'any'].includes(g.mode) &&
    Array.isArray(g.conditions) &&
    within(g.conditions.length, 12) &&
    g.conditions.every((c) => {
      if (!object(c) || typeof c.field !== 'string' || !Object.hasOwn(all, c.field)) return false;
      const f = all[c.field];
      return (
        f.type !== 'object' &&
        typeof c.op === 'string' &&
        (Object.hasOwn(allowedOps(f), c.op) || (Object.hasOwn(fields, c.field) && historical(c))) &&
        typeof c.value === 'string' &&
        c.value.length <= 3000 &&
        (c.other === undefined ||
          (typeof c.other === 'string' && Object.hasOwn(operands(all, c), c.other))) &&
        (historical(c) || !f.options || Object.hasOwn(f.options, c.value))
      );
    });
  const validId = (id) => typeof id === 'string' && /^set[1-9]\d?$/.test(id);
  if (new Set(s.collections.map((c) => c?.id)).size !== s.collections.length)
    return ['Duplicate collection ID.'];
  for (const c of s.collections) {
    if (
      !group(c) ||
      c.always !== undefined ||
      c.groups !== undefined ||
      c.actions !== undefined ||
      c.conditions.some(
        (cond) =>
          historical(cond) ||
          !Object.hasOwn(fields, cond.field) ||
          (cond.other !== undefined && !Object.hasOwn(fields, cond.other)),
      ) ||
      !validId(c.id) ||
      typeof c.name !== 'string' ||
      !c.name.trim() ||
      c.name.length > 64 ||
      !within(c.limit, 300) ||
      !['recent', 'oldest', 'relevance'].includes(c.sort) ||
      typeof c.boost !== 'boolean'
    )
      return ['Invalid collection.'];
  }
  for (const r of s.rules) {
    if (
      !group(r) ||
      (r.always !== undefined && typeof r.always !== 'boolean') ||
      !assignment(r) ||
      typeof r.enabled !== 'boolean' ||
      typeof r.title !== 'string' ||
      !r.title.trim() ||
      r.title.length > 80 ||
      !['add', 'update', 'change', 'idle', ...Object.keys(triggers)].includes(r.when) ||
      !validSearch(r, fields) ||
      (scanning(r) && conditionsFor(r).some(historical)) ||
      (scanning(r) && actionsFor(r).some((a) => a.from?.startsWith('prior_'))) ||
      !Array.isArray(r.groups ?? []) ||
      (r.groups ?? []).length > 4 ||
      (!r.groups?.every((g) => group(g) && g.always === undefined && g.groups === undefined) &&
        r.groups !== undefined) ||
      !Array.isArray(r.actions ?? []) ||
      (r.actions ?? []).length > 5 ||
      (!r.actions?.every(assignment) && r.actions !== undefined) ||
      new Set(actionsFor(r).map((a) => a.target)).size !== actionsFor(r).length ||
      (r.scope !== undefined && r.scope !== '' && !s.collections.some((c) => c.id === r.scope))
    )
      return ['Invalid visual rule.'];
  }
  const storyError = checkStory(s, fields);
  if (storyError) return [storyError];
  const problems = [];
  for (const r of [...s.collections, ...s.rules]) {
    if (
      (!r.always &&
        conditionsFor(r).some(
          (c) =>
            !noRight(c) &&
            !c.other &&
            (!c.value.trim() ||
              (['before', 'after'].includes(c.op) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(c.value)) ||
              (all[c.field].type === 'number' && !Number.isSafeInteger(Number(c.value))) ||
              (all[c.field].type === 'boolean' && !['true', 'false'].includes(c.value))),
        )) ||
      (r.target &&
        actionsFor(r).some(
          (a) =>
            !a.from &&
            (!a.value.trim() ||
              !valueOK(fields[a.target], literal(fields[a.target], a.value)) ||
              (fields[a.target].type === 'boolean' && !['true', 'false'].includes(a.value))),
        ))
    )
      problems.push('Complete the values in ' + (r.title || r.name) + '.');
  }
  return problems;
}
export const literal = (f, v) => (f.type === 'number' ? Number(v) : f.type === 'boolean' ? v === 'true' : v);
export function contractText(source, fields) {
  const cfg = source.response;
  const lines = [
    'Return only JSON with a changes array of at most ' +
      cfg.limit +
      ' items. Return {"changes":[]} if nothing changed.',
  ];
  const examples = {};
  for (const op of ['add', 'update']) {
    if (!(op === 'add' ? cfg.create : cfg.update)) continue;
    const keys = Object.entries(fields).filter(([, f]) => allowed(f, op));
    const required = keys.filter(([, f]) => (op === 'add' ? f.required : f.updateRequired)).map(([k]) => k);
    const eg = { op, ...(op === 'update' ? { id: 'R1' } : {}) };
    for (const [k, f] of keys) {
      if (
        required.includes(k) ||
        (source.free && f.write !== 'manual' && (op === 'add' || !required.length)) ||
        k === 'status' ||
        (op === 'add' && ['who', 'to', 'due'].includes(k))
      ) {
        const sample = source.generic
          ? {}
          : { task: 'Bring the brass key', who: 'Ada', to: 'Lea', due: 'at dawn' };
        if (f.type === 'list' && required.includes(k)) {
          eg[k] = ['A'.slice(0, f.max)];
          continue;
        }
        if (f.type === 'object' && required.includes(k)) {
          eg[k] = { ...defaultValue(f), [f.properties[0]]: 'A' };
          continue;
        }
        eg[k] = f.options
          ? op === 'update' && k === 'status'
            ? 'kept'
            : defaultValue(f)
          : ['text', 'date'].includes(f.type)
            ? Array.from(sample[k] || f.label)
                .slice(0, f.max)
                .join('')
            : defaultValue(f);
      }
    }
    eg.quote =
      op === 'add'
        ? source.generic
          ? 'A new detail emerges.'
          : 'I promise to bring the key at dawn.'
        : source.generic
          ? 'The situation has changed.'
          : 'Ada gave Lea the key.';
    examples[op] = eg;
    lines.push(
      (op === 'add'
        ? 'Create with op "add" and no id.'
        : 'Update with op "update" and an exact listed id. Omitted fields keep their values.') +
        ' Allowed fields: ' +
        (keys.map(([k]) => k).join(', ') || 'none') +
        '. Required fields: ' +
        ['op', 'quote', ...(op === 'update' ? ['id'] : []), ...required].join(', ') +
        '.',
    );
  }
  lines.push(
    'Each change needs a quote of up to 400 characters from one of the two latest messages. ' +
      {
        strict: 'Copy at least three consecutive words or the entire message.',
        whole: 'Copy the entire message.',
        excerpt: 'Copy an exact excerpt.',
      }[cfg.quote],
  );
  lines.push(
    'Examples of the response shape only. Never copy example content. ' +
      JSON.stringify(Object.values(examples).map((c) => ({ changes: [c] }))),
  );
  return { instructions: lines.join('\n'), examples };
}
