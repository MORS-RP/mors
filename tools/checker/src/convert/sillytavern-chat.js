// SPDX-License-Identifier: Apache-2.0
// SillyTavern chat files (JSON Lines) <-> MORS Chat 0.1 (spec Annex A).
//
// Read from SillyTavern 1.20.1: public/global.d.ts (ChatHeader, ChatMessage, SwipeInfo), src/endpoints/chats.js
// (getChatData skips blank lines and a BOM, and refuses a chat with a line it cannot read), public/script.js
// (syncMesToSwipe copies the line's top level into swipe_info[swipe_id]; getFirstMessage makes the greeting's swipes),
// public/scripts/bookmarks.js (createBranch copies the chat up to the message, then records the branch's name in that
// message's extra.branches: the branch file itself does not say where it forked), authors-note.js (the note_* members,
// positions 0-2 and roles 0-2), system-messages.js (extra.type), reasoning.js, tool-calling.js and utils.js
// (parseTimestamp: the legacy time forms).
//
// The rule (Annex A): what MORS represents exactly moves to MORS members; what it represents in part moves there and
// stays in native; the rest stays in native["sillytavern@1.20.1"] on the level where it was found. After the mapping,
// the converter exports the result back and compares it with the original line by line. Whatever still differs (a
// time in a legacy form, a stale copy of the active swipe, a name that changed) is kept in that line's `restore`: JSON
// pointers into the line with their original values. So SillyTavern -> MORS -> SillyTavern gives back every member of
// every line, connection data aside.
import { isObj, arr, CONNECTION_NAMES } from '../common.js';
import { makeCollector } from './notes.js';
import { parseJsonl } from '../chat.js';

export const ST_CHAT_VERSION = '1.20.1';
export const ST_NATIVE = `sillytavern@${ST_CHAT_VERSION}`;

export const CHAT_IMPORT_NOTES = {
  'import.ids_generated': {
    kind: 'info',
    text: 'SillyTavern has no message ids, so each message got one from its place in the chat ("st-0", "st-1", …); a branch and the chat it came from give their shared messages the same ids. Characters got ids from their names.',
  },
  'import.native_kept': {
    kind: 'info',
    text: 'These SillyTavern settings and records have no MORS field. They are kept in the chat for SillyTavern (native["sillytavern@1.20.1"]), so exporting back restores them; other apps do not read them.',
  },
  'import.hidden_mapped': {
    kind: 'changed',
    text: 'These messages were hidden from the AI in SillyTavern. SillyTavern uses the same switch for its own notes; these look like story messages, so in MORS they are hidden messages: kept in the chat, left out of the prompt.',
  },
  'import.members_inferred': {
    kind: 'info',
    text: 'SillyTavern keeps a group\'s members, their order and who is muted in a separate group file. The members were taken from the messages; who is muted is not known.',
  },
  'import.ref_unresolved': {
    kind: 'info',
    text: 'The chat names these only by name or by a file name in SillyTavern; the files themselves are not in it. Apps find them by name, or ask you.',
  },
  'import.timestamp_assumed': {
    kind: 'changed',
    text: 'These times had no time zone, or were in an older SillyTavern form, and were read as UTC. The original values are kept for the way back.',
  },
  'import.swipe_clamped': {
    kind: 'changed',
    text: 'The active swipe of these messages pointed past their last swipe, so their last swipe is active now. The original value is kept for the way back.',
  },
  'import.fork_by_name': {
    kind: 'changed',
    text: 'This chat is a branch or a checkpoint of another chat, which SillyTavern names by its file name. MORS links a branch to its chat by id and needs the message it continues from, which a SillyTavern branch file does not record: convert it together with that chat (--fork-source) to record the link.',
  },
  'import.dropped': {
    kind: 'lost',
    text: 'These values could not be carried in the MORS chat at all.',
  },
  'import.connection_dropped': {
    kind: 'info',
    text: 'Connection settings (keys, endpoints, proxies) were left out: MORS chats never carry them.',
  },
  'state.import': {
    kind: 'changed',
    text: 'The MORS state that rode in this chat (chat_metadata.mors_state) no longer matches its messages, so the state as it was then is the start of the imported chat; the state changes of the messages are not known.',
  },
};

export const CHAT_EXPORT_NOTES = {
  'export.ids_lost': {
    kind: 'info',
    text: 'SillyTavern has no message ids, so the messages\' ids are not in the file. Traces that name these messages by id will not match the chat when it comes back.',
  },
  'export.refs_lost': {
    kind: 'lost',
    text: 'A SillyTavern chat file does not name its card, persona, preset or lorebooks (only the chat lorebook, by name). These references are not in the file.',
  },
  'export.activation_lost': {
    kind: 'lost',
    text: 'Which lore entries each reply activated is not kept: SillyTavern does not store it in the chat, so sticky and cooldown timers start over.',
  },
  'export.attachments_lost': {
    kind: 'lost',
    text: 'These attachments are files inside a MORS bundle; a SillyTavern chat file can only hold links.',
  },
  'export.records_lost': {
    kind: 'lost',
    text: 'SillyTavern has no place for these MORS records, so they are not in the file.',
  },
  'export.system_as_narrator': {
    kind: 'changed',
    text: 'SillyTavern sends only narrator messages to the AI as system messages, so these system messages became narrator messages.',
  },
  'export.fork_by_id': {
    kind: 'changed',
    text: 'This chat is a branch. SillyTavern looks for the chat it came from by file name, and the file holds that chat\'s MORS id instead: rename the source chat\'s file to it, or relink the branch in SillyTavern.',
  },
  'export.state_carried': {
    kind: 'info',
    text: 'The story state rides in the chat (chat_metadata.mors_state, as MORS State proposes). SillyTavern keeps it but does not use it, and swipes or edits made there do not update it.',
  },
  'export.commits_lost': {
    kind: 'lost',
    text: 'These messages have state changes (commits), but the chat has no state header to carry them with.',
  },
};

