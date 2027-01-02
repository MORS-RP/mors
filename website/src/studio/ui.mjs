// SPDX-License-Identifier: Apache-2.0
export const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
export const mapNames = (a) => Object.fromEntries(a.map((x) => [x, x]));
export const pretty = (x) => JSON.stringify(x, null, 2);
export const $ = (id) => document.getElementById(id);
export function widgets() {
  const edits = new Map();
  let counter = 0;
  function hook(callback) {
    const key = String(++counter);
    edits.set(key, callback);
    return ' data-handler="' + key + '"';
  }
  function button(label, fn, cls = '', tip = '') {
    return (
      '<button type="button" class="' +
      cls +
      '"' +
      hook(fn) +
      (tip ? ' aria-label="' + escape(tip) + '" title="' + escape(tip) + '"' : '') +
      '>' +
      escape(label) +
      '</button>'
    );
  }
  function select(label, values, current, fn, cls = '') {
    return (
      '<select aria-label="' +
      escape(label) +
      '" class="' +
      cls +
      '"' +
      hook((e) => fn(e.value)) +
      '>' +
      Object.entries(values)
        .map(
          ([v, n]) =>
            '<option value="' +
            escape(v) +
            '"' +
            (String(current) === v ? ' selected' : '') +
            '>' +
            escape(n) +
            '</option>',
        )
        .join('') +
      '</select>'
    );
  }
  function input(label, value, fn, options = {}) {
    const basic =
      ' aria-label="' +
      escape(label) +
      '"' +
      hook((e) => fn(e.type === 'number' ? e.valueAsNumber : e.value, e)) +
      ' placeholder="' +
      escape(options.placeholder) +
      '"';
    if (options.rows)
      return (
        '<textarea rows="' +
        options.rows +
        '"' +
        basic +
        (options.max ? ' maxlength="' + options.max + '"' : '') +
        (options.code ? ' class="code" spellcheck="false"' : '') +
        '>' +
        escape(value) +
        '</textarea>'
      );
    return (
      '<input type="' +
      (options.number ? 'number' : 'text') +
      '" value="' +
      escape(value) +
      '"' +
      (options.max ? ' maxlength="' + options.max + '"' : '') +
      basic +
      '>'
    );
  }
  function toggle(name, on, fn) {
    return (
      '<label class="toggle"><input type="checkbox"' +
      (on ? ' checked' : '') +
      hook((e) => fn(e.checked)) +
      '><i></i>' +
      escape(name) +
      '</label>'
    );
  }
  function label(name, html) {
    return '<label class="control"><span>' + escape(name) + '</span>' + html + '</label>';
  }
  function render(root, html) {
    root.innerHTML = html;
    for (const node of root.querySelectorAll('[data-handler]')) {
      const fn = edits.get(node.dataset.handler);
      const event = node.matches('button') ? 'click' : node.matches('select,[type=checkbox]') ? 'change' : 'input';
      node.addEventListener(event, () => fn(node));
    }
    edits.clear();
  }
  return { button, select, input, toggle, label, render };
}
export function shift(list, index, delta) {
  const next = index + delta;
  if (next >= 0 && next < list.length) list.splice(next, 0, ...list.splice(index, 1));
}
export function saveFile(doc) {
  const url = URL.createObjectURL(new Blob([pretty(doc) + '\n'], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = doc.key + '.mors.agent.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
