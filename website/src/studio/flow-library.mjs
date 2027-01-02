// SPDX-License-Identifier: Apache-2.0
import {
  alertBoard,
  blankBoard,
  editable,
  extension,
  guardBoard,
  lostBoard,
  lucienBoard,
  visualCopy,
} from './board.mjs';
import { promisesBoard } from './board-promises.mjs';

export const examples = [
  { key: 'lucien', title: 'Lucien’s System · 0 calls', build: lucienBoard, demo: 'lucien' },
  {
    key: 'lucien-alert',
    title: 'Lucien · Trust alert · 0 calls',
    build: alertBoard,
    demo: 'alert',
    help: 'Track five values and notify the player when trust reaches 20. Compare replies 2, 3 and 4 in Try.',
  },
  { key: 'canon-guard', title: 'Canon Guard · 1 call every third reply', build: guardBoard, demo: 'guard' },
  {
    key: 'promises-flow',
    title: 'Promises · 1 call per reply',
    build: promisesBoard,
    demo: 'promisesFlow',
    help: 'Follow two promises through six replies. Step 4 catches a missed deadline even when the model finds no events.',
  },
  {
    key: 'lost-found',
    title: 'Lost & found · Up to 1 call per reply',
    build: lostBoard,
    demo: 'lost',
    help: 'Two compasses, one owner. Compare steps 3 and 4 to see which record moves, then try a manual edit.',
  },
];

export function startFlow(key) {
  if (key === 'promises' || key === 'deadline') key = 'promises-flow';
  const example = examples.find((item) => item.key === key);
  return example ? { doc: example.build(), demo: example.demo } : { doc: blankBoard(), demo: 'blank' };
}

// Only edit a graph that reproduces the imported program. An outdated graph
// must never silently replace the file's actual steps on the next edit.
export function openFlow(doc) {
  if (doc.extensions?.[extension]) {
    if (!editable(doc))
      throw Error('The saved cards do not match this agent. Open the original Flow export.');
    return { doc };
  }
  const copy = visualCopy(doc);
  if (!copy) throw Error('This agent has no editable Flow canvas. Choose a JSON file exported from Flow.');
  return { doc: copy, demo: copy.memory ? 'lucien' : 'guard', copy: true };
}
