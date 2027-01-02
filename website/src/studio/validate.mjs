// SPDX-License-Identifier: Apache-2.0
import Ajv from 'ajv/dist/2020.js';
import agent from '../../../schemas/agents/0.2/schema.json' with { type: 'json' };
import state from '../../../schemas/state/0.1/schema.json' with { type: 'json' };
import { flowSource, flowProblems, sameProgram } from './flow.mjs';
import { problems, visualSource } from './recipe.mjs';

const schema = new Ajv({ strict: false, validateFormats: false, ownProperties: true })
  .addSchema(state)
  .compile(agent);
const reserved =
  /^(?:__proto__|prototype|constructor|api_?key|secret_key|access_token|password|proxy|proxy_password|reverse_proxy|endpoint|custom_url|api_url|base_url)$/i;
const name = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const safe = (key) => name.test(key) && !reserved.test(key);
export const limit = 2 * 1024 * 1024;
function ensure(test, msg) {
  if (!test) throw Error(msg);
}
function tree(x, n = 0) {
  ensure(n <= 32, 'The document is more than 32 levels deep.');
  if (typeof x === 'number') ensure(Number.isFinite(x), 'Numbers must be finite.');
  if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) {
      ensure(!reserved.test(k), 'Reserved field name. Remove credentials and unsafe keys.');
      tree(v, n + 1);
    }
}
function distinct(values, kind) {
  ensure(new Set(values).size === values.length, 'Duplicate ' + kind + '.');
}
const arities = new Map();
for (const [range, ops] of [
  [
    [1, 1],
    'present string array object integer not bool ceil floor format range size unique keys values json parse trim line fold chars upper names quotes words terms minutes',
  ],
  [[2, 2], 'require try = != < > <= >= - * at overlap contains get has pair join split sequence'],
  [[3, 3], 'if map filter some find last index sortDesc'],
  [[5, 5], 'reduce'],
  [[2, 3], 'slice cut'],
  [[1, 128], 'and or coalesce omit'],
  [[0, 128], '+ min max concat list cat merge'],
  [[3, 127], 'let'],
])
  for (const op of ops.split(' ')) arities.set(op, range);

