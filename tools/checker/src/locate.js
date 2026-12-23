// SPDX-License-Identifier: Apache-2.0
// Where a finding is in the file: from its JSON pointer (`path`, or one worked out from `where`) and its position
// inside a string (`pos`) to a line and column of the file itself, for editors and CI annotations.

/** Every value of a JSON text by JSON pointer: `{ start, end }` offsets (UTF-16) of the value. */
export function jsonLocations(text) {
  const map = new Map();
  let i = 0;
  const ws = () => { while (i < text.length && ' \t\n\r'.includes(text[i])) i++; };
  const str = () => {
    i++;
    let out = '';
    while (i < text.length && text[i] !== '"') {
      if (text[i] === '\\') {
        const e = text[i + 1];
        if (e === 'u') { out += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16)); i += 6; continue; }
        out += { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' }[e] ?? e;
        i += 2;
        continue;
      }
      out += text[i++];
    }
    i++;
    return out;
  };
  const value = (ptr) => {
    ws();
    const start = i;
    const c = text[i];
    if (c === '{') {
      i++;
      ws();
      if (text[i] === '}') i++;
      else {
        for (;;) {
          ws();
          const key = str();
          ws();
          i++; // :
          value(`${ptr}/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`);
          ws();
          if (text[i++] === '}') break;
        }
      }
    } else if (c === '[') {
      i++;
      ws();
      if (text[i] === ']') i++;
      else {
        for (let n = 0; ; n++) {
          value(`${ptr}/${n}`);
          ws();
          if (text[i++] === ']') break;
        }
      }
    } else if (c === '"') str();
    else { while (i < text.length && !',]} \t\n\r'.includes(text[i])) i++; }
    map.set(ptr, { start, end: i });
  };
  try { value(''); } catch { /* a broken file: what was read so far */ }
  return map;
}

/** 1-based line and column (UTF-16 code units) of an offset in a text. */
export function lineCol(text, offset) {
  let line = 1;
  let last = -1;
  for (let k = 0; k < offset && k < text.length; k++) {
    if (text[k] === '\n' || (text[k] === '\r' && text[k + 1] !== '\n')) { line++; last = k; }
  }
  return { line, col: offset - last };
}

/** Offset in the file of the character at `decoded` (0-based) inside the JSON string that starts at `start`. */
function rawOffset(text, start, decoded) {
  let i = start + 1;
  for (let n = 0; n < decoded && i < text.length && text[i] !== '"'; n++) i += text[i] === '\\' ? (text[i + 1] === 'u' ? 6 : 2) : 1;
  return i;
}

/** 0-based offset of a 1-based line and column inside a decoded string. */
function offsetIn(s, { line, col }) {
  let off = 0;
  for (let l = 1; l < line; l++) {
    const m = /\r\n|\r|\n/.exec(s.slice(off));
    if (!m) break;
    off += m.index + m[0].length;
  }
  return off + col - 1;
}

const COLLECTIONS = { block: 'blocks', option: 'options', capture: 'captures', transform: 'transforms', variable: 'variables',
  group: 'groups', entry: 'entries' };

/** A JSON pointer for a finding: its own `path`, or one worked out from its `where` label (`block "x" › content`). */
export function pointerOf(item, doc) {
  if (typeof item.path === 'string') return item.path;
  const parts = String(item.where ?? '').split(' › ');
  const m = /^(\w+) "(.+)"$/.exec(parts[0]) ?? /^(entry) (\d+)$/.exec(parts[0]);
  if (!m || !COLLECTIONS[m[1]] || !Array.isArray(doc?.[COLLECTIONS[m[1]]])) return '';
  const list = doc[COLLECTIONS[m[1]]];
  const index = /^\d+$/.test(m[2]) && m[1] === 'entry' && !list.some((x) => x?.id === m[2])
    ? Number(m[2]) - 1
    : list.findIndex((x) => x && (x.id === m[2] || x.name === m[2] || (m[1] === 'entry' && typeof x.title === 'string' && x.title.trim() === m[2])));
  if (index < 0) return '';
  let ptr = `/${COLLECTIONS[m[1]]}/${index}`;
  for (const p of parts.slice(1)) {
    const t = /^trigger (\d+)$/.exec(p);
    if (t) { ptr += `/activation/triggers/${Number(t[1]) - 1}`; continue; }
    if (/^[a-z_]+$/.test(p)) ptr += m[1] === 'entry' && ['window', 'group'].includes(p) ? `/activation/${p}` : `/${p}`;
  }
  return ptr;
}

/** Line and column in the file for a finding; the nearest known value when the exact one is not found. */
export function locate(item, text, doc, locations = jsonLocations(text)) {
  let ptr = pointerOf(item, doc);
  while (ptr && !locations.has(ptr)) ptr = ptr.slice(0, ptr.lastIndexOf('/'));
  const at = locations.get(ptr ?? '') ?? { start: 0 };
  let offset = at.start;
  if (item.pos && text[at.start] === '"') {
    const value = ptr.split('/').slice(1).reduce((v, k) => v?.[k.replace(/~1/g, '/').replace(/~0/g, '~')], doc);
    if (typeof value === 'string') offset = rawOffset(text, at.start, offsetIn(value, item.pos));
  }
  return lineCol(text, offset);
}
