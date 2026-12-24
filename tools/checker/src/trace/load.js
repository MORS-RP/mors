// SPDX-License-Identifier: Apache-2.0
// Open a MORS trace (Trace 0.2 or 0.3): read it, validate it with the repository schemas, and list its turns and
// events in recording order. Pure and synchronous; runs the same in Node and in the browser. Nothing is sent anywhere.
import { schemaFindings } from '../schema.js';
import { isObj, arr } from '../common.js';

export const TRACE_VERSIONS = ['0.2', '0.3'];

const PARTS = ['lore', 'assembly', 'prompt', 'commit', 'agents'];

/** The record kinds a trace claims (Trace 0.3 §2.1): `producer.records`, or `["lore"]` when absent (every 0.2 trace). */
export function recordsOf(doc) {
  const r = doc?.producer?.records;
  return Array.isArray(r) ? r.filter((k) => typeof k === 'string') : ['lore'];
}

/** Which parts a turn carries. Absent means "not recorded"; [] means "recorded, and none happened" (Trace 0.3 §3.1). */
export function partsOf(turn) {
  const has = (k) => isObj(turn) && turn[k] !== undefined;
  return {
    lore: has('entries') || has('deliveries') || has('budget'),
    assembly: isObj(turn?.assembly),
    prompt: isObj(turn?.prompt),
    commit: isObj(turn?.commit),
    agents: turn?.agents !== undefined,
  };
}

const GENERATION_WORDS = {
  normal: 'reply', continue: 'continue', swipe: 'swipe', regenerate: 'regenerate', impersonate: 'impersonate',
  quiet: 'quiet generation', preview: 'preview',
};
const EVENT_WORDS = {
  reprocess: 'reprocess', manual: 'manual change', edit: 'edit', send: 'message sent', agent_run: 'agent run',
  select_swipe: 'swipe chosen', hide: 'hide', delete: 'delete', fork: 'fork',
};

function turnSummary(turn, position) {
  const parts = partsOf(turn);
  const status = turn?.status === 'unavailable' ? 'unavailable' : 'ok';
  const loreOnly = parts.lore && !parts.assembly && !parts.prompt && !parts.commit;
  const gen = typeof turn?.generation === 'string' ? turn.generation : null;
  const bits = [`Turn ${position + 1}`];
  if (gen) bits.push(GENERATION_WORDS[gen] ?? gen);
  if (typeof turn?.id === 'string') bits.push(turn.id);
  return {
    type: 'turn', position, seq: Number.isInteger(turn?.seq) ? turn.seq : null, index: turn?.index ?? null,
    id: typeof turn?.id === 'string' ? turn.id : null, generation: gen, status, parts, loreOnly,
    label: bits.join(' · '),
  };
}

function eventSummary(ev, position) {
  const kind = typeof ev?.kind === 'string' ? ev.kind : 'event';
  const msg = typeof ev?.message_id === 'string' ? ` · ${ev.message_id}` : ev?.message_id === null ? ' · start of the chat' : '';
  return {
    type: 'event', position, seq: Number.isInteger(ev?.seq) ? ev.seq : null, kind,
    label: `Event ${position + 1} · ${EVENT_WORDS[kind] ?? kind}${msg}`,
  };
}

/**
 * Turns and events in recording order: by `seq`, which turns and events share (Trace 0.3 §3.2); without `seq`, turns
 * by position, then events by position. Each item is a summary with `type` ("turn" or "event") and `position`.
 */
export function timelineOf(doc) {
  const turns = arr(doc?.turns).map(turnSummary);
  const events = arr(doc?.events).map(eventSummary);
  const all = [...turns, ...events];
  if (all.length && all.every((x) => x.seq !== null)) {
    return all.map((x, i) => [x, i]).sort((a, b) => a[0].seq - b[0].seq || a[1] - b[1]).map(([x]) => x);
  }
  return all;
}

function jsonProblem(text, e) {
  const m = String(e.message).match(/position (\d+)/);
  if (m) {
    const before = text.slice(0, Number(m[1])).split(/\r\n|\r|\n/);
    return `the problem is near line ${before.length}, column ${before.at(-1).length + 1}`;
  }
  return String(e.message).replace(/^JSON\.parse: /, '');
}

/**
 * Read a trace.
 * @param {string|object} input the file's text, or a parsed document
 * @returns {{ok: boolean, problem: null|'json'|'not_trace'|'version'|'schema', detail?: string, doc?: object,
 *   version?: string, errors: Array<{where: string, detail: string, path: string}>, records: string[],
 *   timeline: object[], turns: object[], events: object[]}}
 *   `ok` is true for a document that passes the schema. A document that fails the schema still comes back with its
 *   turns (`problem: "schema"`), so a viewer can show what it can.
 */
export function loadTrace(input) {
  const empty = { ok: false, errors: [], records: [], timeline: [], turns: [], events: [] };
  let doc = input;
  if (typeof input === 'string') {
    try {
      doc = JSON.parse(input.replace(/^﻿/, ''));
    } catch (e) {
      return { ...empty, problem: 'json', detail: jsonProblem(input, e) };
    }
  }
  if (!isObj(doc) || doc.format !== 'mors.trace') {
    const what = isObj(doc) && typeof doc.format === 'string' ? `its format is ${JSON.stringify(doc.format)}` : 'it has no "format": "mors.trace"';
    return { ...empty, problem: 'not_trace', detail: what, doc: isObj(doc) ? doc : undefined };
  }
  if (!TRACE_VERSIONS.includes(doc.version)) {
    return { ...empty, problem: 'version', detail: `the file says ${JSON.stringify(doc.version)}; the viewer reads ${TRACE_VERSIONS.join(' and ')}`, doc };
  }
  const errors = schemaFindings(doc).map(({ where, detail, path }) => ({ where, detail, path }));
  const timeline = timelineOf(doc);
  return {
    ok: errors.length === 0,
    problem: errors.length ? 'schema' : null,
    doc,
    version: doc.version,
    errors,
    records: recordsOf(doc),
    timeline,
    turns: timeline.filter((x) => x.type === 'turn'),
    events: timeline.filter((x) => x.type === 'event'),
  };
}

export { PARTS };