function functions(memory, required) {
  const defs = memory.functions;
  for (const fn of required)
    ensure(
      Object.hasOwn(defs, fn) && defs[fn].params.length === 1,
      'Expected a function with one parameter for ' + fn + '.',
    );
  const done = new Set(),
    visiting = new Set();
  function visit(key) {
    if (done.has(key)) return;
    ensure(!visiting.has(key), 'Circular call in ' + key + '.');
    visiting.add(key);
    const fn = defs[key];
    distinct(fn.params, 'parameter in ' + key);
    ensure(safe(key) && fn.params.every(safe), 'Invalid name in ' + key + '.');
    function walk(x) {
      if (typeof x === 'string' && x.startsWith('$'))
        ensure(x.slice(1).split('.').every(safe), 'Invalid path in ' + key + '.');
      if (x === null || typeof x !== 'object') return;
      if (!Array.isArray(x)) {
        Object.values(x).forEach(walk);
        return;
      }
      const [op, ...args] = x;
      ensure(typeof op === 'string', 'Missing operator in ' + key + '.');
      if (op.startsWith('@')) {
        const next = op.slice(1);
        ensure(
          Object.hasOwn(defs, next) && args.length === defs[next].params.length,
          'Unknown function or wrong argument count in ' + key + ' for ' + op + '.',
        );
        visit(next);
      } else {
        const range = arities.get(op);
        ensure(
          range && args.length >= range[0] && args.length <= range[1],
          'Unknown operation or wrong argument count in ' + key + ' for ' + op + '.',
        );
        const literal = (v) => typeof v === 'string' && safe(v);
        if (op === 'let')
          ensure(
            args.length % 2 === 1 && args.slice(0, -1).every((a, i) => i % 2 || literal(a)),
            'Invalid let in ' + key + '.',
          );
        if ((range[0] === 3 && op !== 'if' && op !== 'let') || op === 'require')
          ensure(literal(args[1]), 'Invalid name in ' + key + '.');
        if (op === 'reduce') ensure(literal(args[2]) && literal(args[3]), 'Invalid reduce in ' + key + '.');
      }
      args.forEach(walk);
    }
    walk(fn.body);
    done.add(key);
    visiting.delete(key);
  }
  Object.keys(defs).forEach(visit);
}
export function check(doc) {
  try {
    tree(doc);
    ensure(doc?.format === 'mors.agent' && doc.version === '0.2', 'Choose a MORS Agent 0.2 JSON file.');
    if (!schema(doc)) {
      const errors = schema.errors.filter((e) => !['oneOf', 'if', 'const'].includes(e.keyword));
      const err = errors.sort((a, b) => b.instancePath.length - a.instancePath.length)[0] ?? schema.errors[0];
      throw Error(
        (err.instancePath || 'Agent') + ' ' + err.message + ' ' + (err.params.additionalProperty || ''),
      );
    }
    ensure(
      doc.name.trim() && doc.id.trim() && doc.description.trim() && doc.key !== 'chat' && safe(doc.key),
      'Enter a name, description, ID and an unreserved key.',
    );
    for (const key of ['steps', 'inputs', 'outputs'])
      distinct(
        (doc[key] || []).map((x) => x.id),
        key + ' ID',
      );
    for (const step of doc.steps.filter((s) => s.do === 'ask'))
      ensure(Object.hasOwn(doc.models ?? {}, step.role), 'Missing model role for ' + step.id + '.');
    ensure(
      doc.trigger.phase === 'after' || !doc.inputs?.some((i) => i.from === 'active_lore'),
      'Active lore requires an after-reply trigger.',
    );
    const scopes = new Map(),
      channels = new Set((doc.outputs ?? []).filter((o) => o.kind === 'channel').map((o) => o.name));
    for (const { scope, program, reuse, bindings } of doc.memories ?? []) {
      ensure(
        safe(scope) &&
          !scopes.has(scope) &&
          program.id === doc.id &&
          program.key === doc.key &&
          sameProgram(program.trigger, doc.trigger),
        'Check the scope, identity and trigger of ' + scope + '.',
      );
      const problems = check(program);
      ensure(!problems.length, scope + ' · ' + problems[0]);
      const name = program.outputs[0].name;
      ensure(!channels.has(name), 'Repeated channel · ' + name);
      channels.add(name);
      ensure(Object.keys(bindings ?? {}).every(safe), 'Invalid binding.');
      if (reuse) {
        const owner = scopes.get(reuse);
        ensure(
          owner &&
            !owner.reuse &&
            program.steps.length === 1 &&
            program.steps[0].do === 'ask' &&
            program.steps[0].answer === 'text' &&
            !program.memory.functions.gate &&
            !owner.program.memory.functions.gate &&
            sameProgram(program.steps, owner.program.steps) &&
            !program.steps[0].when &&
            !program.steps[0].system?.includes('{{') &&
            !program.steps[0].prompt.includes('{{') &&
            sameProgram(
              program.inputs?.find((i) => i.from === 'history'),
              owner.program.inputs?.find((i) => i.from === 'history'),
            ),
          'Check the shared question in ' + scope + '.',
        );
      }
      scopes.set(scope, { program, reuse });
    }
    const mem = doc.memory;
    if (mem) {
      ensure(
        !doc.inputs?.some((i) => i.from.startsWith('native:')) &&
          !doc.state &&
          (doc.steps.at(-1)?.do === 'memory' || doc.steps.length === 1) &&
          doc.steps.filter((s) => s.do === 'ask').length <= 8 &&
          ['before', 'after', 'manual'].includes(doc.trigger.phase),
        'Check Memory steps, trigger and state. Finish a pipeline with a local Memory step.',
      );
      const [out, ...panels] = doc.outputs ?? [];
      ensure(
        out?.kind === 'channel' &&
          out.lifetime === 'live' &&
          out.text === '{{ "" }}' &&
          out.wrap === undefined,
        'Memory needs a live channel as its first output.',
      );
      ensure(!panels.length || doc.panels, 'Bind the outputs in panels.');
      const required = [
        ...doc.steps.filter((s) => s.do === 'memory').map((s) => s.call),
        ...(doc.steps.some((s) => s.do === 'ask') ? ['prepare'] : []),
        ...(doc.steps.at(-1)?.do === 'ask' ? ['reduce'] : []),
        'render',
        ...['settings', 'project', 'editable', 'gate', 'settle', 'publish'].filter((k) =>
          Object.hasOwn(mem.functions, k),
        ),
      ];
      distinct(
        (mem.controls ?? []).map((c) => c.key),
        'control',
      );
      for (const c of mem.controls ?? [])
        ensure(Object.hasOwn(c.options, c.default), 'Pick an existing default for ' + c.label + '.');
      if (doc.panels) {
        const used = [];
        for (const k of ['index', 'detail', 'reveal']) {
          const view = doc.panels[k];
          if (!view) continue;
          required.push(view.source);
          used.push(...view.ids);
        }
        distinct(used, 'panel reference');
        ensure(
          used.length === panels.length && panels.every((p) => p.kind === 'panel' && used.includes(p.id)),
          'Every panel must belong to exactly one view.',
        );
        for (const p of panels) {
          ensure(
            p.title.trim() && p.widgets.length && !p.when && p.visibility !== 'narrator',
            'Check title, visibility and widgets for ' + p.id + '.',
          );
          for (const w of p.widgets) {
            ensure(
              w.visibility !== 'narrator' &&
                /^memory\.[a-z][a-z0-9_]{0,63}$/.test(w.value) &&
                safe(w.value.slice(7)),
              'Expected memory.field in ' + p.title + '.',
            );
            ensure(w.type !== 'table' || w.columns?.length, 'Add a column in ' + p.title + '.');
            if (w.columns)
              for (const col of w.columns)
                ensure(
                  !reserved.test(col.key) && col.label.trim(),
                  'Check the column keys and labels in ' + p.title + '.',
                );
          }
        }
        const editor = doc.panels.editor;
        if (editor) {
          required.push(editor.source, editor.submit);
          distinct(
            editor.fields.map((f) => f.key),
            'editor field',
          );
          for (const f of editor.fields) {
            const resolve = (v, dict) =>
              typeof v === 'string' && Object.hasOwn(dict ?? {}, v) ? dict[v] : v;
            const max = resolve(f.max, mem.data.limits),
              count = resolve(f.count, mem.data),
              options = resolve(f.options, mem.data);
            ensure(
              (max === undefined || (Number.isInteger(max) && max >= 1 && max <= 65536)) &&
                (count === undefined || (Number.isInteger(count) && count >= 1 && count <= 64)) &&
                (f.type !== 'select' ||
                  (options &&
                    typeof options === 'object' &&
                    !Array.isArray(options) &&
                    Object.keys(options).length >= 1 &&
                    Object.keys(options).length <= 64)) &&
                (f.type !== 'position' || editor.fields.some((x) => x.type === 'list' && x.key === f.list)),
              'Check the editor field ' + f.label + '.',
            );
          }
        }
      }
      functions(mem, required);
      const flow = flowSource(doc);
      if (flow) {
        const issues = flowProblems(flow);
        ensure(!issues.length, issues[0]);
      }
      const visual = visualSource(doc);
      if (visual) {
        const errors = problems(visual);
        if (doc.panels?.index?.source === 'overview') {
          for (const panel of panels.filter((p) => doc.panels.index.ids.includes(p.id))) {
            for (const w of panel.widgets)
              ensure(
                w.type === 'table' &&
                  [
                    'memory.all',
                    ...(visual.free ? [] : ['memory.open', 'memory.overdue', 'memory.closed']),
                    ...(visual.collections ?? []).map((c) => 'memory.' + c.id),
                  ].includes(w.value),
                'Choose a record group for the table.',
              );
          }
        }
        return errors;
      }
    }
    return [];
  } catch (e) {
    return [e.message];
  }
}
export function parse(text) {
  ensure(new TextEncoder().encode(text).length <= limit, 'Choose a file up to 2 MB.');
  const doc = JSON.parse(text.replace(/^\uFEFF/, ''));
  const issues = check(doc);
  ensure(!issues.length, issues[0]);
  return doc;
}
