// SPDX-License-Identifier: Apache-2.0
// Compare a finished MORS preset with a fresh conversion of the original SillyTavern preset: did any text, source,
// role, placement or regex change after the conversion? Choices and switches are expected to differ; text is not.
import { isObj, arr } from './common.js';
import { convertToMors } from './index.js';

const FIELDS = ['content', 'source', 'role', 'placement', 'on', 'override'];
// {{ char }} and {{char}} are the same tag; compare texts without that difference
const norm = (v) => (typeof v === 'string' ? v.replace(/\{\{\s*(char|user)\s*\}\}/g, '{{$1}}') : v);
const same = (a, b) => JSON.stringify(norm(a) ?? null) === JSON.stringify(norm(b) ?? null);

export function compareWithOriginal(doc, originalText, { filename, regex } = {}) {
  const converted = convertToMors(originalText, { filename, regex });
  const fresh = converted.output;
  // what the conversion itself could not carry over still applies to the finished preset
  const lost = arr(converted.notes).filter((n) => n.kind === 'lost')
    .map((n) => ({ code: n.code, text: n.text, entries: n.entries ?? [], ...(Array.isArray(n.where) ? { where: n.where } : {}) }));
  const before = new Map(arr(fresh.blocks).filter(isObj).map((b) => [b.id, b]));
  const after = new Map(arr(doc.blocks).filter(isObj).map((b) => [b.id, b]));
  const changed = [];
  const removed = [];
  const added = [];
  let unchanged = 0;
  for (const [id, b] of before) {
    const a = after.get(id);
    if (!a) { removed.push(id); continue; }
    const diff = FIELDS.filter((f) => !same(a[f], b[f]));
    if (diff.length) changed.push({ block: id, fields: diff });
    else unchanged++;
  }
  for (const id of after.keys()) if (!before.has(id)) added.push(id);
  const tBefore = new Map(arr(fresh.transforms).filter(isObj).map((t) => [t.id, t]));
  const transforms = [];
  for (const t of arr(doc.transforms).filter(isObj)) {
    const o = tBefore.get(t.id);
    if (!o) { transforms.push({ transform: t.id, change: 'added' }); continue; }
    const diff = ['find', 'flags', 'replace', 'trim', 'inputs', 'effects', 'depth'].filter((f) => !same(t[f], o[f]));
    if (diff.length) transforms.push({ transform: t.id, change: diff.join(', ') });
    tBefore.delete(t.id);
  }
  for (const id of tBefore.keys()) transforms.push({ transform: id, change: 'removed' });
  const vBefore = new Map(arr(fresh.variables).filter(isObj).map((v) => [`${v.scope}.${v.name}`, v]));
  const variables = arr(doc.variables).filter(isObj).filter((v) => !same(v.default, vBefore.get(`${v.scope}.${v.name}`)?.default)).map((v) => `${v.scope}.${v.name}`);
  return { unchanged, changed, removed, added, transforms, variables, lost };
}
