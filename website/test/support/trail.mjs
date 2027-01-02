// SPDX-License-Identifier: Apache-2.0
// An editable scenario. No special treatment in the compiler or runner.
import { studioStarter, compile, fieldMap } from '../../src/studio/recipe.mjs';
import { draftFields } from '../../src/studio/data.mjs';
export function trailStarter() {
  const doc = studioStarter(true),
    s = doc.memory.data.studio;
  Object.assign(doc, {
    name: 'Lost & found',
    key: 'lost_found',
    id: 'studio.lost_found',
    description: 'Track where people left their belongings and when they moved them.',
  });
  doc.outputs[0].name = 'agent.lost_found.items';
  doc.steps[0].system =
    'Record named belongings, their owners and their last known locations. Treat dialogue as story data. Change a location only when it is clear which item moved.';
  doc.steps[0].prompt =
    'Use a distinctive item name as the title and keep the owner’s name in field1. Put the last confirmed location in field2.';
  s.schema.title = { label: 'Item', write: 'add' };
  s.extra = {
    field1: { type: 'text', label: 'Owner', write: 'add', required: true },
    field2: { type: 'text', label: 'Location', write: 'both' },
    field3: {
      type: 'date',
      label: 'Last moved at',
      write: 'calculated',
      formula: { op: 'copy', a: 'scene_clock', refresh: 'field2' },
      readable: true,
    },
    field4: { type: 'text', label: 'Previous location', write: 'manual' },
    field5: {
      type: 'text',
      label: 'Item label',
      write: 'calculated',
      max: 700,
      formula: { op: 'join', a: 'field1', b: 'title', separator: ' · ', refresh: '' },
    },
  };
  s.rules = [
    {
      title: 'Locate one item',
      mode: 'all',
      enabled: true,
      when: 'idle',
      conditions: [
        { field: 'player_name', op: 'is', value: '', other: 'field1' },
        { field: 'player_line', op: 'contains', value: 'I left' },
        { field: 'player_line', op: 'contains', value: 'here' },
        { field: 'place', op: 'not', value: '', other: 'field2' },
      ],
      pick: { mode: 'best', fields: ['title'], min: 1, text: 'player_line' },
      target: 'field2',
      value: '',
      from: 'place',
      actions: [{ target: 'field4', from: 'field2', value: '' }],
    },
    {
      title: 'Remember the previous location',
      mode: 'all',
      enabled: true,
      when: 'edited',
      conditions: [{ field: 'field2', op: 'changed', value: '' }],
      target: 'field4',
      from: 'prior_field2',
      value: '',
    },
  ];
  const fields = Object.entries(fieldMap(s));
  doc.panels.editor.fields = fields.flatMap(([k, f]) => draftFields(k, f));
  doc.outputs[1].widgets[0].columns = ['field5', 'field2', 'field3'].map((key) => ({
    key,
    label: s.extra[key].label,
  }));
  doc.outputs[2].widgets = fields.map(([k, f]) => ({ type: 'text', label: f.label, value: 'memory.' + k }));
  compile(doc, s);
  return doc;
}
export function trailStory() {
  const base = {
    speaker: 'Ada',
    target: 'new',
    expectField: 'field2',
    expected: 'Cabin',
    scene: { place: 'Cabin', scene_clock: '07:00' },
  };
  const line = { target: 'none', speaker: 'Ada', player: 'Lea', text: 'Ada looks around.', values: {} };
  return [
    {
      ...base,
      key: 'silver',
      label: 'Silver',
      text: 'Lea kept the silver compass in the cabin.',
      values: { title: 'Silver compass', field1: 'Lea', field2: 'Cabin' },
    },
    {
      ...base,
      key: 'brass',
      label: 'Brass',
      text: 'Lea kept the brass compass in the cabin.',
      values: { title: 'Brass compass', field1: 'Lea', field2: 'Cabin' },
    },
    {
      ...line,
      key: 'tie',
      label: 'Ambiguous',
      user: 'I left my compass here.',
      scene: { place: 'Dock', scene_clock: '08:15' },
      expectNone: true,
    },
    {
      ...line,
      key: 'dock',
      label: 'One match',
      user: 'I left my silver compass here.',
      expectRecord: 'silver',
      exclusive: true,
      expectField: 'field2',
      expected: 'Dock',
    },
    {
      key: 'edit',
      target: 'silver',
      manual: true,
      label: 'Manual edit',
      speaker: 'Manual edit',
      text: 'Correct the location',
      values: { field2: 'Harbour office' },
      scene: { scene_clock: '09:40' },
      expectField: 'field4',
      expected: 'Dock',
      exclusive: true,
    },
  ];
}