// SillyTavern's Author's Note placement and role codes (authors-note.js, extension_prompt_types / _roles)
const NOTE_POSITION = { 0: 'after_character', 1: 'at_depth', 2: 'prompt_top' };
const NOTE_ROLE = { 0: 'system', 1: 'user', 2: 'assistant' };
const invert = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, Number(k)]));
const NOTE_POSITION_ST = invert(NOTE_POSITION);
const NOTE_ROLE_ST = invert(NOTE_ROLE);
const CARD_FIELDS = ['scenario', 'mes_example', 'system_prompt'];
const LINE_MAPPED = ['is_user', 'is_system', 'send_date', 'mes', 'extra', 'gen_started', 'gen_finished', 'swipes', 'swipe_id', 'swipe_info'];
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const textOf = (t) => (typeof t === 'string' ? t : '');
const pad = (s, n = 2) => String(s).padStart(n, '0');

function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => k in b && deepEqual(a[k], b[k]));
}

// --- restore: what the mapping could not regenerate, as JSON pointers into the line ---------------------------------

const esc = (k) => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
const unesc = (k) => k.replace(/~1/g, '/').replace(/~0/g, '~');

function diffInto(a, b, ptr, out) {
  if (deepEqual(a, b)) return;
  if (isObj(a) && isObj(b)) {
    for (const k of Object.keys(a)) {
      if (!(k in b)) out.set[`${ptr}/${esc(k)}`] = clone(a[k]);
      else diffInto(a[k], b[k], `${ptr}/${esc(k)}`, out);
    }
    for (const k of Object.keys(b)) if (!(k in a)) out.unset.push(`${ptr}/${esc(k)}`);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    a.forEach((x, i) => diffInto(x, b[i], `${ptr}/${i}`, out));
    return;
  }
  out.set[ptr] = clone(a);
}

/** The restore record that turns `regenerated` back into `original`, or null when they are equal. */
function restoreFor(original, regenerated) {
  const out = { set: {}, unset: [] };
  diffInto(original, regenerated, '', out);
  const r = {};
  if (Object.keys(out.set).length) r.set = out.set;
  if (out.unset.length) r.unset = out.unset;
  return Object.keys(r).length ? r : null;
}

function applyRestore(obj, restore) {
  if (!isObj(restore)) return obj;
  let root = obj;
  for (const p of arr(restore.unset)) {
    const parts = p.split('/').slice(1).map(unesc);
    let node = root;
    for (const part of parts.slice(0, -1)) node = node?.[part];
    if (isObj(node)) delete node[parts.at(-1)];
  }
  for (const [p, value] of Object.entries(isObj(restore.set) ? restore.set : {})) {
    if (p === '') { root = clone(value); continue; }
    const parts = p.split('/').slice(1).map(unesc);
    let node = root;
    for (const part of parts.slice(0, -1)) {
      if (!isObj(node[part]) && !Array.isArray(node[part])) node[part] = {};
      node = node[part];
    }
    node[parts.at(-1)] = clone(value);
  }
  return root;
}

// --- reading ---------------------------------------------------------------------------------------------------------

/** The objects of a SillyTavern chat file, read as SillyTavern reads it (blank lines and a BOM are skipped). */
export function readStChat(text) {
  const { objects, problems } = parseJsonl(text, { lenient: true });
  if (!objects || !objects.length) throw new Error(problems.find((p) => p.check === 'jsonl')?.detail ?? 'the file is empty');
  return objects;
}

/** Is this object the header line of a SillyTavern chat? (SillyTavern's import looks for these members.) */
export const isStChatHeader = (o) => isObj(o) && (isObj(o.chat_metadata) || 'user_name' in o || 'character_name' in o) && !('format' in o);

/** A MORS chat as its JSON equivalent, from JSON Lines text, JSON text, or an object. */
export function readMorsChat(input) {
  if (isObj(input)) return input.messages ? input : { ...input, messages: [] };
  try {
    const v = JSON.parse(input.replace(/^﻿/, ''));
    if (isObj(v)) return v.messages ? v : { ...v, messages: [] };
  } catch { /* JSON Lines */ }
  const { objects, problems } = parseJsonl(input);
  if (!objects) throw new Error(problems.find((p) => p.check === 'jsonl')?.detail ?? 'not a MORS chat');
  return { ...objects[0], messages: objects.slice(1) };
}

/** JSON Lines text of a MORS chat (spec §3.2): the header, then one message per line. */
export function morsChatText(doc) {
  const { messages, ...header } = doc;
  return [header, ...arr(messages)].map((o) => JSON.stringify(o)).join('\n') + '\n';
}

/** 64-bit FNV-1a of a text, as 16 hex digits: a stable id for a file without one. */
function fnv64(text) {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(text)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
  return h.toString(16).padStart(16, '0');
}

const baseName = (filename) => (typeof filename === 'string' ? filename.replace(/^.*[\\/]/, '').replace(/\.jsonl$/i, '') : null);

function chatIdOf(header, filename, text) {
  const integrity = header?.chat_metadata?.integrity;
  if (typeof integrity === 'string' && integrity) return { id: integrity, generated: false };
  const base = baseName(filename);
  return { id: base ? `sillytavern:${base}` : `sillytavern:${fnv64(text ?? JSON.stringify(header))}`, generated: true };
}

