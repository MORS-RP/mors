// SPDX-License-Identifier: Apache-2.0
// What kind of file is this? MORS files carry "format"; other apps' files are recognised by shape.

// The newest version of each format; MORS_VERSIONS lists every version the checker reads.
export const MORS_FORMATS = { 'mors.preset': '0.1', 'mors.lore': '0.2', 'mors.trace': '0.3', 'mors.chat': '0.1' };
export const MORS_VERSIONS = { 'mors.preset': ['0.1'], 'mors.lore': ['0.1', '0.2'], 'mors.trace': ['0.2', '0.3'], 'mors.chat': ['0.1'] };

const LABELS = {
  preset: 'MORS preset',
  lore: 'MORS lorebook',
  trace: 'MORS trace',
  chat: 'MORS chat',
  'st-chat': 'SillyTavern chat',
  'mors-test': 'MORS test file',
  'st-worldinfo': 'SillyTavern lorebook (World Info)',
  card: 'Character card',
  'card-book': 'Character card lorebook',
  'st-preset': 'Chat completion preset (SillyTavern format)',
  'agnai-memory': 'Agnai memory book',
  'st-regex': 'SillyTavern regex scripts',
  unknown: 'Unknown file',
};

export const labelFor = (kind) => LABELS[kind] ?? kind;

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** @returns {{kind: string, version?: string, card?: object, book?: object}} */
const isRegexScript = (x) => isObj(x) && typeof x.findRegex === 'string' && ('scriptName' in x || 'replaceString' in x);

export function detect(doc) {
  // SillyTavern's Regex extension exports one script or a list of them; they belong with a preset
  if (Array.isArray(doc) && doc.length > 0 && doc.every(isRegexScript)) return { kind: 'st-regex' };
  if (isRegexScript(doc)) return { kind: 'st-regex' };
  if (!isObj(doc)) return { kind: 'unknown' };
  if (typeof doc.format === 'string') {
    if (doc.format in MORS_FORMATS) return { kind: doc.format.slice(5), version: doc.version };
    if (doc.format.startsWith('mors.')) return { kind: 'mors-test', version: doc.version };
  }
  // SillyTavern chat file with only its header line (a longer one is JSON Lines; index.js reads those)
  if (isObj(doc.chat_metadata) && ('user_name' in doc || 'character_name' in doc)) return { kind: 'st-chat' };
  // Character Card V2 / V3 (also as exported by most apps)
  if ((doc.spec === 'chara_card_v2' || doc.spec === 'chara_card_v3') && isObj(doc.data)) {
    return { kind: 'card', version: doc.spec === 'chara_card_v3' ? 'V3' : 'V2', card: doc.data, book: doc.data.character_book };
  }
  // Character Card V3 lorebook export
  if (doc.spec === 'lorebook_v3' && isObj(doc.data)) return { kind: 'card-book', book: doc.data };
  // SillyTavern World Info: entries keyed by uid
  if (isObj(doc.entries)) {
    const values = Object.values(doc.entries);
    if (values.length === 0 || values.some((e) => isObj(e) && ('uid' in e || Array.isArray(e.key)))) return { kind: 'st-worldinfo' };
  }
  if (Array.isArray(doc.entries)) {
    const first = doc.entries.find(isObj);
    if (doc.kind === 'memory' || (first && 'entry' in first && 'keywords' in first)) return { kind: 'agnai-memory' };
    if (!first || 'keys' in first || 'content' in first) return { kind: 'card-book', book: doc };
  }
  // SillyTavern chat completion preset
  if (Array.isArray(doc.prompts) && ('prompt_order' in doc || doc.prompts.some((p) => isObj(p) && 'identifier' in p))) {
    return { kind: 'st-preset' };
  }
  return { kind: 'unknown' };
}

/** Read a PNG and return the JSON text of an embedded character card (chunks "ccv3" or "chara"), or null. */
export function cardFromPng(bytes) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 8 || sig.some((b, i) => bytes[i] !== b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const latin1 = (from, to) => { let s = ''; for (let i = from; i < to; i++) s += String.fromCharCode(bytes[i]); return s; };
  const found = {};
  let at = 8;
  while (at + 8 <= bytes.length) {
    const len = view.getUint32(at);
    const type = latin1(at + 4, at + 8);
    const start = at + 8;
    const end = start + len;
    if (end > bytes.length) break;
    if (type === 'tEXt') {
      let z = start;
      while (z < end && bytes[z] !== 0) z++;
      const key = latin1(start, z).toLowerCase();
      if (key === 'ccv3' || key === 'chara') found[key] = latin1(z + 1, end);
    }
    if (type === 'IEND') break;
    at = end + 4;
  }
  const b64 = found.ccv3 ?? found.chara;
  if (!b64) return null;
  try {
    const bin = atob(b64.trim());
    const raw = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(raw);
  } catch {
    return null;
  }
}
