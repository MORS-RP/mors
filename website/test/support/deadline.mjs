// SPDX-License-Identifier: Apache-2.0
// An editable visual example. The compiler has no promise-specific matching logic.
import { studioStarter, compile, fieldMap, table, one } from '../../src/studio/recipe.mjs';
import { draftFields } from '../../src/studio/data.mjs';
import { keyStory } from './simulation.mjs';

export function deadlineStarter() {
  const doc = studioStarter();
  doc.name = 'Promises · Missed deadline';
  doc.key = 'promises_deadline';
  doc.id = 'studio.' + doc.key;
  doc.outputs[0].name = 'agent.' + doc.key + '.reminders';
  doc.description = 'A worked example. Track a key due at dawn, even when the model reports no change.';
  const source = doc.memory.data.studio;
  source.extra.field1 = { label: 'First seen', type: 'date', write: 'scene_date', max: 100 };
  const field = fieldMap(source).field1;
  doc.panels.editor.fields.push(...draftFields('field1', field));
  doc.outputs
    .find((x) => x.id === 'detail')
    .widgets.push({ type: 'text', value: 'memory.field1', label: field.label });
  source.collections.push({
    id: 'set1',
    name: 'Pending promises',
    mode: 'any',
    conditions: [one('status', 'open'), one('status', 'overdue')],
    limit: 18,
    sort: 'relevance',
    boost: true,
  });
  source.response.context = 'set1';
  doc.outputs.push(table('pending', 'Pending', 'set1'));
  doc.panels.index.ids.unshift('pending');
  const includes = (field, value) => ({ field, op: 'contains', value });
  source.rules.push({
    title: 'Check the key at dawn',
    when: 'idle',
    scope: 'set1',
    mode: 'all',
    enabled: true,
    conditions: [
      one('status', 'open'),
      includes('task', 'key'),
      includes('due', 'dawn'),
      includes('player_line', 'key'),
    ],
    groups: [
      { mode: 'any', conditions: [includes('player_line', 'past dawn'), includes('player_line', 'after dawn')] },
      {
        mode: 'any',
        conditions: [
          includes('player_line', 'still hasn’t brought'),
          includes('player_line', "still hasn't brought"),
          includes('player_line', 'still missing'),
        ],
      },
    ],
    target: 'status',
    value: 'overdue',
    actions: [
      { target: 'note', value: 'The key was still missing at dawn.' },
      { target: 'deadline', value: 'passed' },
    ],
  });
  compile(doc, source);
  return doc;
}

export function deadlineStory() {
  const turns = keyStory();
  turns[0].scene = { scene_date: 'Midwinter Eve' };
  Object.assign(turns[1], { target: 'none', values: {}, scene: { scene_date: 'Midwinter' } });
  return turns;
}
