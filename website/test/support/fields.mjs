// SPDX-License-Identifier: Apache-2.0
import { displayValue } from '../../src/studio/data.mjs';
import { validOptions } from '../../src/studio/recipe.mjs';

export const caption = (f, v) => (Object.hasOwn(f?.options ?? {}, v) ? f.options[v] : displayValue(v));

export function optionsFor(text, previous = {}) {
  const labels = text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (new Set(labels.map((x) => x.toLowerCase())).size !== labels.length) return null;
  const used = new Set(Object.keys(previous));
  const entries = labels.map((v, i) => {
    let key = Object.keys(previous).find((k) => previous[k] === v);
    if (!key) {
      const simple = v.toLowerCase().replace(/\s+/g, '_');
      key =
        /^[a-z][a-z0-9_]{0,31}$/.test(simple) &&
        !used.has(simple) &&
        ![
          'constructor',
          'prototype',
          'password',
          'api_key',
          'apikey',
          'secret_key',
          'access_token',
          'proxy',
          'proxy_password',
          'reverse_proxy',
          'endpoint',
          'custom_url',
          'api_url',
          'base_url',
        ].includes(simple)
          ? simple
          : 'option_' + (i + 1);
      while (used.has(key)) key += '_';
    }
    used.add(key);
    return [key, v];
  });
  const options = Object.fromEntries(entries);
  return validOptions(options) ? options : null;
}
