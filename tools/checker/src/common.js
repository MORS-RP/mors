// SPDX-License-Identifier: Apache-2.0
// Helpers shared by the preset and lorebook checks.

export const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
export const arr = (x) => (Array.isArray(x) ? x : []);
export const objs = (x) => arr(x).map((item, index) => ({ item, index })).filter(({ item }) => isObj(item));

/** Reserved member names for connection data (Preset §12). */
export const CONNECTION_NAMES = new Set(['api_key', 'apiKey', 'secret_key', 'access_token', 'password', 'proxy',
  'proxy_password', 'reverse_proxy', 'endpoint', 'custom_url', 'api_url', 'base_url']);

/** Visit every member: fn(pathParts, key, value). */
export function walk(node, fn, parts = []) {
  if (Array.isArray(node)) node.forEach((v, i) => { fn([...parts, i], i, v); walk(v, fn, [...parts, i]); });
  else if (isObj(node)) for (const [k, v] of Object.entries(node)) { fn([...parts, k], k, v); walk(v, fn, [...parts, k]); }
}

export const pointer = (parts) => parts.map((p) => '/' + String(p).replace(/~/g, '~0').replace(/\//g, '~1')).join('');

/** Offset of the first `<%` that has a later `%>`, or -1 (Preset §11 rule 1). */
export function foreignTemplateAt(text) {
  const i = text.indexOf('<%');
  return i >= 0 && text.indexOf('%>', i + 2) >= 0 ? i : -1;
}

/** `{{…}}` in data text other than the name tokens of Preset §6.4. Returns the first one or null. */
export function firstMacro(text) {
  const re = /\{\{([\s\S]*?)\}\}/g;
  let m;
  while ((m = re.exec(text))) {
    if (/^(char|user)$/i.test(m[1])) continue;
    return { at: m.index, text: m[0].length > 40 ? m[0].slice(0, 37) + '…' : m[0] };
  }
  return null;
}

/** `[[name]]` slots that an app extension fills in at run time; other apps send them as written. */
export const PLACEHOLDER = /\[\[[^\[\]\n]{1,60}\]\]/g;
export function placeholdersIn(text) {
  return typeof text === 'string' ? [...new Set(text.match(PLACEHOLDER) ?? [])] : [];
}
