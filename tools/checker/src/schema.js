// SPDX-License-Identifier: Apache-2.0
// Schema validation with readable findings.
//
// A failed `oneOf` makes Ajv report the errors of every branch ("type must be toggle", "type must be text", ...).
// Most branches are picked by a field such as `type`, `from`, `slot` or `op`, so we pick the branch the file meant,
// validate against that branch alone, and report only its errors.
import Ajv2020 from 'ajv/dist/2020.js';
import presetSchema from '../schemas/preset/0.1/schema.json' with { type: 'json' };
import loreSchema from '../schemas/lore/0.1/schema.json' with { type: 'json' };
import lore02Schema from '../schemas/lore/0.2/schema.json' with { type: 'json' };
import stateSchema from '../schemas/state/0.1/schema.json' with { type: 'json' };
import trace02Schema from '../schemas/trace/0.2/schema.json' with { type: 'json' };
import trace03Schema from '../schemas/trace/0.3/schema.json' with { type: 'json' };
import chatSchema from '../schemas/chat/0.1/schema.json' with { type: 'json' };

// formats (MORS State's `date-time` among them) are not validated: the checker reads documents, it doesn't validate
// clocks, and no format plugin is loaded
const ajv = new Ajv2020({ allErrors: true, strict: false, verbose: true, validateFormats: false });
// One schema per format and version. A format's first entry is used when a file names a version we don't know.
const versions = {
  'mors.preset': { '0.1': presetSchema },
  'mors.lore': { '0.1': loreSchema, '0.2': lore02Schema },
  'mors.trace': { '0.2': trace02Schema, '0.3': trace03Schema },
  'mors.chat': { '0.1': chatSchema },
};
// Schemas that others reference by $id without being a file format the checker checks on its own: the Preset schema
// and Lore 0.2 reuse the $defs of MORS State 0.1 (variables, captures, dependencies, migrations, operations).
const referenced = [stateSchema];
const roots = [...Object.values(versions).flatMap((byVersion) => Object.values(byVersion)), ...referenced];
for (const s of roots) ajv.addSchema(s);
const byId = new Map(roots.map((s) => [s.$id, s]));

/** The schema for a document's format and version, or null. */
function rootFor(doc) {
  const byVersion = versions[doc?.format];
  if (!byVersion) return null;
  return byVersion[doc.version] ?? Object.values(byVersion)[0];
}

const DISCRIMINATORS = ['type', 'from', 'slot', 'op', 'position', 'mode', 'level'];

// --- schema walking -----------------------------------------------------------------------------------------------

const pointers = new Map(); // schema object -> {root, pointer}
for (const root of roots) {
  const walk = (node, ptr) => {
    if (node === null || typeof node !== 'object') return;
    if (!pointers.has(node)) pointers.set(node, { root, pointer: ptr });
    for (const [k, v] of Object.entries(node)) walk(v, `${ptr}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`);
  };
  walk(root, '');
}

function resolve(root, pointer) {
  let node = root;
  for (const part of pointer.split('/').slice(1)) node = node?.[part.replace(/~1/g, '/').replace(/~0/g, '~')];
  return node;
}

/**
 * Where a `$ref` written in `root` leads, as {schema, pointer, root}: a local ref ("#/$defs/X") stays in `root`; a
 * ref to another registered schema ("https://…/state/0.1/schema.json#/$defs/X") continues in that schema, whose own
 * local refs then resolve against it. Null for a ref we can't follow.
 */
function follow(root, ref) {
  if (typeof ref !== 'string') return null;
  const hash = ref.indexOf('#');
  const id = hash < 0 ? ref : ref.slice(0, hash);
  const pointer = hash < 0 ? '' : ref.slice(hash + 1);
  const target = id === '' ? root : byId.get(id);
  if (!target) return null;
  return { schema: resolve(target, pointer), pointer, root: target };
}

