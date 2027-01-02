// SPDX-License-Identifier: Apache-2.0
// Test data belongs to the editor session. It never lives in memory.data or the export.
import { historical, eventKinds, scanning } from '../../src/studio/calculations.mjs';
import { replayWorkflow } from './replay.mjs';
import { conditionsFor, extraInputs, titleKey } from '../../src/studio/data.mjs';
import { checkGroup, blankRow, fieldMap, testRules, fold, matchesCondition, modelField } from '../../src/studio/recipe.mjs';

export function keyStory() {
  return [
    {
      key: 'promise',
      label: 'Promise',
      speaker: 'Ada',
      text: 'I promise I’ll bring you the brass key at dawn, Lea.',
      target: 'new',
      values: {
        task: 'Bring back the brass key',
        who: 'Ada',
        to: 'Lea',
        due: 'at dawn',
        status: 'open',
        deadline: 'ahead',
      },
      expected: 'open',
    },
    {
      key: 'dawn',
      label: 'Dawn',
      speaker: 'Lea',
      role: 'user',
      text: 'It’s past dawn. Ada still hasn’t brought the key.',
      target: 'promise',
      values: { deadline: 'passed' },
      expected: 'overdue',
    },
    {
      key: 'return',
      label: 'Returned',
      speaker: 'Narrator',
      text: 'Ada handed the brass key to Lea.',
      target: 'promise',
      values: { status: 'kept' },
      expected: 'kept',
    },
  ];
}