/** A SillyTavern time as an RFC 3339 date-time with an offset, as utils.js parseTimestamp reads it, or null. */
function timeOf(value, where, notes) {
  if (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return null;
    notes.add('import.timestamp_assumed', `${where}: Unix time`);
    return new Date(n).toISOString();
  }
  if (typeof value !== 'string' || !value) return null;
  if (DATETIME.test(value)) return value;
  let m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(value);
  if (m) {
    const zone = m[8] ? (m[8].toUpperCase() === 'Z' ? 'Z' : `${m[8].slice(0, 3)}:${m[8].slice(-2)}`) : 'Z';
    notes.add('import.timestamp_assumed', `${where}: ${value}`);
    return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? '00'}${m[7] ?? ''}${zone}`;
  }
  m = /(\w+)\s(\d{1,2}),\s(\d{4})\s(\d{1,2}):(\d{1,2})(am|pm)/i.exec(value);   // June 19, 2023 2:20pm
  if (m && MONTHS.includes(m[1].slice(0, 3).toLowerCase())) {
    const hour = (Number(m[4]) % 12) + (m[6].toLowerCase() === 'pm' ? 12 : 0);
    notes.add('import.timestamp_assumed', `${where}: ${value}`);
    return `${m[3]}-${pad(MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1)}-${pad(m[2])}T${pad(hour)}:${pad(m[5])}:00Z`;
  }
  // 2024-07-12@01h31m37s123ms, 2024-7-12@01h31m37s, 2024-6-5 @14h 56m 50s 682ms
  m = /(\d{4})-(\d{1,2})-(\d{1,2})@(\d{1,2})h(\d{1,2})m(\d{1,2})s(?:(\d{1,3})ms)?/.exec(value)
    ?? /(\d{4})-(\d{1,2})-(\d{1,2}) @(\d{1,2})h (\d{1,2})m (\d{1,2})s (\d{1,3})ms/.exec(value);
  if (m) {
    notes.add('import.timestamp_assumed', `${where}: ${value}`);
    return `${m[1]}-${pad(m[2])}-${pad(m[3])}T${pad(m[4])}:${pad(m[5])}:${pad(m[6])}${m[7] ? `.${pad(m[7], 3)}` : ''}Z`;
  }
  return null;
}

/** Remove reserved connection names at any depth (spec §13.1); report where. */
function dropConnection(value, where, notes) {
  if (Array.isArray(value)) return value.map((v, i) => dropConnection(v, `${where}[${i}]`, notes));
  if (!isObj(value)) return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (CONNECTION_NAMES.has(k)) { notes.add('import.connection_dropped', `${where}.${k}`.replace(/^\./, '')); continue; }
    out[k] = dropConnection(v, where ? `${where}.${k}` : k, notes);
  }
  return out;
}

function slug(s, fallback) {
  const out = String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, '_').replace(/^[^a-z0-9]+/, '').replace(/[_.-]+$/, '').slice(0, 64);
  return !out || out === 'user' ? fallback : out;
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', txt: 'text/plain', pdf: 'application/pdf' };
function mimeOf(url) {
  const d = /^data:([a-z]+\/[A-Za-z0-9.+_-]+)[;,]/.exec(url);
  if (d) return d[1];
  const ext = /\.([A-Za-z0-9]{1,5})(?:[?#].*)?$/.exec(url)?.[1]?.toLowerCase();
  return MIME[ext] ?? 'application/octet-stream';
}
const isLink = (url) => typeof url === 'string' && /^(https:\/\/\S+|data:[^,]*,)/.test(url);

/** SillyTavern's role flags as a MORS role (Annex A.1). */
function roleOf(m) {
  const type = isObj(m.extra) ? m.extra.type : undefined;
  if (m.is_user === true) return { role: 'user', hidden: m.is_system === true, guessed: m.is_system === true };
  if (type === 'narrator') return { role: 'narrator', hidden: m.is_system === true };
  if (m.is_system === true) {
    if (typeof type === 'string' && type) return { role: 'system', hidden: true };
    if (Array.isArray(m.extra?.tool_invocations)) return { role: 'system', hidden: true };
    return { role: 'assistant', hidden: true, guessed: true };
  }
  return { role: 'assistant', hidden: false };
}

/** The members of one alternative's `extra` that MORS maps; the rest stays for native. */
function fromExtra(extra, { role, idPrefix, where, notes }) {
  const rest = isObj(extra) ? { ...extra } : {};
  const fields = {};
  const gen = {};
  if (typeof rest.api === 'string') { gen.api = rest.api; delete rest.api; }
  if (typeof rest.model === 'string') { gen.model = rest.model; delete rest.model; }
  if (role === 'assistant' && Number.isInteger(rest.token_count) && rest.token_count >= 0) {
    gen.tokens = { out: rest.token_count, counted: 'local' };
    delete rest.token_count;
  }
  if (typeof rest.reasoning === 'string' && rest.reasoning !== '') {
    const r = { text: rest.reasoning };
    delete rest.reasoning;
    if (typeof rest.reasoning_duration === 'number' && rest.reasoning_duration >= 0) { r.duration_ms = rest.reasoning_duration; delete rest.reasoning_duration; }
    if (typeof rest.reasoning_signature === 'string') { r.signature = rest.reasoning_signature; delete rest.reasoning_signature; }
    fields.reasoning = r;
  }
  if (role === 'narrator' && rest.type === 'narrator') delete rest.type;
  // tool calls: SillyTavern's objects also stay in native, which keeps their display names and signatures
  const calls = [];
  const call = (t) => {
    const c = { id: typeof t.id === 'string' && t.id ? t.id : `call-${calls.length}`,
      name: typeof t.name === 'string' && t.name ? t.name : typeof t.displayName === 'string' && t.displayName ? t.displayName : 'tool',
      arguments: t.parameters ?? {} };
    if (t.result !== undefined && t.result !== null) c.result = t.result;
    if (typeof t.error === 'string' && t.error) c.error = t.error;
    return c;
  };
  for (const seg of arr(rest.swipe_tool_calls)) {
    if (!isObj(seg)) continue;
    arr(seg.tool_invocations).filter(isObj).forEach((t, i) => {
      const c = call(t);
      if (i === 0 && typeof seg.text === 'string') c.text_before = seg.text;
      calls.push(c);
    });
  }
  for (const t of arr(rest.tool_invocations)) if (isObj(t)) calls.push(call(t));
  if (calls.length) fields.tool_calls = calls;
  // media: links become attachments; files on the SillyTavern server stay in native only
  const attachments = [];
  const media = (url, kind, name) => {
    if (typeof url !== 'string' || !url) return;
    if (!isLink(url)) { notes.add('import.native_kept', `${where} › a file on the SillyTavern server (${url.slice(0, 60)})`); return; }
    const a = { id: `${idPrefix}-a${attachments.length}`, kind, mime: mimeOf(url) };
    if (typeof name === 'string' && name) a.name = name;
    a.uri = url;
    attachments.push(a);
  };
  for (const m of arr(rest.media)) if (isObj(m)) media(m.url, m.type === 'video' ? 'video' : m.type === 'audio' ? 'audio' : 'image', m.title);
  if (typeof rest.image === 'string') media(rest.image, 'image');
  if (typeof rest.video === 'string') media(rest.video, 'video');
  if (isObj(rest.file)) media(rest.file.url, 'file', rest.file.name);
  for (const f of arr(rest.files)) if (isObj(f)) media(f.url, 'file', f.name);
  if (attachments.length) fields.attachments = attachments;
  if (Object.keys(gen).length) fields.gen = gen;
  return { fields, rest };
}

const ALT_ORDER = ['id', 'content', 'raw', 'created', 'updated', 'origin', 'edited', 'greeting_index', 'commit', 'manual', 'activated',
  'reasoning', 'tool_calls', 'attachments', 'gen', 'extensions', 'native'];
const MSG_ORDER = ['id', 'role', 'speaker', 'persona', 'greeting', 'hidden', 'hidden_from', 'active', 'swipes', ...ALT_ORDER.slice(1)];
const ordered = (o, keys) => Object.fromEntries([...keys.filter((k) => k in o).map((k) => [k, o[k]]), ...Object.entries(o).filter(([k]) => !keys.includes(k))]);

/** One alternative from a SillyTavern message (its top level) or a swipe_info entry. */
function alternative(src, ctx) {
  const alt = { content: typeof src.mes === 'string' ? src.mes : '' };
  const created = timeOf(src.send_date, `${ctx.where} send_date`, ctx.notes);
  if (created) alt.created = created;
  const { fields, rest } = fromExtra(src.extra, ctx);
  for (const key of ['gen_started', 'gen_finished']) {
    const t = timeOf(src[key], `${ctx.where} ${key}`, ctx.notes);
    if (t) fields.gen = { ...(fields.gen ?? {}), [key === 'gen_started' ? 'started' : 'finished']: t };
  }
  Object.assign(alt, fields);
  if (ctx.greetingIndex !== undefined) alt.greeting_index = ctx.greetingIndex;
  return { alt, rest };
}

/**
 * SillyTavern chat (JSON Lines text, or its objects) -> MORS Chat 0.1, as its JSON equivalent.
 * @param {string|object[]} input
 * @param {{filename?: string, source?: {text: string, filename?: string}}} [opts]  source: the chat a branch came from
 */
export function stChatToMors(input, { filename, source } = {}) {
  const text = typeof input === 'string' ? input : null;
  const notes = makeCollector(CHAT_IMPORT_NOTES);
  const lines = (text !== null ? readStChat(text) : input).map((o, n) => dropConnection(o, `line ${n + 1}`, notes));
  const [header, ...stMessages] = lines;
  const meta = isObj(header.chat_metadata) ? { ...header.chat_metadata } : null;
  const rest = meta ? { ...meta } : {};
  const headLine = { ...header };
  delete headLine.chat_metadata;

  const { id, generated } = chatIdOf(header, filename, text);
  if (!generated) delete rest.integrity;
  else notes.add('import.ids_generated', 'the chat, whose file has no integrity id');

  // roles, greetings and members
  const roles = stMessages.map((m) => (isObj(m) ? roleOf(m) : { role: 'assistant', hidden: false }));
  const firstUser = roles.findIndex((r) => r.role === 'user');
  const isGroup = stMessages.some((m) => typeof m?.original_avatar === 'string' && m.original_avatar);
  const greeting = [];
  for (let k = 0; k < stMessages.length && (firstUser < 0 || k < firstUser); k++) {
    const m = stMessages[k];
    const generatedReply = m.gen_started !== undefined || typeof m.extra?.api === 'string' || typeof m.extra?.model === 'string';
    if (roles[k].role !== 'assistant' || roles[k].hidden || generatedReply) break;
    greeting[k] = true;
  }
  const members = [];
  const memberOf = new Map();
  const refs = {};
  const memberFor = (m) => {
    const key = isGroup ? (typeof m.original_avatar === 'string' && m.original_avatar ? `a:${m.original_avatar}` : `n:${m.name}`) : 'solo';
    if (memberOf.has(key)) return memberOf.get(key);
    const name = typeof m.name === 'string' && m.name ? m.name : baseName(filename)?.split(' - ')[0] || 'Character';
    let mid = slug(isGroup && key.startsWith('a:') ? key.slice(2).replace(/\.[A-Za-z0-9]+$/, '') : name, 'char');
    for (let n = 2; members.some((x) => x.id === mid); n++) mid = `${mid.slice(0, 60)}_${n}`;
    let refKey = isGroup ? `card_${mid.replace(/[^a-z0-9_]/g, '_')}`.slice(0, 64) : 'card';
    for (let n = 2; refKey in refs; n++) refKey = `${refKey.slice(0, 60)}_${n}`;
    const member = { id: mid, name, ref: refKey };
    refs[refKey] = { kind: 'card', name };
    members.push(member);
    memberOf.set(key, member);
    notes.add('import.ref_unresolved', `the card of ${name}`);
    return member;
  };
  stMessages.forEach((m, k) => { if (roles[k].role === 'assistant') memberFor(m); });
  if (!members.length) memberFor({});
  if (isGroup) notes.add('import.members_inferred', members.map((m) => m.name).join(', '));
  notes.add('import.ids_generated', `${stMessages.length} message${stMessages.length === 1 ? '' : 's'}`);

  // settings and references from chat_metadata
  const settings = {};
  if (typeof rest.world_info === 'string' && rest.world_info) {
    refs.chat_lore = { kind: 'lorebook', name: rest.world_info, binding: 'chat', scope: 'chat' };
    notes.add('import.ref_unresolved', `the chat lorebook "${rest.world_info}"`);
    delete rest.world_info;
  }
  if (typeof rest.persona === 'string' && rest.persona) {
    const names = [...new Set(stMessages.filter((m, k) => roles[k].role === 'user' && typeof m.name === 'string').map((m) => m.name))];
    const name = names.length === 1 ? names[0] : rest.persona.replace(/\.[A-Za-z0-9]+$/, '');
    refs.persona = { kind: 'persona', name };
    settings.persona = { name, ref: 'persona' };
    notes.add('import.ref_unresolved', `the persona "${name}" (SillyTavern names it by its picture, ${rest.persona})`);
  }
  if (rest.note_interval === 0) {
    settings.author_note = null;
  } else if (['note_prompt', 'note_depth', 'note_position', 'note_role', 'note_interval'].some((k) => k in rest)) {
    const note = { text: typeof rest.note_prompt === 'string' ? rest.note_prompt : '' };
    if (typeof rest.note_prompt === 'string') delete rest.note_prompt;
    if (Number.isInteger(rest.note_depth) && rest.note_depth >= 0) { note.depth = rest.note_depth; delete rest.note_depth; }
    if (rest.note_role in NOTE_ROLE) { note.role = NOTE_ROLE[rest.note_role]; delete rest.note_role; }
    if (rest.note_position in NOTE_POSITION) { note.position = NOTE_POSITION[rest.note_position]; delete rest.note_position; }
    if (Number.isInteger(rest.note_interval) && rest.note_interval >= 1) { note.interval = rest.note_interval; delete rest.note_interval; }
    settings.author_note = note;
  }
  const card = {};
  for (const f of CARD_FIELDS) if (typeof rest[f] === 'string') { card[f] = rest[f]; delete rest[f]; }
  if (Object.keys(card).length) settings.card = card;

  // messages
  const messages = stMessages.map((m, k) => {
    const where = `line ${k + 2}`;
    const { role, hidden, guessed } = roles[k];
    const msg = { id: `st-${k}`, role };
    if (role === 'assistant') msg.speaker = memberFor(m).id;
    if (role === 'user') {
      msg.speaker = 'user';
      if (typeof m.name === 'string') msg.persona = { name: m.name };
    }
    if (greeting[k]) msg.greeting = true;
    if (hidden) msg.hidden = true;
    if (guessed) notes.add('import.hidden_mapped', where);
    const lineRest = { ...m };
    for (const key of LINE_MAPPED) delete lineRest[key];
    if (role === 'user' || role === 'assistant') delete lineRest.name;
    const native = {};
    if (Object.keys(lineRest).length) native.line = lineRest;
    const top = { mes: m.mes, send_date: m.send_date, gen_started: m.gen_started, gen_finished: m.gen_finished, extra: m.extra };
    if (Array.isArray(m.swipes) && m.swipes.length) {
      let active = Number.isInteger(m.swipe_id) ? m.swipe_id : 0;
      if (active < 0 || active >= m.swipes.length) {
        const to = Math.min(Math.max(active, 0), m.swipes.length - 1);
        notes.add('import.swipe_clamped', `${where}: ${m.swipe_id} → ${to}`);
        active = to;
      }
      msg.active = active;
      msg.swipes = m.swipes.map((s, j) => {
        const info = isObj(m.swipe_info?.[j]) ? m.swipe_info[j] : {};
        const src = j === active ? top : { mes: s, send_date: info.send_date, gen_started: info.gen_started, gen_finished: info.gen_finished, extra: info.extra };
        const { alt, rest: extraRest } = alternative(src, { role, idPrefix: `st-${k}-s${j}`, where: `${where} swipe ${j}`, notes, greetingIndex: greeting[k] ? j : undefined });
        if (Object.keys(extraRest).length) alt.native = { [ST_NATIVE]: { extra: extraRest } };
        return ordered(alt, ALT_ORDER);
      });
    } else {
      const { alt, rest: extraRest } = alternative(top, { role, idPrefix: `st-${k}`, where, notes, greetingIndex: greeting[k] ? 0 : undefined });
      Object.assign(msg, alt);
      if (Object.keys(extraRest).length) native.extra = extraRest;
    }
    if (Object.keys(native).length) msg.native = { [ST_NATIVE]: native };
    return msg;
  });

  // the memory (Summarize): the latest one, as the chat's memory; each message keeps its own for the way back
  for (let k = messages.length - 1; k >= 0; k--) {
    const m = messages[k];
    const alt = Array.isArray(m.swipes) ? m.swipes[m.active] : m;
    const extra = Array.isArray(m.swipes) ? alt.native?.[ST_NATIVE]?.extra : m.native?.[ST_NATIVE]?.extra;
    if (typeof extra?.memory === 'string' && extra.memory) { settings.memory = extra.memory; break; }
  }

  // a branch: the source chat gives the fork point (bookmarks.js records it there, not in the branch)
  let fork;
  if (typeof rest.main_chat === 'string' && rest.main_chat) {
    const name = rest.main_chat;
    const found = source ? forkPoint(source, filename, stMessages) : null;
    if (found) {
      fork = found;
      delete rest.main_chat;
      notes.add('import.fork_by_name', `"${name}": continues from message ${fork.message}`);
    } else {
      notes.add('import.fork_by_name', source ? `"${name}": the source chat does not contain the fork point` : `"${name}": the fork point is not in this file`);
    }
  }

  // MORS state that rode in SillyTavern (MORS State draft §12.4), read as its §12.3 says
  let state;
  if (isObj(rest.mors_state) && rest.mors_state.format === 'mors.state') {
    state = stateFrom(rest.mors_state, messages, notes);
    delete rest.mors_state;
  }

  const kept = [...Object.keys(rest).map((k) => `chat_metadata.${k}`), ...Object.keys(headLine).filter((k) => k !== 'user_name' && k !== 'character_name')];
  const counts = new Map();
  for (const m of messages) {
    for (const k of Object.keys(m.native?.[ST_NATIVE]?.line ?? {})) if (k !== 'name') counts.set(k, (counts.get(k) ?? 0) + 1);
    const alts = Array.isArray(m.swipes) ? m.swipes : [m];
    const seenHere = new Set();
    for (const a of alts) for (const k of Object.keys((a === m ? m.native?.[ST_NATIVE]?.extra : a.native?.[ST_NATIVE]?.extra) ?? {})) seenHere.add(`extra.${k}`);
    for (const k of seenHere) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  for (const k of kept) notes.add('import.native_kept', k);
  for (const [k, n] of counts) notes.add('import.native_kept', `${k} (${n} message${n === 1 ? '' : 's'})`);

  const doc = { format: 'mors.chat', version: '0.1', id };
  const title = baseName(filename);
  if (title) doc.title = title;
  doc.producer = { name: 'mors-convert', version: `from SillyTavern ${ST_CHAT_VERSION}` };
  if (fork) doc.fork = fork;
  if (Object.keys(refs).length) doc.refs = refs;
  doc.members = members;
  if (Object.keys(settings).length) doc.settings = settings;
  if (state) doc.state = state;
  const headNative = { ...headLine };
  if (meta) headNative.chat_metadata = rest;
  doc.native = { [ST_NATIVE]: { line: headNative } };
  doc.messages = messages.map((m) => ordered(m, MSG_ORDER));

  // what the mapping cannot regenerate is restored verbatim on the way back
  const back = morsChatToSt(doc).lines;
  const headRestore = restoreFor(header, back[0]);
  if (headRestore) doc.native[ST_NATIVE].restore = headRestore;
  doc.messages.forEach((m, k) => {
    const r = restoreFor(stMessages[k], back[k + 1]);
    if (!r) return;
    m.native = m.native ?? {};
    m.native[ST_NATIVE] = { ...(m.native[ST_NATIVE] ?? {}), restore: r };
  });
  return { doc, notes: notes.list() };
}

/** The fork point of a branch file in its source chat (Annex A.1): by extra.branches / bookmark_link, else the shared prefix. */
function forkPoint(source, filename, branchMessages) {
  const lines = readStChat(source.text);
  const [srcHeader, ...srcMessages] = lines;
  const branchName = baseName(filename);
  let k = branchName === null ? -1 : srcMessages.findIndex((m) => isObj(m?.extra)
    && ((Array.isArray(m.extra.branches) && m.extra.branches.includes(branchName)) || m.extra.bookmark_link === branchName));
  if (k < 0) {
    let n = 0;
    while (n < srcMessages.length && n < branchMessages.length && srcMessages[n]?.name === branchMessages[n]?.name && srcMessages[n]?.mes === branchMessages[n]?.mes) n++;
    k = n - 1;
  }
  if (k < 0 || k >= branchMessages.length) return null;
  const fork = { chat: chatIdOf(srcHeader, source.filename, source.text).id, message: `st-${k}` };
  const m = branchMessages[k];
  if (Array.isArray(m?.swipes) && m.swipes.length > 1) fork.swipe = Number.isInteger(m.swipe_id) && m.swipe_id >= 0 && m.swipe_id < m.swipes.length ? m.swipe_id : 0;
  return fork;
}

function stateFrom(s, messages, notes) {
  const state = { level: ['S0', 'S1', 'S2'].includes(s.level) ? s.level : 'S1' };
  if (state.level === 'S2' && Number.isInteger(s.window) && s.window >= 1) state.window = s.window;
  state.owners = arr(s.owners);
  const head = isObj(s.head) ? s.head : { chat: {}, picks: {} };
  const log = isObj(s.log) && Array.isArray(s.log.messages) ? s.log : null;
  const fits = log && log.messages.length === messages.length && log.messages.every((lm, i) => {
    const m = messages[i];
    const count = Array.isArray(m.swipes) ? m.swipes.length : 1;
    return isObj(lm) && arr(lm.swipes).length <= count && (lm.active ?? 0) === (Array.isArray(m.swipes) ? m.active : 0);
  });
  if (fits) {
    log.messages.forEach((lm, i) => {
      const m = messages[i];
      arr(lm.swipes).forEach((e, j) => {
        if (!isObj(e)) return;
        const alt = Array.isArray(m.swipes) ? m.swipes[j] : m;
        if (isObj(e.commit)) alt.commit = e.commit;
        if (Array.isArray(e.manual)) alt.manual = e.manual;
        if (Array.isArray(m.swipes)) m.swipes[j] = ordered(alt, ALT_ORDER);
      });
    });
    if (isObj(log.start)) state.start = log.start;
  } else {
    state.start = { base: head };
    notes.add('state.import', log ? 'its log does not match the messages' : 'it has no log');
  }
  state.head = head;
  return state;
}

// --- writing ---------------------------------------------------------------------------------------------------------

const alternativesOf = (m) => (Array.isArray(m.swipes) ? m.swipes : [m]);

/** SillyTavern `swipe_tool_calls` segments from MORS tool calls: a call with `text_before` starts a segment. */
function segments(calls) {
  const out = [];
  for (const c of calls) {
    if (!out.length || typeof c.text_before === 'string') out.push({ text: textOf(c.text_before), tool_invocations: [] });
    out.at(-1).tool_invocations.push(invocation(c));
  }
  return out;
}
function invocation(c) {
  const t = { id: c.id, displayName: c.name, name: c.name, parameters: typeof c.arguments === 'string' ? c.arguments : JSON.stringify(c.arguments ?? {}) };
  t.result = c.result === undefined ? '' : typeof c.result === 'string' ? c.result : JSON.stringify(c.result);
  if (typeof c.error === 'string') t.error = c.error;
  return t;
}

function extraFor(alt, msg, notes) {
  const e = {};
  const g = isObj(alt.gen) ? alt.gen : {};
  if (typeof g.api === 'string') e.api = g.api;
  if (typeof g.model === 'string') e.model = g.model;
  if (msg.role === 'assistant' && g.tokens?.counted === 'local' && Number.isInteger(g.tokens.out)) e.token_count = g.tokens.out;
  if (isObj(alt.reasoning)) {
    e.reasoning = textOf(alt.reasoning.text);
    if (alt.reasoning.duration_ms !== undefined) e.reasoning_duration = alt.reasoning.duration_ms;
    if (alt.reasoning.signature !== undefined) e.reasoning_signature = alt.reasoning.signature;
  }
  const nat = (alt === msg ? msg.native?.[ST_NATIVE]?.extra : alt.native?.[ST_NATIVE]?.extra) ?? {};
  const calls = arr(alt.tool_calls).filter(isObj);
  if (calls.length && !('swipe_tool_calls' in nat) && !('tool_invocations' in nat)) {
    if (msg.role === 'system') e.tool_invocations = calls.map(invocation);
    else e.swipe_tool_calls = segments(calls);
  }
  const atts = arr(alt.attachments).filter(isObj);
  const links = atts.filter((a) => isLink(a.uri));
  for (const a of atts) if (!isLink(a.uri)) notes?.add('export.attachments_lost', `${msg.id}: ${textOf(a.name) || a.id}`);
  const pictures = links.filter((a) => a.kind !== 'file');
  const files = links.filter((a) => a.kind === 'file');
  if (pictures.length && !('media' in nat)) e.media = pictures.map((a) => ({ url: a.uri, type: a.kind, ...(typeof a.name === 'string' ? { title: a.name } : {}) }));
  if (files.length && !('files' in nat)) e.files = files.map((a) => ({ url: a.uri, ...(typeof a.name === 'string' ? { name: a.name } : {}), ...(Number.isInteger(a.size) ? { size: a.size } : {}) }));
  return Object.assign(e, clone(nat));
}

function stateDocument(doc) {
  const s = doc.state;
  const messages = arr(doc.messages);
  const last = messages.at(-1);
  const out = { format: 'mors.state', version: '0.1', owners: s.owners, level: s.level };
  if (s.window !== undefined) out.window = s.window;
  out.position = { messages: messages.length };
  if (last) out.position.last = { id: last.id, ...(Array.isArray(last.swipes) ? { swipe: last.active } : {}) };
  out.head = s.head;
  out.log = { ...(s.start ? { start: s.start } : {}), messages: messages.map((m) => ({
    id: m.id, role: m.role === 'narrator' ? 'system' : m.role, ...(m.greeting ? { greeting: true } : {}),
    ...(Array.isArray(m.swipes) ? { active: m.active } : {}),
    swipes: alternativesOf(m).map((a) => ({ ...(a.commit ? { commit: a.commit } : {}), ...(a.manual ? { manual: a.manual } : {}) })),
  })) };
  return out;
}

/**
 * MORS Chat 0.1 (JSON Lines text, JSON text or the JSON equivalent) -> SillyTavern chat file lines (Annex A.2).
 * @returns {{lines: object[], text: string, notes: object[]}}
 */
export function morsChatToSt(input) {
  const doc = readMorsChat(input);
  const notes = makeCollector(CHAT_EXPORT_NOTES);
  const messages = arr(doc.messages).filter(isObj);
  const members = new Map(arr(doc.members).filter(isObj).map((m) => [m.id, m]));
  const refs = isObj(doc.refs) ? doc.refs : {};
  const settings = isObj(doc.settings) ? doc.settings : {};
  const headNative = doc.native?.[ST_NATIVE] ?? {};

  // header
  const meta = {};
  if (typeof doc.id === 'string') meta.integrity = doc.id;
  if (messages.some((m) => m.role === 'user')) meta.tainted = true;
  if (isObj(settings.author_note)) {
    const n = settings.author_note;
    meta.note_prompt = textOf(n.text);
    if (n.interval !== undefined) meta.note_interval = n.interval;
    if (n.depth !== undefined) meta.note_depth = n.depth;
    if (n.position in NOTE_POSITION_ST) meta.note_position = NOTE_POSITION_ST[n.position];
    if (n.role in NOTE_ROLE_ST) meta.note_role = NOTE_ROLE_ST[n.role];
  } else if (settings.author_note === null) meta.note_interval = 0;
  const chatBook = Object.values(refs).find((r) => isObj(r) && r.kind === 'lorebook' && r.scope === 'chat');
  if (chatBook) meta.world_info = textOf(chatBook.name);
  for (const f of CARD_FIELDS) if (isObj(settings.card) && typeof settings.card[f] === 'string') meta[f] = settings.card[f];
  if (isObj(doc.fork)) {
    meta.main_chat = doc.fork.chat;
    if (!headNative.restore) notes.add('export.fork_by_id', doc.fork.chat);
  }
  if (isObj(doc.state)) {
    meta.mors_state = stateDocument(doc);
    notes.add('export.state_carried');
  }
  const lineNative = isObj(headNative.line) ? headNative.line : {};
  const headerLine = { chat_metadata: { ...meta, ...clone(lineNative.chat_metadata ?? {}) }, user_name: 'unused', character_name: 'unused' };
  for (const [k, v] of Object.entries(lineNative)) if (k !== 'chat_metadata') headerLine[k] = clone(v);
  const lines = [applyRestore(headerLine, headNative.restore)];

  // messages
  const fromSt = isObj(headNative.line);
  const lost = new Set();
  messages.forEach((m, i) => {
    const nat = m.native?.[ST_NATIVE] ?? {};
    const alts = alternativesOf(m).filter(isObj);
    const active = Array.isArray(m.swipes) ? Math.min(Math.max(Number.isInteger(m.active) ? m.active : 0, 0), alts.length - 1) : 0;
    const act = alts[active] ?? { content: '' };
    const line = {};
    if (m.role === 'user') line.name = textOf(m.persona?.name) || textOf(settings.persona?.name) || 'User';
    else if (m.role === 'assistant' || members.has(m.speaker)) line.name = textOf(members.get(m.speaker)?.name) || String(m.speaker ?? 'Character');
    else line.name = 'System';
    line.is_user = m.role === 'user';
    let isSystem = m.hidden === true;
    const extra = extraFor(act, m, notes);
    if (m.role === 'narrator') extra.type = 'narrator';
    if (m.role === 'system') {
      if (m.hidden === true) {
        if (!('type' in extra) && !('tool_invocations' in extra)) extra.type = 'comment';
      } else {
        extra.type = 'narrator';
        notes.add('export.system_as_narrator', m.id);
      }
    }
    line.is_system = isSystem;
    if (typeof act.created === 'string') line.send_date = act.created;
    line.mes = textOf(act.content);
    if (typeof act.gen?.started === 'string') line.gen_started = act.gen.started;
    if (typeof act.gen?.finished === 'string') line.gen_finished = act.gen.finished;
    line.extra = extra;
    if (Array.isArray(m.swipes)) {
      line.swipe_id = active;
      line.swipes = alts.map((a) => textOf(a.content));
      line.swipe_info = alts.map((a, j) => {
        const info = {};
        if (typeof a.created === 'string') info.send_date = a.created;
        if (typeof a.gen?.started === 'string') info.gen_started = a.gen.started;
        if (typeof a.gen?.finished === 'string') info.gen_finished = a.gen.finished;
        info.extra = j === active ? clone(extra) : extraFor(a, m, notes);
        return info;
      });
    }
    for (const [k, v] of Object.entries(isObj(nat.line) ? nat.line : {})) line[k] = clone(v);
    lines.push(applyRestore(line, nat.restore));

    if (m.id !== `st-${i}`) lost.add('ids');
    if (arr(m.hidden_from).length) notes.add('export.records_lost', `${m.id}: hidden_from`);
    for (const a of alts) {
      if (arr(a.activated).length) lost.add('activated');
      for (const k of ['raw', 'origin', 'edited']) if (k in a && !fromSt) notes.add('export.records_lost', `${m.id}: ${k}`);
      const g = isObj(a.gen) ? a.gen : {};
      const kept = ['api', 'model', 'started', 'finished', ...(g.tokens?.counted === 'local' && Object.keys(g.tokens).length === 2 ? ['tokens'] : [])];
      if (!fromSt && Object.keys(g).some((k) => !kept.includes(k))) notes.add('export.records_lost', `${m.id}: generation data (${Object.keys(g).filter((k) => !kept.includes(k)).join(', ')})`);
      if ((a.commit || a.manual) && !isObj(doc.state)) notes.add('export.commits_lost', m.id);
    }
  });
  // a chat memory with no message that carries it goes on the last message, as SillyTavern's Summarize keeps it
  if (typeof settings.memory === 'string' && settings.memory && lines.length > 1 && !lines.slice(1).some((l) => isObj(l.extra) && 'memory' in l.extra)) {
    lines.at(-1).extra = { ...(lines.at(-1).extra ?? {}), memory: settings.memory };
  }
  if (lost.has('ids')) notes.add('export.ids_lost');
  if (lost.has('activated')) notes.add('export.activation_lost');
  for (const [key, r] of Object.entries(refs)) {
    if (!isObj(r) || r === chatBook) continue;
    if (!fromSt || r.id || r.sha256 || r.version) notes.add('export.refs_lost', `${r.kind} "${textOf(r.name) || key}"`);
  }
  return { lines, text: lines.map((l) => JSON.stringify(l)).join('\n') + '\n', notes: notes.list() };
}
