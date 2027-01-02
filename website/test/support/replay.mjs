// SPDX-License-Identifier: Apache-2.0
import { simulator } from '../../src/studio/local.mjs';
import { fieldMap, testRules } from '../../src/studio/recipe.mjs';
import { computed, scanning } from '../../src/studio/calculations.mjs';
export const contextValues = (recent, scene) => ({
  player_name: recent.slice(-2).findLast((m) => m.role === 'user')?.name ?? '',
  player_line: recent.slice(-2).findLast((m) => m.role === 'user')?.text ?? '',
  exchange: recent.at(-1)?.text ?? '',
  speaker: recent.at(-1)?.name ?? '',
  scene_date: scene.scene_date ?? '',
  scene_clock: scene.scene_clock || scene.uzvar_scene_clock || '',
  place: scene.place || scene.uzvar_place || '',
});
export function replayWorkflow(source, turns, history) {
  const run = simulator(source),
    known = new Map(),
    dialogue = [];
  const fields = fieldMap(source);
  let storyTurn = -1;
  let rows = [],
    scene = {};
  return turns.map((turn) => {
    scene = { ...scene, ...turn.scene };
    if (!turn.manual) {
      storyTurn++;
      if (turn.user?.trim()) dialogue.push({ role: 'user', name: turn.player?.trim(), text: turn.user });
      dialogue.push({ role: turn.role || 'assistant', name: turn.speaker, text: turn.text });
    }
    const recent = dialogue.slice(-Math.max(1, history || 8));
    const ctx = { recent, host: { turn: Math.max(0, storyTurn), scene }, ids: rows.map((r) => r.id), rows };
    const event = turn.target === 'new' ? 'add' : turn.target === 'none' ? 'none' : 'update';
    let id = event === 'add' ? 'R' + (rows.length + 1) : known.get(turn.target);
    const proposal = {
      changes:
        event === 'none'
          ? []
          : [
              {
                op: event,
                ...(event === 'update' ? { id } : {}),
                ...turn.values,
                quote: turn.quote?.trim() || turn.text.trim(),
              },
            ],
    };
    const selections = [];
    const result = {
      selections,
      turn,
      event,
      id,
      previous: rows,
      rows,
      recent,
      scene,
      proposal,
      trace: [],
      changed: [],
      expected: turn.expected,
    };
    try {
      const { prompt, audit } = turn.manual ? { audit: {} } : run('prepare', ctx);
      result.prompt = prompt;
      result.visible = audit.ids;
      if (event === 'update' && !id)
        throw Error('This record no longer exists at this turn. Choose another record.');
      if (!turn.manual && !turn.text.trim()) throw Error('Enter dialogue for this turn.');
      const traces = new Map();
      const observe = (index, scope, after, kind) => {
        const rule = source.rules[index];
        if (kind === 'selection') {
          selections.push({ title: rule.title, mode: rule.pick.mode, ...after });
          return;
        }
        const { r, event: sourceEvent, ctx: ruleContext } = scope;
        const event =
          sourceEvent === 'scan' && rule.when === 'idle' && ruleContext.empty ? 'idle' : sourceEvent;
        const old = ruleContext.original;
        const previous = old?.id ? old : undefined;
        if (!traces.has(r.id)) traces.set(r.id, []);
        const details = testRules(
          { ...source, rules: [source.rules[index]] },
          {
            ...r,
            ...contextValues(turn.manual ? [] : recent, scene),
            turn: ctx.host.turn,
            previous,
            ...Object.fromEntries(Object.entries(previous ?? {}).map(([k, v]) => ['prior_' + k, v])),
          },
          event,
          true,
        )[0];
        if (scanning(rule) && rule.scope && !turn.manual && !audit.scopes[rule.scope]?.includes(r.id))
          details.skip = 'Outside the selected collection.';
        if (!details.skip && rule.pick && ruleContext.picks?.['pick' + index]?.id !== r.id)
          details.skip = 'This record was not selected.';
        // A successful merge creates a fresh record even if it writes the same value.
        if (after !== r) details.skip = '';
        else if (!details.skip) details.skip = 'This rule did not run for this record.';
        traces.get(r.id).push({ ...details, after });
      };
      let patch;
      if (turn.manual) {
        const { recent: _, ...base } = ctx;
        if (event === 'none') throw Error('Choose a record to save.');
        if (event === 'update') base.id = id;
        const draft = run('form', base);
        for (const [k, v] of Object.entries(turn.values)) {
          const f = fields[k];
          if (!f || computed(f)) throw Error('The editor field has changed. Check this step.');
          if (f.type === 'object') for (const part of f.properties) draft[k + '_' + part] = v[part];
          else draft[k] = f.type === 'list' ? v.join('\n') : f.type === 'number' ? String(v) : v;
        }
        const saved = run('save', { ...base, draft }, observe);
        id = saved.id;
        patch = { [id]: saved.value };
      } else patch = run('reduce', { ...ctx, audit, answer: JSON.stringify(proposal) }, observe);
      const changedIds = Object.keys(patch).reverse();
      if (event === 'none') {
        const expectedId = known.get(turn.expectRecord);
        id = expectedId && changedIds.includes(expectedId) ? expectedId : changedIds[0];
      }
      const before = rows.find((r) => r.id === id);

      const next = [
        ...changedIds.map((id) => ({ ...patch[id], id })),
        ...rows.filter((r) => !Object.hasOwn(patch, r.id)),
      ];
      const row = next.find((r) => r.id === id);
      const trace = traces.get(id) ?? traces.values().next().value ?? [];
      const selected = run('overview', { ...ctx, rows: next });
      const panels = run('overview', { rows: next, host: ctx.host });

      const changed = row
        ? Object.keys(row).filter(
            (k) =>
              !['id', 'source', 'change'].includes(k) &&
              JSON.stringify(row[k]) !== JSON.stringify(before?.[k]),
          )
        : [];
      if (event === 'add' && id) known.set(turn.key, id);
      rows = next;
      return {
        ...result,
        rows,
        id,
        before,
        row,
        trace,
        patch,
        selected,
        panels,
        changed,
        changedIds,
        input: trace[0]?.before ?? row,
        pass: turn.expectNone
          ? changedIds.length === 0
          : turn.expected !== undefined
            ? !!row &&
              (!turn.exclusive || changedIds.length === 1) &&
              (!turn.expectRecord || id === known.get(turn.expectRecord)) &&
              turn.expected === row[source.free ? turn.expectField : 'status']
            : undefined,
      };
    } catch (e) {
      // Rejected proposals leave the previous panels and queryable records visible.
      try {
        result.selected = run('overview', ctx);
        result.panels = run('overview', { rows, host: ctx.host });
      } catch {
        /* preserve the original error */
      }
      return { ...result, error: e.message, pass: false };
    }
  });
}
