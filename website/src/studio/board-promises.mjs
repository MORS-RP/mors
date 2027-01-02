// SPDX-License-Identifier: Apache-2.0
// An example built exclusively with the public card defaults, settings and wires.
import { blankBoard, extension, node, wire, arrange, buildBoard } from './board.mjs';

export function promisesBoard() {
  const doc = blankBoard(),
    g = doc.extensions[extension];
  Object.assign(doc, {
    name: 'Promises',
    id: 'studio.promises_flow',
    key: 'promises_flow',
    description:
      'Remember who promised what to whom. Track agreed deadlines and keep the original words for review.',
  });
  function add(type, id, options = {}, links = {}) {
    g.nodes.push(node(type, id, 0, 0, options));
    for (const [key, source] of Object.entries(links)) wire(g, source, id, key);
  }
  add('history', 'recent');
  add(
    'events',
    'observe',
    {
      label: 'What happened?',
      instruction:
        'A promise is an explicit commitment, never a hope or plan. Use promised for a new promise, kept for fulfillment, released for explicit release, rescheduled for a newly agreed deadline. A missed deadline while still trying means delayed, never broken. Use broken only for a clear refusal or violation. Interpret relative deadlines from deadlineSetAt. A turn is not elapsed time. Ignore guesses and flashbacks. Keep names and tasks in the story language.',
    },
    { data: 'recent.data' },
  );
  add(
    'transitions',
    'rules',
    {
      label: 'Promise outcomes',
      rules: [
        { event: 'promised', action: 'start', label: '' },
        { event: 'kept', action: 'close', label: 'Kept' },
        { event: 'broken', action: 'close', label: 'Broken', preferDelay: true },
        { event: 'released', action: 'close', label: 'Released' },
        { event: 'delayed', action: 'delay', label: '' },
        { event: 'rescheduled', action: 'reschedule', label: '' },
      ],
    },
    { events: 'observe.events' },
  );
  add(
    'timeCue',
    'timing',
    {
      label: 'Missed deadline?',
      verbs: [
        { verb: 'deliver', forms: 'delivered, found' },
        { verb: 'bring', forms: 'brought, found, obtained, delivered' },
        { verb: 'return', forms: 'returned, found' },
        { verb: 'find', forms: 'found' },
        { verb: 'fetch', forms: 'fetched, found' },
        { verb: 'give', forms: 'given, found' },
        { verb: 'send', forms: 'sent' },
        { verb: 'recover', forms: 'recovered, found' },
        { verb: 'obtain', forms: 'obtained, found' },
      ],
    },
    { data: 'recent.data' },
  );
  add(
    'journal',
    'records',
    { label: 'Promises', item: 'Promise', prefix: 'P' },
    { moves: 'rules.moves', cue: 'timing.cue' },
  );
  add(
    'groups',
    'panel',
    { label: 'Promise log', overdue: 'Overdue', closed: 'Resolved' },
    { rows: 'records.rows' },
  );
  add(
    'reminders',
    'story',
    {
      label: 'For the narrator',
      heading:
        'Open promises. Keep character knowledge separate. Do not assume fulfillment or force a reminder.',
    },
    { rows: 'records.rows' },
  );
  arrange(g);
  return buildBoard(doc);
}

export function promiseTurns() {
  const turn = (user, reply, event) => ({
    user,
    reply,
    player: 'Lea',
    speaker: 'Ada',
    events: event ? [event] : [],
  });
  return [
    turn('I promise you, Ada, I’ll bring you the brass key before sunrise tomorrow.', 'Ada nods.', {
      event: 'promised',
      task: 'bring Ada the brass key',
      who: 'Lea',
      to: 'Ada',
      due: 'before sunrise tomorrow',
      quote: 'I’ll bring you the brass key before sunrise tomorrow',
    }),
    turn('Maybe I’ll visit the old library someday.', 'The stacks are dusty.'),
    turn('I swear I’ll never tell anyone about your secret passage.', 'Ada trusts you.', {
      event: 'promised',
      who: 'Lea',
      to: 'Ada',
      task: 'never tell anyone about Ada’s secret passage',
      quote: 'I’ll never tell anyone about your secret passage',
    }),
    turn(
      'The following morning, several hours after sunrise, I return empty-handed. I’m sorry, Ada. I still haven’t found the key. I’m going to keep looking.',
      'Ada sighs and waits.',
    ),
    turn(
      'I place the brass key into Ada’s palm. A little late, but I finally found it.',
      'Ada accepts the key.',
      { event: 'kept', task: 'brass key', quote: 'place the brass key into Ada’s palm' },
    ),
    turn(
      'I broke my promise. Yesterday I told the captain everything about your secret passage.',
      'Ada is stunned.',
      {
        event: 'broken',
        task: 'secret passage',
        quote: 'I told the captain everything about your secret passage',
      },
    ),
  ];
}
