// SPDX-License-Identifier: Apache-2.0
// MORS Chat 0.1: reading the JSON Lines file (spec §3) and the static checks of §16.
// Findings carry `spec` (`chat.invalid` or `chat.lint`), `check`, a JSON pointer into the JSON equivalent (`path`) and,
// for a JSON Lines file, the line it is on.
import { isObj, arr, walk, pointer, CONNECTION_NAMES } from './common.js';

/** The published test key of MORS Trace 0.3 §3.7, by its key id (spec §13.2). */
export const TEST_KEY_ID = '1a7d6d4517c9b9fa';
const LINT = new Set(['bom', 'crlf', 'activation_missing', 'unknown_binding', 'test_key']);
const GENERATED = new Set(['generated', 'regenerated', 'continued']);

/**
 * Split JSON Lines text into objects. Strict (MORS Chat §3.1) unless `lenient` (SillyTavern's reader skips blank lines).
 * @returns {{objects: object[]|null, problems: Array<{check: string, line?: number, detail: string}>}}
 */
export function parseJsonl(text, { lenient = false } = {}) {
  const problems = [];
  let body = text;
  if (body.startsWith('﻿')) { body = body.slice(1); problems.push({ check: 'bom', line: 1, detail: 'the file starts with a byte order mark' }); }
  if (body.includes('\r')) { body = body.replace(/\r\n/g, '\n'); problems.push({ check: 'crlf', detail: 'lines end with CR LF' }); }
  if (body.includes('\r')) return { objects: null, problems: [...problems, { check: 'jsonl', detail: 'a CR on its own, outside a line end' }] };
  const lines = (body.endsWith('\n') ? body.slice(0, -1) : body).split('\n');
  const objects = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      if (lenient) continue;
      return { objects: null, problems: [...problems, { check: 'jsonl', line: i + 1, detail: `line ${i + 1} is blank` }] };
    }
    let value;
    try { value = JSON.parse(line); } catch (e) {
      return { objects: null, problems: [...problems, { check: 'jsonl', line: i + 1, detail: `line ${i + 1} is not JSON (${String(e.message).replace(/^JSON\.parse: /, '')})` }] };
    }
    if (!isObj(value)) return { objects: null, problems: [...problems, { check: 'jsonl', line: i + 1, detail: `line ${i + 1} is not a JSON object` }] };
    objects.push(value);
  }
  return { objects, problems };
}

/** Is this text JSON Lines whose first line is an object? Returns the first object, or null. */
export function firstLine(text) {
  const body = text.replace(/^﻿/, '');
  const end = body.indexOf('\n');
  if (end < 0) return null;
  try {
    const v = JSON.parse(body.slice(0, end).replace(/\r$/, ''));
    return isObj(v) ? v : null;
  } catch { return null; }
}

/** The line of a JSON pointer in a JSON Lines chat: 1 for the header, i + 2 for /messages/i. */
export function lineOf(path) {
  const m = /^\/messages\/(\d+)(\/|$)/.exec(path ?? '');
  return m ? Number(m[1]) + 2 : 1;
}

/** Names a chat does not check for connection data (spec §13.1): chosen by someone other than the host. */
function authorData(parts) {
  const up = parts.slice(0, -1);
  if (up.some((p) => p === 'head' || p === 'base' || p === 'picks')) return true;
  if (up.includes('options') && (parts[0] === 'settings' || up.includes('gen'))) return true;
  if (parts.includes('tool_calls') && up.some((p) => p === 'arguments' || p === 'result')) return true;
  return up.some((p, i) => (p === 'value' || p === 'with') && i >= 2 && ['ops', 'template', 'seeds', 'fallbacks'].includes(up[i - 2]));
}

/** The alternatives of a message, with their JSON pointers. */
export function alternatives(m, i) {
  if (Array.isArray(m?.swipes)) return m.swipes.map((s, j) => ({ alt: isObj(s) ? s : {}, path: `/messages/${i}/swipes/${j}` }));
  return [{ alt: isObj(m) ? m : {}, path: `/messages/${i}` }];
}

