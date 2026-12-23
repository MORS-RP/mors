// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { jsonLocations, locate, pointerOf } from '../src/locate.js';
import { checkText } from '../src/index.js';

const here = fileURLToPath(new URL('./fixtures/', import.meta.url));
const cli = fileURLToPath(new URL('../src/cli.js', import.meta.url));

test('findings point at the line and column of the file, inside strings too', () => {
  const text = readFileSync(`${here}broken-preset.json`, 'utf8');
  const doc = JSON.parse(text);
  const items = checkText(text).items;
  const lines = text.split('\n');
  const at = (code, where) => {
    const item = items.find((i) => i.code === code && i.where === where);
    assert.ok(item, `${code} ${where}`);
    const { line, col } = locate(item, text, doc);
    return lines[line - 1].slice(col - 1);
  };
  assert.ok(at('logic.parse', 'block "main" › content').startsWith('{{#if'));
  assert.ok(at('logic.parse', 'block "mood" › when').startsWith('random('));
  assert.ok(at('unknown_group', 'option "pov" › group').startsWith('"styel"'));
});

test('escapes inside a string shift the column', () => {
  const text = '{"format": "mors.preset", "blocks": [{"id": "a", "content": "say \\"hi\\" {{#if x}}"}]}';
  const doc = JSON.parse(text);
  const item = { code: 'logic.parse', where: 'block "a" › content', pos: { line: 1, col: 10 } };
  assert.equal(pointerOf(item, doc), '/blocks/0/content');
  const { col } = locate(item, text, doc, jsonLocations(text));
  assert.equal(text.slice(col - 1, col + 4), '{{#if');
});

test('--format github and --format sarif', () => {
  const run = (format) => {
    try { return execFileSync('node', [cli, `${here}broken-preset.json`, '--format', format], { encoding: 'utf8' }); } catch (e) { return e.stdout; }
  };
  const gh = run('github').trim().split('\n');
  assert.ok(gh.every((l) => /^::(error|warning|notice) /.test(l)));
  assert.ok(gh.some((l) => /line=17,col=53,title=MORS%3A /.test(l)));
  const sarif = JSON.parse(run('sarif'));
  assert.equal(sarif.version, '2.1.0');
  const r = sarif.runs[0];
  assert.equal(r.tool.driver.name, 'mors-check');
  assert.ok(r.results.every((x) => r.tool.driver.rules[x.ruleIndex].id === x.ruleId && x.locations[0].physicalLocation.region.startLine >= 1));
});
