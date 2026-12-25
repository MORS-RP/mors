// SPDX-License-Identifier: Apache-2.0
// Character Card V3 decorators at the start of a lorebook entry's content (`@@name value`, `@@@` fallbacks), read the
// way SillyTavern 1.20.1 reads them (parseDecorators and its use in world-info.js):
// - only a content that starts with `@@` has decorators; every leading line that starts with `@@` is one, and the
//   text after them is the entry's content (if no other line follows, the content is left as it is);
// - a line is "known" when it starts with `@@activate` or `@@dont_activate` (so `@@activate_only_after 3` counts as
//   known, but is not acted on); a `@@@` line is read only when the line before it was not known;
// - SillyTavern acts only on a line that is exactly `@@activate` (the entry activates whatever its keys) or exactly
//   `@@dont_activate` (the entry never activates, constant or not; `@@activate` wins). It ignores every other one.

const ST_KNOWN = ['@@activate', '@@dont_activate'];

/** Card V3 and Risu decorators that, in apps that follow them, limit when an entry activates (Lore §7). */
export const LIMITING = new Set(['activate_only_after', 'activate_only_every', 'dont_activate_after_match', 'is_greeting',
  'is_user_icon', 'additional_keys', 'exclude_keys', 'exclude_keys_all', 'ignore_on_max_context', 'probability',
  'scan_depth', 'instruct_scan_depth']);

/** The decorator's name without the `@` signs and its value. */
export function decoratorName(line) {
  return line.replace(/^@{2,3}/, '').split(/\s/, 1)[0];
}

/**
 * @param {string} content an entry's content
 * @returns {{lines: string[], rest: string, activate: boolean, dontActivate: boolean, ignored: string[]}}
 *   `lines`: every decorator line as written; `rest`: the content SillyTavern uses; `ignored`: the names of the
 *   decorators SillyTavern does not act on
 */
export function stDecorators(content) {
  const none = { lines: [], rest: content, activate: false, dontActivate: false, ignored: [] };
  if (typeof content !== 'string' || !content.startsWith('@@')) return none;
  const split = content.split('\n');
  const lines = [];
  const applied = [];
  let fallbacked = false;
  let i = 0;
  for (; i < split.length; i++) {
    const line = split[i];
    if (!line.startsWith('@@')) break;
    lines.push(line);
    if (line.startsWith('@@@') && !fallbacked) continue;
    const data = line.startsWith('@@@') ? line.slice(1) : line;
    if (ST_KNOWN.some((k) => data.startsWith(k))) {
      applied.push(data);
      fallbacked = false;
    } else {
      fallbacked = true;
    }
  }
  const rest = i < split.length ? split.slice(i).join('\n') : content;
  const activate = applied.includes('@@activate');
  const dontActivate = !activate && applied.includes('@@dont_activate');
  const acted = new Set([activate && '@@activate', dontActivate && '@@dont_activate'].filter(Boolean));
  const ignored = [...new Set(lines.filter((l) => !acted.has(l.startsWith('@@@') ? l.slice(1) : l)).map(decoratorName))];
  return { lines, rest, activate, dontActivate, ignored };
}
