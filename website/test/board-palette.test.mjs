// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { blankBoard, extension, lostBoard, node, types } from '../src/studio/board.mjs';
import { promisesBoard } from '../src/studio/board-promises.mjs';
import { palette } from '../src/studio/board-ui.mjs';
import { widgets } from '../src/studio/ui.mjs';

function choices(g) {
  let result;
  palette({
    g,
    show(title, contents) {
      const options = [],
        ui = widgets();
      const html = contents({
        button(label, action, style, tip) {
          options.push(tip);
          return ui.button(label, action, style, tip);
        },
      });
      result = { title, html, options };
    },
  });
  return result;
}
test('Complete flows still offer every card, including ones already connected', () => {
  for (const doc of [promisesBoard(), lostBoard()]) {
    const g = doc.extensions[extension],
      before = structuredClone(g);
    const { title, options } = choices(g);
    assert.equal(title, 'Add a card');
    assert.deepEqual(
      options.sort(),
      Object.values(types)
        .map((t) => t[0])
        .sort(),
    );
    assert.deepEqual(g, before);
  }
});
test('Blank canvases show the full palette. Imported labels are text, even in the hint', () => {
  const g = blankBoard().extensions[extension];
  assert.deepEqual(
    choices(g).options.sort(),
    Object.values(types)
      .map((t) => t[0])
      .sort(),
  );
  g.nodes.push(node('history', 'source'));
  assert.ok(choices(g).options.includes('Read events'));
  const ready = promisesBoard().extensions[extension];
  ready.nodes.find((n) => n.type === 'transitions').label = '<img src=x> $&';
  const { html } = choices(ready);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x&gt; \$&amp;/);
});
test('A 48-card board shows editing choices instead of buttons that cannot add anything', () => {
  const g = blankBoard().extensions[extension];
  g.nodes = Array.from({ length: 48 }, (_, i) => node('text', 'node' + i));
  const result = choices(g);
  assert.match(result.html, /48-card limit/);
  assert.equal(result.options.length, 48);
  assert.ok(result.options.every((name) => name.startsWith('Edit ')));
});