const isRedacted = (v) => isObj(v) && isObj(v.$redacted) && Object.keys(v).length === 1;

/** Reserved names, anywhere (spec §13.1); also used on a document the schema refuses. */
export function chatReservedFindings(doc) {
  const out = [];
  walk(doc, (parts, key) => {
    if (typeof key === 'string' && CONNECTION_NAMES.has(key) && !authorData(parts)) {
      out.push({ code: 'connection_field', spec: 'chat.invalid', check: 'reserved_name', path: pointer(parts), detail: `the field "${key}" is reserved for connection settings` });
    }
  });
  return out;
}

/**
 * Static checks of MORS Chat §16 on a document that passed the schema, given as its JSON equivalent.
 * @param {object} doc  the header with `messages`
 */
export function chatFindings(doc) {
  const out = [];
  const report = (check, path, detail) => out.push({ code: `chat.${check}`, spec: LINT.has(check) ? 'chat.lint' : 'chat.invalid', check, path, detail });
  const messages = arr(doc.messages);
  const refs = isObj(doc.refs) ? doc.refs : {};
  const members = arr(doc.members).filter(isObj);
  const memberIds = new Set(members.map((m) => m.id));

  // ids (§4.2, §10.1)
  const seen = new Map();
  const once = (id, path, what) => {
    if (typeof id !== 'string') return;
    if (seen.has(id)) report('duplicate_id', path, `${what} "${id}" is already used at ${seen.get(id)}`);
    else seen.set(id, path);
  };
  messages.forEach((m, i) => {
    once(m.id, `/messages/${i}/id`, 'the id');
    if (Array.isArray(m.swipes)) m.swipes.forEach((s, j) => { if (isObj(s) && 'id' in s) once(s.id, `/messages/${i}/swipes/${j}/id`, 'the swipe id'); });
  });
  const attachmentIds = new Map();
  messages.forEach((m, i) => alternatives(m, i).forEach(({ alt, path }) => arr(alt.attachments).forEach((a, k) => {
    if (!isObj(a) || typeof a.id !== 'string') return;
    if (attachmentIds.has(a.id)) report('duplicate_id', `${path}/attachments/${k}/id`, `the attachment id "${a.id}" is already used at ${attachmentIds.get(a.id)}`);
    else attachmentIds.set(a.id, `${path}/attachments/${k}/id`);
  })));
  const memberSeen = new Set();
  members.forEach((m, k) => {
    if (memberSeen.has(m.id)) report('duplicate_id', `/members/${k}/id`, `two members have the id "${m.id}"`);
    memberSeen.add(m.id);
  });

  // active swipes (§6.1)
  messages.forEach((m, i) => {
    if (Array.isArray(m.swipes) && Number.isInteger(m.active) && m.active >= m.swipes.length) {
      report('active_range', `/messages/${i}/active`, `${m.active} is not an index of its ${m.swipes.length} swipe${m.swipes.length === 1 ? '' : 's'}`);
    }
  });

  // fork (§14.2); an imported branch may name its source without the message it continues from
  if (isObj(doc.fork)) {
    const f = doc.fork;
    if (typeof f.chat === 'string' && f.chat === doc.id) report('fork', '/fork/chat', 'a chat cannot continue itself: fork.chat is the document\'s own id');
    const at = typeof f.message === 'string' ? messages.findIndex((m) => m.id === f.message) : null;
    if (at === null) { /* no fork point: nothing to check */ } else if (at < 0) report('fork', '/fork/message', `"${f.message}" is not a message of this document; a branch copies the message it continues from`);
    else if (Number.isInteger(f.swipe)) {
      const count = Array.isArray(messages[at].swipes) ? messages[at].swipes.length : 1;
      if (f.swipe >= count) report('fork', '/fork/swipe', `swipe ${f.swipe} does not exist: the message has ${count}`);
    }
  }

  // references (§7)
  const bindings = new Map();
  for (const [key, r] of Object.entries(refs)) {
    if (!isObj(r)) continue;
    if (r.kind === 'lorebook' && typeof r.binding === 'string') {
      if (bindings.has(r.binding)) report('duplicate_binding', `/refs/${key}/binding`, `the binding "${r.binding}" is also used by refs › ${bindings.get(r.binding)}`);
      else bindings.set(r.binding, key);
    }
    if (typeof r.path === 'string' && !isBundlePath(r.path)) report('ref_path', `/refs/${key}/path`, `"${r.path.slice(0, 80)}" is not a path inside a bundle`);
  }
  const refOf = (key, kind, path) => {
    if (typeof key !== 'string') return;
    const r = refs[key];
    if (!isObj(r)) report('unknown_ref', path, `there is no reference "${key}" in refs`);
    else if (r.kind !== kind) report('unknown_ref', path, `refs › ${key} is a ${r.kind}, not a ${kind}`);
  };
  members.forEach((m, k) => refOf(m.ref, 'card', `/members/${k}/ref`));
  if (isObj(doc.settings?.persona)) refOf(doc.settings.persona.ref, 'persona', '/settings/persona/ref');
  messages.forEach((m, i) => {
    if (isObj(m.persona)) refOf(m.persona.ref, 'persona', `/messages/${i}/persona/ref`);
    alternatives(m, i).forEach(({ alt, path }) => {
      if (isObj(alt.gen)) {
        refOf(alt.gen.preset, 'preset', `${path}/gen/preset`);
        if (isObj(alt.gen.trace) && typeof alt.gen.trace.path === 'string' && !isBundlePath(alt.gen.trace.path)) report('ref_path', `${path}/gen/trace/path`, `"${alt.gen.trace.path.slice(0, 80)}" is not a path inside a bundle`);
      }
    });
  });

  // context_start (§8)
  const ids = new Set(messages.map((m) => m.id));
  if (typeof doc.settings?.context_start === 'string' && !ids.has(doc.settings.context_start)) {
    report('unknown_message', '/settings/context_start', `"${doc.settings.context_start}" is not a message of this chat`);
  }

  // speakers and visibility (§5.3, §10.3)
  messages.forEach((m, i) => {
    const s = m.speaker;
    if (m.role === 'assistant' && s === undefined) report('unknown_member', `/messages/${i}`, 'an assistant message names its speaker, a member id');
    else if (m.role === 'user' && s !== undefined && s !== 'user') report('unknown_member', `/messages/${i}/speaker`, `the speaker of a user message is "user", not "${s}"`);
    else if (m.role !== 'user' && s !== undefined && !memberIds.has(s)) report('unknown_member', `/messages/${i}/speaker`, `"${s}" is not a member of this chat`);
    if (Array.isArray(m.swipes)) m.swipes.forEach((sw, j) => {
      if (isObj(sw) && typeof sw.speaker === 'string' && !memberIds.has(sw.speaker)) report('unknown_member', `/messages/${i}/swipes/${j}/speaker`, `"${sw.speaker}" is not a member of this chat`);
    });
    arr(m.hidden_from).forEach((h, k) => { if (!memberIds.has(h)) report('unknown_member', `/messages/${i}/hidden_from/${k}`, `"${h}" is not a member of this chat`); });
  });

  // greetings (§5.4)
  let opening = true;
  messages.forEach((m, i) => {
    if (m.greeting !== true) { opening = false; return; }
    if (!opening) report('greeting', `/messages/${i}/greeting`, 'greetings come first: this one follows a message that is not a greeting');
    if (m.role !== 'assistant' && m.role !== 'narrator') report('greeting', `/messages/${i}/role`, `a greeting is an assistant or narrator message, not ${m.role}`);
    alternatives(m, i).forEach(({ alt, path }) => { if ('activated' in alt) report('greeting', `${path}/activated`, 'a greeting is not a generation, so it has no activation history'); });
  });

  // activation histories (§11.1)
  const usesLore = bindings.size > 0;
  messages.forEach((m, i) => alternatives(m, i).forEach(({ alt, path }) => {
    if (usesLore && m.role === 'assistant' && GENERATED.has(alt.origin) && !('activated' in alt)) {
      report('activation_missing', path, `a ${alt.origin} reply in a chat with lorebooks records which entries it activated ("activated", [] when none)`);
    }
    arr(alt.activated).forEach((r, k) => {
      const b = typeof r === 'string' ? r.slice(0, r.indexOf('/')) : null;
      if (b && !bindings.has(b)) report('unknown_binding', `${path}/activated/${k}`, `no lorebook in refs has the binding "${b}"`);
    });
  }));

  // privacy (§13.2)
  const redactedChat = isObj(doc.privacy) && doc.privacy.includes_text === false;
  if (!redactedChat) {
    let reported = 0;
    walk(doc, (parts, key, value) => {
      if (reported < 5 && isRedacted(value)) { reported++; report('redaction', pointer(parts), 'a redaction object in a chat that includes its text (privacy.includes_text is not false)'); }
    });
  } else {
    messages.forEach((m, i) => alternatives(m, i).forEach(({ alt, path }) => {
      for (const k of ['content', 'raw']) if (typeof alt[k] === 'string') report('redaction', `${path}/${k}`, 'a redacted chat holds a redaction object here, not the text');
      if (typeof alt.reasoning?.text === 'string') report('redaction', `${path}/reasoning/text`, 'a redacted chat holds a redaction object here, not the text');
      if (isObj(alt.reasoning) && 'signature' in alt.reasoning) report('redaction', `${path}/reasoning/signature`, 'a redacted chat leaves out reasoning signatures');
      arr(alt.attachments).forEach((a, k) => { if (isObj(a) && 'sha256' in a) report('redaction', `${path}/attachments/${k}/sha256`, 'a redacted chat leaves out hashes, which link a known file to the chat'); });
    }));
    for (const [key, r] of Object.entries(refs)) {
      if (isObj(r) && 'sha256' in r) report('redaction', `/refs/${key}/sha256`, 'a redacted chat leaves out hashes, which link a known file to the chat');
      if (isObj(r) && 'path' in r) report('redaction', `/refs/${key}/path`, 'a redacted chat leaves out bundle paths');
    }
    walk(doc, (parts, key) => {
      if ((key === 'native' || key === 'extensions') && !parts.slice(0, -1).some((p) => p === 'native' || p === 'extensions')) {
        report('redaction', pointer(parts), `a redacted chat leaves out "${key}", which may hold text`);
      }
    });
    if (doc.privacy.redaction?.key_id === TEST_KEY_ID) report('test_key', '/privacy/redaction/key_id', 'this is the key id of the published test key, which is for examples only');
  }
  return out;
}

/** A path inside a bundle (spec §14.3): relative, `/`-separated, segments that do not start with a dot. */
export function isBundlePath(p) {
  return /^[A-Za-z0-9_][A-Za-z0-9_.-]*(\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$/.test(p);
}

/** Counts for a report summary. */
export function chatStats(doc) {
  const messages = arr(doc.messages);
  const swiped = messages.filter((m) => Array.isArray(m.swipes) && m.swipes.length > 1).length;
  const members = arr(doc.members).length;
  return [
    `${messages.length} ${messages.length === 1 ? 'message' : 'messages'}`,
    swiped ? `${swiped} with swipes` : null,
    members > 1 ? `${members} members` : null,
    isObj(doc.fork) ? 'a branch' : null,
  ].filter(Boolean);
}
