// SPDX-License-Identifier: Apache-2.0
// Collects conversion notes: one note per code, with the entries (or blocks, variables, macros) it applies to.

export function makeCollector(catalog) {
  const map = new Map();
  return {
    add(code, label) {
      if (!catalog[code]) throw new Error(`unknown conversion note ${code}`);
      if (!map.has(code)) map.set(code, []);
      if (label !== undefined && label !== null && !map.get(code).includes(label)) map.get(code).push(label);
    },
    has(code) {
      return map.has(code);
    },
    list(extra = {}) {
      return [...map.entries()].map(([code, entries]) => ({ code, ...catalog[code], entries, ...(extra[code] ?? {}) }));
    },
  };
}