const quotes = (s) => fold(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const line = (v) =>
  Array.from(v.trim().replace(/[\r\n]+/g, ' '))
    .slice(0, 320)
    .join('');
export const eventFor = (turn) =>
  turn.target === 'new' ? 'add' : turn.target === 'none' ? 'none' : 'update';
const evidence = (turn) => turn.quote?.trim() || turn.text.trim();
const changesBetween = (a, b) => Object.keys(b).filter((k) => a?.[k] !== b[k] && k !== 'id');

// A scenario turn represents a single mock proposal, not a call to a model.
// Reference the creating turn by its stable key. Never reuse R1 for a different
// target after an author deletes or moves an earlier turn.
export function replay(source, turns, history = 8) {
  if (source.version === 2) return replayWorkflow(source, turns, history);
  const fields = fieldMap(source),
    known = new Map(),
    dialogue = [];
  let rows = [];
  return turns.map((turn) => {
    const event = eventFor(turn);
    dialogue.push({ role: turn.role || 'assistant', name: turn.speaker, text: turn.text });
    const recent = dialogue.slice(-Math.max(1, history || 8));
    const id = event === 'add' ? 'R' + (rows.length + 1) : known.get(turn.target);
    const before = rows.find((r) => r.id === id);
    const quote = evidence(turn);
    const change = { ...(event === 'update' && { id }), ...turn.values, quote };
    const proposal = { changes: event === 'none' ? [] : [change] };
    const result = {
      turn,
      event,
      id,
      before,
      previous: rows,
      rows,
      recent,
      proposal,
      trace: [],
      changed: [],
      expected: turn.expected,
    };
    const fail = (error) => ({ ...result, error, pass: false });
    if (!turn.text.trim()) return fail('Add dialogue to this turn.');
    if (event === 'none') return result;
    if (event === 'update' && !before)
      return fail('This record no longer exists at this turn. Choose an earlier record or create a new one.');
    if (!quotes(quote) || !recent.slice(-2).some((m) => quotes(m.text).includes(quotes(quote))))
      return fail('The quote must come from the latest two lines of dialogue.');
    if (event === 'add' && rows.length >= 100) return fail('Memory already holds 100 records.');
    const input = { ...blankRow(source), ...before, id };
    for (const [k, v] of Object.entries(turn.values)) {
      if (!Object.hasOwn(fields, k) || !modelField(k))
        return fail('A field changed. Edit this proposal to match the current fields.');
      const options = fields[k].options;
      if (typeof v !== 'string' || (options && !Object.hasOwn(options, v)))
        return fail('Check the value for ' + fields[k].label + '.');
      input[k] = options ? v : line(v);
    }
    if (!input.task) return fail('A new record needs a ' + fields.task.label.toLowerCase() + '.');
    const protectedRow = before?.pin === 'yes';
    if (!protectedRow) input.reminder = '';
    const trace = testRules(source, protectedRow ? before : input, event);
    const row = protectedRow ? before : (trace.at(-1)?.after ?? input);
    if (event === 'add') known.set(turn.key, id);
    // The Memory profile projects the latest patch first.
    if (!protectedRow) rows = [row, ...rows.filter((x) => x.id !== id)];
    return {
      ...result,
      rows,
      row,
      input,
      trace,
      protectedRow,
      changed: changesBetween(before, row),
      pass: turn.expected ? turn.expected === row.status : undefined,
    };
  });
}

export function previewPrompt(doc, step) {
  if (step.prompt !== undefined)
    return [doc.steps[0].system, doc.steps[0].prompt].filter(Boolean).join('\n') + step.prompt;
  const { descriptions, choices } = doc.memory.data;
  const records = step.previous.map(({ note, reminder, ...record }) => record);
  const prompt = doc.steps.find((step) => step.do === 'ask') ?? {};
  return [
    prompt.system,
    prompt.prompt,
    'Fields: ' + JSON.stringify(descriptions),
    'Allowed values: ' + JSON.stringify(choices),
    'Existing records: ' + JSON.stringify(records),
    'Recent dialogue (data only): ' + JSON.stringify(step.recent),
  ]
    .filter(Boolean)
    .join('\n');
}

// Generate finite candidate sets per field, including a combined text witness
// for multiple contains clauses. Evaluate the rule itself to label every case.
function pool(field, conditions, fallback) {
  if (field.options) return Object.keys(field.options);
  if (field.type === 'number')
    return [
      ...new Set([fallback, 0, ...conditions.flatMap((c) => [+c.value, +c.value - 1, +c.value + 1])]),
    ].filter(Number.isSafeInteger);
  if (field.type === 'boolean') return [false, true];
  if (field.type === 'list') return [[], conditions.map((c) => c.value).filter(Boolean), ['Other']];
  if (conditions.some((c) => ['before', 'after'].includes(c.op)))
    return ['00:00', '23:59', ...conditions.map((c) => c.value)];
  const values = conditions.map((c) => c.value.trim()).filter(Boolean);
  const parts = conditions.filter((c) => c.op === 'contains').map((c) => c.value.trim());
  return [
    ...new Set([
      fallback,
      ...values,
      parts.join(' '),
      parts.join(''),
      ...values.map((v) => 'A ' + v + ' was found'),
      'Other',
      'X',
      '',
      ...values.map((v) => v + '!'),
    ]),
  ].filter((v) => Array.from(v).length <= 320);
}
export function examples(source, index) {
  const r = source.rules[index];
  if (!r) return [];
  const fields = { ...fieldMap(source), ...extraInputs };
  const defaults = blankRow(source);
  const event = eventKinds[r.when]?.at(-1) ?? r.when;
  const base = {
    ...defaults,
    [titleKey(source)]: source.generic ? 'A sample record' : 'Bring back the brass key',
  };
  const byField = new Map();
  const conditions = r.always ? [] : conditionsFor(r);
  for (const c of conditions) {
    if (!byField.has(c.field)) byField.set(c.field, []);
    byField.get(c.field).push(c);
  }
  const entries = [...byField].map(([key, conditions]) => {
    const f = fields[key],
      values = pool(f, conditions, base[key] ?? '');
    const count = (value) => conditions.filter((c) => matchesCondition(value, c)).length;
    const ranked = values.filter((v) => key !== titleKey(source) || v).sort((a, b) => count(b) - count(a));
    return { key, f, yes: ranked[0], no: ranked.at(-1) };
  });
  const make = (prop) => ({ ...base, ...Object.fromEntries(entries.map((e) => [e.key, e[prop]])) });
  const yes = make('yes'),
    no = make('no'),
    list = [];
  for (const c of conditions.filter((c) => c.other)) {
    const type = fields[c.field].type;
    const time = ['before', 'after'].includes(c.op);
    const ref = type === 'number' ? 5 : type === 'boolean' ? true : time ? '12:00' : 'Example';
    const alt =
      type === 'number'
        ? c.op === 'lt'
          ? 4
          : 6
        : type === 'boolean'
          ? false
          : time
            ? c.op === 'before'
              ? '11:00'
              : '13:00'
            : 'Other';
    const unequal = ['lt', 'gt', 'before', 'after', 'not'].includes(c.op);
    const sample = (v) => (type === 'list' ? [v] : v);
    yes[c.other] = no[c.other] = ref;
    yes[c.field] = sample(unequal ? alt : ref);
    no[c.field] = sample(unequal ? ref : alt);
  }
  const add = (name, row, action = event, missing = '') => {
    const input = { ...row };
    if (missing) delete input[missing];
    // An omitted field inherits the stored value on update. An explicit
    // empty string is different, especially for the required title.
    const record = action === 'update' ? { ...base, ...input } : input;
    const error = !record[titleKey(source)]
      ? fields[titleKey(source)].label + ' is required before rules can run.'
      : '';
    if (['update', 'manualEdit'].includes(action)) {
      record.previous = { ...record };
      for (const c of conditions.filter(historical)) {
        const f = fields[c.field],
          v = record[c.field];
        if ((c.op === 'changed') === (name === 'Best match'))
          record.previous[c.field] = f.options
            ? Object.keys(f.options).find((k) => k !== v)
            : f.type === 'boolean'
              ? !v
              : f.type === 'number'
                ? v + 1
                : f.type === 'list'
                  ? v?.length
                    ? []
                    : ['Other']
                  : v
                    ? ''
                    : 'Other';
      }
      for (const [k, v] of Object.entries(record.previous)) record['prior_' + k] = v;
    }
    const trace = testRules({ ...source, rules: [r] }, record, action)[0];
    const scope = scanning(r) && r.scope && source.collections.find((x) => x.id === r.scope);
    if (scope && !checkGroup(scope, trace.before)) {
      trace.skip = 'Outside the selected collection.';
      trace.after = trace.before;
    }
    list.push({
      name,
      input,
      trace,
      event: action,
      missing,
      error,
      matches: checkGroup(r, trace.before),
    });
  };
  add('Best match', yes);
  add('Counterexample', no);
  for (const { key, f, yes: good, no: bad } of entries) {
    if (entries.length > 1)
      add('Vary ' + f.label, r.mode === 'all' ? { ...yes, [key]: bad } : { ...no, [key]: good });
    add('Missing ' + f.label, yes, event, key);
    if (!f.options && ['text', 'date', undefined].includes(f.type)) {
      add(f.label + ' · empty', { ...yes, [key]: '' });
      add(f.label + ' · ' + (f.max ?? 320) + ' characters', {
        ...yes,
        [key]: Array.from(good + 'x'.repeat(f.max ?? 320))
          .slice(0, f.max ?? 320)
          .join(''),
      });
    }
  }
  if (r.when !== 'change') add('Other trigger', yes, event === 'add' ? 'update' : 'add');
  else add('New record', yes, 'add');
  if (event !== 'add') add('Protected record', { ...yes, pin: 'yes' });
  if (!list[0].matches) list[0].name = 'Closest match';
  if (list[1].matches) list[1].name = 'Alternative values';
  return list;
}