/** The branches of a oneOf/anyOf error as {schema, pointer, root}. */
function branchesOf(err) {
  const at = pointers.get(err.schema);
  if (!at) return [];
  return err.schema.map((b, i) => {
    const to = b && typeof b.$ref === 'string' ? follow(at.root, b.$ref) : null;
    if (to) return to;
    return { schema: b, pointer: `${at.pointer}/${i}`, root: at.root };
  });
}

/** Every schema object reachable from a branch, following $refs (local, and into other registered schemas). */
function reach(branch, seen = new Set()) {
  const visit = (node, root) => {
    if (node === null || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    const to = typeof node.$ref === 'string' ? follow(root, node.$ref) : null;
    if (to) visit(to.schema, to.root);
    for (const v of Object.values(node)) visit(v, root);
  };
  visit(branch.schema, branch.root);
  return seen;
}

/** Values a branch allows for a discriminator field, or null if it doesn't constrain it. */
function allowedValues(branch, field) {
  const p = branch.schema?.properties?.[field];
  if (!p) return null;
  if ('const' in p) return [p.const];
  if (Array.isArray(p.enum)) return p.enum;
  return null;
}

// --- paths and phrases --------------------------------------------------------------------------------------------

const SINGULAR = { blocks: 'block', options: 'option', captures: 'capture', transforms: 'transform', entries: 'entry',
  variables: 'variable', groups: 'group', choices: 'answer', triggers: 'trigger', ops: 'operation', keys: 'key',
  inputs: 'input', effects: 'effect', authors: 'author', emits: 'tag', stop: 'stop text',
  messages: 'message', swipes: 'swipe', members: 'member', attachments: 'attachment', tool_calls: 'tool call', owners: 'owner',
  manual: 'manual commit', template: 'operation', seeds: 'operation', fallbacks: 'operation',
  // MORS State members of a preset (Preset §3)
  uses: 'dependency', migrations: 'migration', labels: 'label', writers: 'writer', examples: 'example' };

/** Human label of a JSON pointer inside a document, e.g. `option "tone" › default`. */
export function describePath(doc, pointer) {
  if (!pointer) return 'the file';
  const parts = pointer.split('/').slice(1).map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  const labels = [];
  let node = doc;
  for (const key of parts) {
    const next = node?.[key];
    if (Array.isArray(node) && /^\d+$/.test(key)) {
      const name = next && typeof next === 'object' ? next.id ?? next.name ?? next.value ?? next.namespace : undefined;
      const prev = labels.pop() ?? 'item';
      const noun = SINGULAR[prev] ?? prev;
      labels.push(name !== undefined && typeof name !== 'object' ? `${noun} "${name}"` : `${noun} ${Number(key) + 1}`);
    } else labels.push(key);
    node = next;
  }
  return labels.join(' › ');
}

const quoteList = (values) => values.map((v) => JSON.stringify(v)).join(', ');
const typeWord = (t) => ({ array: 'a list', object: 'an object', integer: 'a whole number', number: 'a number',
  string: 'text', boolean: 'true or false', null: 'empty (null)' }[t] ?? `a ${t}`);

function phrase(err, data) {
  const p = err.params || {};
  switch (err.keyword) {
    case 'required': return `the field "${p.missingProperty}" is missing`;
    case 'additionalProperties': return `the field "${p.additionalProperty}" is not part of the standard (a typo?)`;
    // MORS State closes its variables with unevaluatedProperties (State schema, Variable and ValueType)
    case 'unevaluatedProperties': return `the field "${p.unevaluatedProperty}" is not part of the standard (a typo?)`;
    case 'enum': return `must be one of: ${quoteList(p.allowedValues)}`;
    case 'const': return `must be ${JSON.stringify(p.allowedValue)}`;
    case 'type': return `should be ${[].concat(p.type).map(typeWord).join(' or ')}`;
    case 'pattern':
      if (err.schema === '^[a-z][a-z0-9_]{0,63}$') {
        return `"${String(data).slice(0, 60)}" can't be an id: use lowercase letters, digits and _, starting with a letter (at most 64)`;
      }
      if (err.schema === '^[imsu]*$' || err.schema === '^[gimsu]*$') return `"${data}" has flags that aren't allowed here`;
      return `"${String(data).slice(0, 60)}" is not written in the expected form`;
    case 'minimum': return `must be at least ${p.limit}`;
    case 'exclusiveMinimum': return `must be more than ${p.limit}`;
    case 'maximum': return `must be at most ${p.limit}`;
    case 'exclusiveMaximum': return `must be less than ${p.limit}`;
    case 'minItems': return p.limit === 1 ? 'needs at least one item' : `needs at least ${p.limit} items`;
    case 'maxItems': return `has more than ${p.limit} items`;
    case 'minLength': return p.limit === 1 ? 'must not be empty' : `must be at least ${p.limit} characters`;
    case 'maxLength': return `must be at most ${p.limit} characters`;
    case 'minProperties': return 'must not be empty';
    case 'uniqueItems': return 'lists the same value twice';
    case 'not': {
      const req = err.schema?.required;
      if (Array.isArray(req) && req.length === 1) {
        const hint = req[0] === 'content' && data?.source?.from === 'history' ? ' (a chat history block has no content)' : '';
        return `the field "${req[0]}" isn't allowed here${hint}`;
      }
      if (Array.isArray(req)) return `can't use ${req.map((r) => `"${r}"`).join(' and ')} together`;
      // not: {anyOf: [{required: [a]}, {required: [b]}, ...]}: name the fields that are there
      const any = err.schema?.anyOf;
      if (Array.isArray(any) && any.every((s) => Array.isArray(s?.required) && s.required.length === 1) && data && typeof data === 'object') {
        const present = any.map((s) => s.required[0]).filter((k) => k in data);
        if (present.length) {
          const hint = Array.isArray(data.swipes) ? ' (a message with swipes keeps these on each swipe)' : '';
          return `${present.length === 1 ? 'the field' : 'the fields'} ${present.map((k) => `"${k}"`).join(', ')} ${present.length === 1 ? "isn't" : "aren't"} allowed here${hint}`;
        }
      }
      return 'uses a combination of fields that is not allowed';
    }
    default: return err.message ?? 'is not allowed here';
  }
}

function dataAt(doc, pointer) {
  let node = doc;
  for (const part of pointer.split('/').slice(1)) node = node?.[part.replace(/~1/g, '/').replace(/~0/g, '~')];
  return node;
}

const under = (path, base) => path === base || path.startsWith(base + '/');

// --- main ---------------------------------------------------------------------------------------------------------

/** Turn Ajv errors (for data at `base` inside `doc`) into findings. */
function explain(doc, base, errors) {
  const skip = new Set();
  const findings = [];
  errors.forEach((err, idx) => {
    if (skip.has(idx) || err.keyword === 'if') return;
    if (err.keyword !== 'oneOf' && err.keyword !== 'anyOf') return;
    const branches = branchesOf(err);
    const reached = new Set();
    for (const b of branches) reach(b, reached);
    const children = [];
    for (let j = 0; j < idx; j++) {
      const e = errors[j];
      if (!skip.has(j) && under(e.instancePath, err.instancePath) && reached.has(e.parentSchema)) { skip.add(j); children.push(e); }
    }
    skip.add(idx);
    const path = base + err.instancePath;
    const data = dataAt(doc, path);
    findings.push(...explainAlternatives(doc, path, data, branches, children));
  });
  errors.forEach((err, idx) => {
    if (skip.has(idx) || err.keyword === 'if') return;
    // a key that fails propertyNames comes twice (the inner check with propertyName, then propertyNames): one finding
    if (err.propertyName !== undefined && err.keyword !== 'propertyNames') return;
    const path = base + err.instancePath;
    if (err.keyword === 'propertyNames') {
      const key = err.params?.propertyName;
      const ext = /(^|\/)extensions$/.test(err.instancePath);
      findings.push({ path, detail: ext
        ? `the key "${String(key).slice(0, 60)}" is not written as "<vendor>.<name>" in lowercase (for example "org.example.${String(key).toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'name'}")`
        : `the key "${String(key).slice(0, 60)}" is not written in the expected form` });
      return;
    }
    findings.push({ path, detail: phrase(err, dataAt(doc, path)) });
  });
  return findings;
}

function explainAlternatives(doc, path, data, branches, children) {
  const isObj = data !== null && typeof data === 'object' && !Array.isArray(data);
  if (isObj) {
    for (const field of DISCRIMINATORS) {
      const declared = branches.map((b) => allowedValues(b, field));
      if (!declared.some(Boolean)) continue;
      if (!(field in data)) {
        const all = [...new Set(declared.flat().filter((v) => v !== null && v !== undefined))];
        return [{ path, detail: `the field "${field}" is missing (one of: ${quoteList(all)})` }];
      }
      const matching = branches.filter((b, i) => declared[i]?.includes(data[field]));
      if (matching.length === 0) {
        const all = [...new Set(declared.flat().filter((v) => v !== null && v !== undefined))];
        return [{ path: `${path}/${field}`, detail: `${JSON.stringify(data[field])} is not allowed; use one of: ${quoteList(all)}` }];
      }
      if (matching.length === 1) {
        const b = matching[0];
        const validate = ajv.getSchema(`${b.root.$id}#${b.pointer}`);
        if (validate && !validate(data)) return explain(doc, path, validate.errors);
        if (validate) return [];
      }
      break;
    }
  }
  const here = children.filter((e) => e.instancePath === children[0]?.instancePath);
  if (here.length && here.every((e) => e.keyword === 'required')) {
    return [{ path, detail: `needs at least one of: ${[...new Set(here.map((e) => `"${e.params.missingProperty}"`))].join(', ')}` }];
  }
  const shapes = [];
  for (const e of children) {
    if (e.instancePath !== children.at(-1).instancePath) continue;
    if (e.keyword === 'type') shapes.push(...[].concat(e.params.type).map(typeWord));
    if (e.keyword === 'const') shapes.push(JSON.stringify(e.params.allowedValue));
    if (e.keyword === 'enum') shapes.push(...e.params.allowedValues.map((v) => JSON.stringify(v)));
  }
  if (shapes.length) return [{ path, detail: `should be ${[...new Set(shapes)].join(' or ')}` }];
  return [{ path, detail: 'is not in any of the allowed forms' }];
}

/**
 * Validate a MORS chat (Chat §3): its JSON equivalent against the schema's root, or a JSON Lines file line by line
 * (line 1 against $defs/Header, every later line against $defs/Message). Paths point into the JSON equivalent.
 * @returns {Array<{code: 'schema', where: string, detail: string, path: string}>}
 */
export function chatSchemaFindings(header, messages, { equivalent = false } = {}) {
  const doc = { ...header, messages };
  const raw = [];
  if (equivalent) {
    const validate = ajv.getSchema(chatSchema.$id);
    if (!validate(doc)) raw.push(...explain(doc, '', validate.errors));
  } else {
    const header$ = ajv.getSchema(`${chatSchema.$id}#/$defs/Header`);
    const message$ = ajv.getSchema(`${chatSchema.$id}#/$defs/Message`);
    if (!header$(header)) raw.push(...explain(doc, '', header$.errors));
    messages.forEach((m, i) => { if (!message$(m)) raw.push(...explain(doc, `/messages/${i}`, message$.errors)); });
  }
  const seen = new Set();
  const out = [];
  for (const f of raw) {
    const key = f.path + '\u0000' + f.detail;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ code: 'schema', where: describePath(doc, f.path), detail: f.detail, path: f.path });
  }
  return out;
}

/** Validate a MORS document; returns [{code: 'schema', where, detail, path}], one per problem. */
export function schemaFindings(doc) {
  const root = rootFor(doc);
  if (!root) return [];
  const validate = ajv.getSchema(root.$id);
  if (validate(doc)) return [];
  const seen = new Set();
  const out = [];
  for (const f of explain(doc, '', validate.errors)) {
    const key = f.path + '\u0000' + f.detail;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ code: 'schema', where: describePath(doc, f.path), detail: f.detail, path: f.path });
  }
  return out;
}
